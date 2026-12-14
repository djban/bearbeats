import { $, slider, waveform } from './ui.js';
import { newBoard } from './kit.js';

export function padEditor(sounds, sampler, setPad, addTrack) {
  const dialog = $('#editor');
  const select = $('#pad-sound');
  const level = $('#level');
  const trim = $('#sample-wave');
  const start = $('#trim-start');
  const end = $('#trim-end');
  const region = $('#selection');
  const duration = () => sounds.get(select.value).duration;

  function updateWindow(from, to) {
    const length = duration();
    start.value = +Math.max(0, Math.min(from, length - 0.01)).toFixed(3);
    end.value = +Math.min(length, Math.max(to, Number(start.value) + 0.01)).toFixed(3);
    start.max = Number(end.value) - 0.01;
    end.max = length;
    region.style.left = start.value / length * 100 + '%';
    region.style.right = (1 - end.value / length) * 100 + '%';
  }

  function draft() {
    const pad = { id: select.value, level: Number(level.value) };
    if (Number(start.value)) pad.start = Number(start.value);
    if (Number(end.value) < duration()) pad.end = Number(end.value);
    return pad;
  }

  function fill(pad) {
    select.value = pad.id;
    $('#trim-wave').innerHTML = waveform(sounds.get(pad.id));
    updateWindow(pad.start ?? 0, pad.end ?? duration());
    slider(level, pad.level);
    sampler.silence('edit');
  }

  let edge;
  function adjust(event) {
    const bounds = trim.getBoundingClientRect();
    const time = (event.clientX - bounds.left) / bounds.width * duration();
    if (event.type === 'pointerdown') {
      trim.setPointerCapture(event.pointerId);
      edge = Math.abs(time - start.value) < Math.abs(time - end.value) ? start : end;
    }
    if (!trim.hasPointerCapture(event.pointerId)) return;
    edge.value = time.toFixed(3);
    edge.onchange();
  }
  trim.onpointerdown = trim.onpointermove = adjust;
  start.onchange = () => updateWindow(Math.min(Number(start.value), Number(end.value) - 0.01), Number(end.value));
  end.onchange = () => updateWindow(Number(start.value), Number(end.value) || duration());
  $('#full-clip').onclick = () => updateWindow(0, duration());
  select.onchange = () => fill({ id: select.value, level: level.value });
  level.oninput = () => slider(level, level.value);
  dialog.onclose = () => sampler.silence('edit');
  $('#preview').onclick = () => sampler.trigger('edit', draft())
    .catch(() => { $('#trim-wave').textContent = 'Preview unavailable'; });

  return function edit(key, layout, board) {
    $('#edit-title').textContent = 'Edit pad ' + key;
    select.replaceChildren(...Array.from(sounds.values(), sound => new Option(sound.name, sound.id)));
    fill(board.pads[key]);
    $('#restore').onclick = () => fill(newBoard(layout).pads[key]);
    const pin = $('#pin');
    pin.disabled = board.tracks.some(t => t.key === key);
    pin.lastChild.textContent = pin.disabled ? 'In sequencer' : 'Add track';
    $('#save-pad').onclick = () => {
      setPad(key, draft());
      dialog.close();
    };
    pin.onclick = () => {
      $('#save-pad').click();
      addTrack(key);
    };
    dialog.showModal();
  };
}
