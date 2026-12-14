import { hitsAt, stepDuration, stepsPerBar } from './kit.js';
import { encodeWave } from './wave.js';

// Both realtime playback and WAV export use the same voice and timing model.
export function clipWindow(duration, { start = 0, end = duration }, limit = Infinity) {
  const offset = Math.max(0, Math.min(start, duration - 0.001));
  const length = Math.min(limit, Math.min(duration, end) - offset);
  return { offset, length: Math.max(0, length) };
}

function voice(output, buffer, when, pad, limit) {
  const context = output.context;
  const { offset, length } = clipWindow(buffer.duration, pad, limit);
  const source = context.createBufferSource();
  const gain = context.createGain();
  source.buffer = buffer;
  source.connect(gain).connect(output);
  const level = (pad.level ?? 100) / 100;
  gain.gain.value = level;
  const fade = Math.min(0.004, length / 3);
  if (offset > 0) {
    gain.gain.setValueAtTime(0, when);
    gain.gain.linearRampToValueAtTime(level, when + fade);
  }
  if (offset + length < buffer.duration) {
    gain.gain.setValueAtTime(level, when + length - fade);
    gain.gain.linearRampToValueAtTime(0, when + length);
  }
  source.start(when, offset, length);
  return source;
}

export class Sampler {
  constructor(sounds) {
    this.sounds = sounds;
    this.cache = new Map();
    this.active = new Set();
    this.manual = new Map();
    this.sequenced = new Map();
    this.volume = 75;
  }

  // Called directly in a user gesture, including the first tap on mobile.
  unlock() {
    if (!this.context) {
      this.context = new AudioContext({ latencyHint: 'interactive' });
      this.output = this.context.createGain();
      this.output.connect(this.context.destination);
      this.setVolume(this.volume);
    }
    return this.context.resume();
  }

  setVolume(value) {
    this.volume = value;
    if (this.output) this.output.gain.value = value / 100;
  }

  async decode(sound) {
    let data;
    if (sound.blob) {
      data = await sound.blob.arrayBuffer();
    } else {
      const response = await fetch('assets/sounds/' + sound.path);
      if (!response.ok) throw Error('Missing audio file');
      data = await response.arrayBuffer();
    }
    return this.context.decodeAudioData(data);
  }

  load(id) {
    if (!this.cache.has(id)) {
      this.cache.set(id, this.decode(this.sounds.get(id)).catch(() => {
        this.cache.delete(id);
        throw Error('Could not load ' + (this.sounds.get(id)?.name || 'this sound'));
      }));
    }
    return this.cache.get(id);
  }

  async prepare(board, click) {
    const ids = board.tracks.filter(t => t.steps.length && !t.muted).map(t => board.pads[t.key].id);
    if (click) ids.push('Claves');
    await Promise.all(ids.map(id => this.load(id)));
  }

  play(buffer, when, pad, duration) {
    const source = voice(this.output, buffer, when, pad, duration);
    this.active.add(source);
    source.addEventListener('ended', () => this.active.delete(source));
    return source;
  }

  silence(key) {
    this.manual.get(key)?.source?.stop();
    this.manual.delete(key);
  }

  silenceTrack(key) {
    this.sequenced.get(key)?.stop();
    this.sequenced.delete(key);
  }

  playHit(pad, buffer, when, length) {
    const { key } = pad;
    // A tempo change or live edit can bring the next hit forward.
    this.sequenced.get(key)?.stop(when);
    const source = this.play(buffer, when, pad, length);
    this.sequenced.set(key, source);
    source.onended = () => {
      if (this.sequenced.get(key) === source) this.sequenced.delete(key);
    };
  }

  async trigger(key, sound, done) {
    this.silence(key);
    const note = {};
    this.manual.set(key, note);
    await this.unlock();
    const buffer = sound.buffer || await this.load(sound.id);
    if (this.manual.get(key) !== note) return;
    note.source = this.play(buffer, this.context.currentTime, sound);
    note.source.onended = () => {
      if (this.manual.get(key) === note) {
        this.manual.delete(key);
        done?.();
      }
    };
  }

  stop() {
    this.manual.clear();
    this.sequenced.clear();
    for (const source of this.active) source.stop();
    this.active.clear();
  }

  async render(board, bpm) {
    await this.prepare(board, false);
    const seconds = stepDuration(bpm);
    const steps = board.bars * stepsPerBar;
    const context = new OfflineAudioContext(2, Math.round(44100 * seconds * steps), 44100);
    for (let step = 0; step < steps; step++) {
      for (const hit of hitsAt(board, step)) {
        voice(context.destination, await this.load(hit.id), step * seconds, hit, hit.length * seconds);
      }
    }
    return encodeWave(await context.startRendering());
  }
}

export class Transport {
  constructor(sampler, project, onStep, onError) {
    this.sampler = sampler;
    this.project = project;
    this.onStep = onStep;
    this.onError = onError;
    this.running = false;
    this.generation = 0;
  }

  async start(board, from = 0) {
    const generation = ++this.generation;
    this.running = true;
    this.board = board;
    try {
      await this.sampler.unlock();
      if (generation !== this.generation) return;
      await this.sampler.prepare(board, this.project.click);
    } catch (error) {
      if (generation === this.generation) this.onError(error);
      return;
    }
    if (generation !== this.generation) return;
    this.nextTime = this.sampler.context.currentTime + 0.04;
    this.nextStep = from % (board.bars * stepsPerBar);
    this.pending = [];
    this.tick();
    // JS wakes up ahead of the beat. The audio clock decides when each hit sounds.
    this.timer = setInterval(() => this.tick(), 25);
    this.frame();
  }

  tick() {
    const now = this.sampler.context.currentTime;
    const interval = stepDuration(this.project.bpm);
    const count = this.board.bars * stepsPerBar;
    while (this.nextTime < now + 0.1) {
      const when = this.nextTime;
      const step = this.nextStep % count;
      if (when >= now - 0.01) {
        const hits = hitsAt(this.board, step);
        this.pending.push({ step, when, hits });
        for (const hit of hits) this.schedule(hit, when, hit.length * interval);
        if (this.project.click && step % 4 === 0) {
          this.schedule({ key: 'click', id: 'Claves', level: step % stepsPerBar ? 45 : 70 }, when);
        }
      }
      this.nextTime += interval;
      this.nextStep = (step + 1) % count;
    }
  }

  async schedule(pad, when, length) {
    const generation = this.generation;
    try {
      const buffer = await this.sampler.load(pad.id);
      if (generation === this.generation && this.sampler.context.currentTime < when + 0.03) {
        this.sampler.playHit(pad, buffer, when, length);
      }
    } catch (error) {
      if (generation === this.generation) this.onError(error);
    }
  }

  frame() {
    const now = this.sampler.context.currentTime;
    while (this.pending.length && this.pending[0].when <= now) {
      const { step, hits } = this.pending.shift();
      this.onStep(step, hits);
    }
    this.animation = requestAnimationFrame(() => this.frame());
  }

  nearestStep() {
    if (this.nextTime == null) return 0;
    const count = this.board.bars * stepsPerBar;
    const difference = (this.sampler.context.currentTime - this.nextTime) / stepDuration(this.project.bpm);
    return (this.nextStep + Math.round(difference) + count) % count;
  }

  stop() {
    this.running = false;
    this.generation++;
    this.nextTime = null;
    clearInterval(this.timer);
    if (this.animation != null) cancelAnimationFrame(this.animation);
    this.animation = null;
    this.sampler.stop();
  }
}
