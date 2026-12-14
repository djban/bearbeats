import { $, time, waveform } from './ui.js';
import { peaks, encodeWave } from './wave.js';

// Decode before assignment. Reject unsupported files without disturbing a pad.
export async function makeSample(sampler, blob, name, recording = false) {
  if (blob.size > 32 * 1024 * 1024) throw Error('Choose an audio file under 32 MB');
  const buffer = await sampler.decode({ blob });
  if (buffer.duration < 0.01) throw Error('Choose a sound at least 0.01 seconds long');
  if (buffer.duration > 120) throw Error('Choose a clip up to two minutes long');
  return {
    id: 'user-' + crypto.getRandomValues(new Uint32Array(4)).join('-'), name, group: 'My sounds', color: 'custom',
    duration: buffer.duration, peaks: peaks(buffer.getChannelData(0)),
    blob: recording ? encodeWave(buffer) : blob, buffer
  };
}

export function setupRecorder(sampler, onSave) {
  const dialog = $('#recorder');
  const finish = $('#finish');
  const status = $('#rec-status');
  const name = $('#take-name');
  let session;

  function release(take) {
    clearInterval(take.timer);
    if (take.recorder?.state === 'recording') take.recorder.stop();
    take.stream?.getTracks().forEach(track => track.stop());
  }

  function fail(take, message) {
    if (session !== take) return;
    status.textContent = message;
    finish.hidden = true;
    take.failed = true;
    release(take);
  }

  async function open() {
    const take = {};
    session = take;
    $('#take').hidden = $('#listen').hidden = true;
    $('#rec-time').textContent = '0:00';
    status.textContent = 'Waiting for microphone access…';
    finish.textContent = 'Stop recording';
    finish.disabled = false;
    finish.hidden = true;
    dialog.showModal();
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      fail(take, 'Recording needs microphone support on HTTPS or localhost');
      return;
    }
    try {
      await sampler.unlock();
      if (session !== take) return;
      take.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (session !== take) return release(take);
      const chunks = [];
      const recorder = new MediaRecorder(take.stream);
      take.recorder = recorder;
      recorder.ondataavailable = event => chunks.push(event.data);
      recorder.onerror = () => fail(take, 'Recording failed. Check your microphone and try again');
      recorder.onstop = async () => {
        release(take);
        if (session !== take || take.failed) return;
        finish.disabled = true;
        status.textContent = 'Preparing recording…';
        try {
          const blob = new Blob(chunks, { type: recorder.mimeType });
          const sample = await makeSample(sampler, blob, 'Recording', true);
          if (session !== take) return;
          take.sample = sample;
          name.value = sample.name;
          $('#take-wave').innerHTML = waveform(sample);
          $('#take').hidden = $('#listen').hidden = false;
          status.textContent = 'Preview your take before saving';
          finish.textContent = 'Save sound';
          finish.disabled = false;
          name.select();
        } catch {
          fail(take, 'Could not read this take. Try recording a longer sound');
        }
      };
      recorder.start();
      finish.hidden = false;
      status.textContent = 'Recording from your microphone · 60 seconds max';
      const start = performance.now();
      take.timer = setInterval(() => {
        const seconds = (performance.now() - start) / 1000;
        $('#rec-time').textContent = time(seconds);
        if (seconds >= 60) release(take);
      }, 100);
    } catch (error) {
      fail(take, error.name === 'NotAllowedError'
        ? 'Microphone access was denied. Allow it in your browser settings and try again'
        : 'Microphone unavailable. Check that it’s connected and try again');
    }
  }

  finish.onclick = () => {
    if (session.sample) {
      const sample = session.sample;
      sample.name = name.value.trim() || 'Recording';
      dialog.close();
      onSave(sample);
    } else {
      finish.disabled = true;
      release(session);
    }
  };
  $('#listen').onclick = () => sampler.trigger('take', session.sample)
    .catch(() => { status.textContent = 'Could not play this recording'; });
  dialog.onclose = () => {
    const previous = session;
    session = null;
    release(previous);
    sampler.silence('take');
  };
  return open;
}
