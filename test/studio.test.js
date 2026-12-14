import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { kit, layouts, newBoard, keysFor, hitsAt, toggleStep, stepDuration } from '../actual/studio/kit.js';
import metadata from '../actual/studio/metadata.js';
import { peaks, encodeWave } from '../actual/studio/wave.js';
import { Transport, clipWindow } from '../actual/studio/audio.js';

test('pad trim applies both to live notes and shorter sequencer gates', () => {
  assert.deepEqual(clipWindow(2, {}), { offset: 0, length: 2 });
  const pad = { start: 0.25, end: 1.5 };
  assert.deepEqual(clipWindow(2, pad), { offset: 0.25, length: 1.25 });
  assert.deepEqual(clipWindow(2, pad, 0.125), { offset: 0.25, length: 0.125 });
});

test('all boards have unique keys, mapped audio and waveform metadata', () => {
  for (const sound of kit) {
    assert.ok(existsSync(new URL('../actual/assets/sounds/' + sound.path, import.meta.url)));
    assert.ok(metadata[sound.id].duration > 0);
    assert.equal(Math.max(...metadata[sound.id].peaks), 100);
  }
  for (const layout of Object.keys(layouts)) {
    const keys = keysFor(layout);
    assert.equal(keys.length, layouts[layout].sounds.length);
    assert.equal(new Set(keys).size, keys.length);
    const board = newBoard(layout);
    for (const key of keys) assert.ok(kit.some(sound => sound.id === board.pads[key].id));
    for (const track of board.tracks) assert.ok(board.pads[track.key]);
  }
  assert.equal(newBoard('keyboard').pads.Q.id, 'drum2');
  assert.equal(newBoard('keyboard').pads.A.id, 'loop1');
  assert.equal(newBoard('numpad').pads[9].id, 'cantsay7');
});

test('a hit ends at the next hit or loop seam, respecting track mute and level', () => {
  const board = newBoard('grid');
  const track = { key: '1', steps: [14, 6, 0, 20] };
  board.tracks = [track];
  board.pads[1].level = 70;
  assert.deepEqual(hitsAt(board, 0), [{ key: '1', id: 'kick11', level: 70, length: 6 }]);
  assert.equal(hitsAt(board, 14)[0].length, 2);
  board.bars = 2;
  assert.equal(hitsAt(board, 14)[0].length, 6);
  toggleStep(track, 14);
  assert.equal(hitsAt(board, 14).length, 0);
  toggleStep(track, 14);
  assert.equal(hitsAt(board, 14).length, 1);
  track.muted = true;
  assert.equal(hitsAt(board, 14).length, 0);
});

test('live recording rounds to the nearest sixteenth, including the bar boundary', () => {
  const audio = { context: { currentTime: 1 } };
  const clock = new Transport(audio, { bpm: 120 });
  clock.board = newBoard('grid');
  clock.nextStep = 0;
  assert.equal(stepDuration(120), 0.125);
  clock.nextTime = 1.07;
  assert.equal(clock.nearestStep(), 15);
  clock.nextTime = 1.06;
  assert.equal(clock.nearestStep(), 0);
});

test('stop cancels a transport waiting on sample loading', async () => {
  const audio = { unlock: async () => {}, prepare: async () => {}, stop() {} };
  const clock = new Transport(audio, { bpm: 120 });
  const starting = clock.start(newBoard('grid'));
  clock.stop();
  await starting;
  assert.equal(clock.running, false);
  assert.equal(clock.timer, undefined);
});

test('silent waveforms and short transients are represented', () => {
  assert.deepEqual(peaks([0, 0, 0, 0], 2), [0, 0]);
  assert.deepEqual(peaks([0, -1, 0, 0.25], 2), [100, 50]);
});

test('WAV export writes a stereo PCM header and scales peaks before interleaving', async () => {
  const blob = encodeWave({
    numberOfChannels: 2, length: 2, sampleRate: 44100,
    getChannelData: channel => channel ? [1, 0] : [-2, 2]
  });
  const bytes = Buffer.from(await blob.arrayBuffer());
  assert.equal(bytes.toString('ascii', 0, 4), 'RIFF');
  assert.equal(bytes.readUInt32LE(4), bytes.length - 8);
  assert.equal(bytes.readUInt16LE(22), 2);
  assert.equal(bytes.readUInt32LE(24), 44100);
  assert.equal(bytes.readUInt32LE(40), 8);
  assert.deepEqual([44, 46, 48, 50].map(at => bytes.readInt16LE(at)), [-32767, 16384, 32767, 0]);
});
