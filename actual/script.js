import { kit, layouts, newBoard, stepsPerBar, toggleStep } from './studio/kit.js';
import metadata from './studio/metadata.js';
import { Sampler, Transport } from './studio/audio.js';
import { library } from './studio/library.js';
import { drawPads, drawTracks, flash, markStep } from './studio/board.js';
import { readProject, saveProject, sampleStore } from './studio/storage.js';
import { makeSample, setupRecorder } from './studio/record.js';
import { padEditor } from './studio/editor.js';
import { $, icon, notify, slider } from './studio/ui.js';

document.querySelectorAll('[data-icon]').forEach(node => { node.outerHTML = icon(node.dataset.icon); });
const sounds = new Map(kit.map(sound => [sound.id, { ...sound, ...metadata[sound.id] }]));
const project = readProject();
const requested = new URLSearchParams(location.search).get('layout');
if (Object.hasOwn(layouts, requested)) project.layout = requested;
let board = project.boards[project.layout];
let page = 0;
let currentStep = -1;
let picking = null;
let armed = false;
let canSave = true;
let lastVolume = project.volume || 75;
let previewRow;
const undo = [];
const sampler = new Sampler(sounds);
const transport = new Transport(sampler, project, onStep, playbackFailed);

function save() {
  if (!canSave) return;
  try {
    saveProject(project);
  } catch {
    notify('Browser storage unavailable. Changes will last for this session');
  }
}

function remember() {
  undo.push(structuredClone(board));
  if (undo.length > 50) undo.shift();
  $('#undo').disabled = false;
}

function refreshTracks() {
  drawTracks(board, sounds, page, currentStep);
}

function refreshBoard() {
  drawPads(project.layout, board, sounds, picking);
  refreshTracks();
}

function updateTransport() {
  const playing = transport.running;
  $('#play').innerHTML = icon(playing ? 'pause' : 'play');
  $('#play').title = (playing ? 'Pause' : 'Play') + ' pattern (Space)';
  $('#play').setAttribute('aria-label', playing ? 'Pause pattern' : 'Play pattern');
  $('#live').setAttribute('aria-pressed', armed);
  $('#live').lastChild.textContent = armed ? 'Recording hits' : 'Live record';
}

function resetPreview() {
  if (previewRow) {
    previewRow.querySelector('.icon').outerHTML = icon('play');
    previewRow.classList.remove('previewing');
    previewRow = null;
  }
}

function pause() {
  transport.stop();
  resetPreview();
  armed = false;
  updateTransport();
}

function stop() {
  pause();
  currentStep = -1;
  markStep(-1);
}

function playbackFailed(error) {
  stop();
  notify(error.message || 'Could not start playback');
}

function start() {
  if (transport.running) return;
  transport.start(board, currentStep + 1).catch(playbackFailed);
  updateTransport();
}

function onStep(step, hits) {
  currentStep = step;
  const visiblePage = Math.floor(step / stepsPerBar);
  if (page !== visiblePage && visiblePage < board.bars) {
    page = visiblePage;
    refreshTracks();
  } else markStep(step);
  hits.forEach(hit => flash(hit.key));
}

function changeVolume(value) {
  if (value) lastVolume = value;
  project.volume = value;
  slider($('#volume'), value);
  sampler.setVolume(value);
  $('#mute').innerHTML = icon(value ? 'volume-2' : 'volume-x');
  $('#mute').title = value ? 'Mute' : 'Unmute';
  $('#mute').setAttribute('aria-label', $('#mute').title);
}

function tempo(value) {
  project.bpm = Math.max(40, Math.min(240, Math.round(Number(value) || project.bpm)));
  $('#bpm').value = project.bpm;
  save();
}

$('#volume').oninput = event => { changeVolume(Number(event.target.value)); save(); };
$('#mute').onclick = () => { changeVolume(project.volume ? 0 : lastVolume); save(); };
$('#play').onclick = () => transport.running ? pause() : start();
$('#stop').onclick = stop;
$('#bpm').onchange = event => tempo(event.target.value);
$('#bpm').onkeydown = event => { if (event.key === 'Enter') event.target.blur(); };
$('#slower').onclick = () => tempo(project.bpm - 1);
$('#faster').onclick = () => tempo(project.bpm + 1);
$('#click').onclick = () => {
  project.click = !project.click;
  $('#click').setAttribute('aria-pressed', project.click);
  if (project.click) sampler.unlock().then(() => sampler.load('Claves')).catch(playbackFailed);
  save();
};
$('#live').onclick = () => {
  armed = !armed;
  if (armed) start();
  updateTransport();
};

$('#export').onclick = async () => {
  if (!board.tracks.some(t => !t.muted && t.steps.some(s => s < board.bars * stepsPerBar) && board.pads[t.key].level)) {
    return notify('Add an audible step to the pattern before exporting');
  }
  const button = $('#export');
  button.disabled = true;
  const bpm = project.bpm;
  const pattern = structuredClone(board);
  try {
    await sampler.unlock();
    const wav = await sampler.render(pattern, bpm);
    const link = document.createElement('a');
    link.href = URL.createObjectURL(wav);
    link.download = 'Bear-Beats-' + bpm + 'bpm.wav';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  } catch (error) {
    notify(error.message || 'Export failed');
  } finally {
    button.disabled = false;
  }
};

// The library is a permanent rail on desktop and a drawer on narrow screens.
function drawer(open) {
  const wasOpen = $('#library').classList.contains('open');
  $('#library').classList.toggle('open', open);
  $('#backdrop').hidden = !open;
  $('main').inert = $('.topbar').inert = open;
  if (open) $('#close-library').focus();
  else if (wasOpen) $('#open-library').focus();
}
$('#open-library').onclick = () => drawer(true);
$('#close-library').onclick = $('#backdrop').onclick = () => drawer(false);
matchMedia('(max-width: 900px)').onchange = () => drawer(false);

function pick(choice) {
  picking = choice;
  $('#assign').hidden = !choice;
  if (choice) {
    drawer(false);
    $('#assign span').textContent = choice === 'track' ? 'Choose a pad to add a track' : 'Choose a pad for “' + choice.name + '”';
    $('main').scrollTop = 0;
  }
  drawPads(project.layout, board, sounds, choice);
}
$('#cancel-assign').onclick = () => pick(null);

function preview(sound, row) {
  const same = previewRow === row;
  sampler.silence('preview');
  resetPreview();
  if (same) return;
  previewRow = row;
  row.querySelector('.icon').outerHTML = icon('square');
  row.classList.add('previewing');
  sampler.trigger('preview', sound, resetPreview).catch(error => {
    resetPreview();
    notify(error.message);
  });
}

async function storeSample(sample) {
  const { buffer, ...sound } = sample;
  sounds.set(sound.id, sound);
  // Keep small one-shots ready without retaining every decoded multi-minute import.
  if (buffer.duration <= 10) sampler.cache.set(sound.id, Promise.resolve(buffer));
  refreshLibrary(true);
  try {
    await sampleStore('put', sound);
  } catch {
    sound.temporary = true;
    notify('Storage full or unavailable. This sound will last for this session');
  }
}

async function importFiles(files, key) {
  if (!files.length) return;
  const target = board;
  let first;
  const failed = [];
  try {
    await sampler.unlock();
  } catch {
    notify('Audio playback is unavailable in this browser');
    return;
  }
  for (const file of files) {
    try {
      const name = file.name.replace(/\.[^.]+$/, '').slice(0, 60) || 'Imported sound';
      const sound = await makeSample(sampler, file, name);
      first ??= sound;
      await storeSample(sound);
    } catch (error) {
      failed.push(error.name === 'Error' ? error.message : 'Could not decode ' + file.name);
    }
  }
  if (first && target === board) {
    if (key) setPad(key, { level: board.pads[key].level, id: first.id });
    else pick(first);
  }
  if (failed.length) notify(failed.join(' · '));
}

async function remove(sound) {
  if (!confirm('Delete “' + sound.name + '” and reset any pads using it?')) return;
  try {
    if (!sound.temporary) await sampleStore('delete', sound.id);
  } catch {
    notify('Could not delete the stored sound');
    return;
  }
  stop();
  pick(null);
  sounds.delete(sound.id);
  sampler.cache.delete(sound.id);
  repairPads();
  undo.length = 0;
  $('#undo').disabled = true;
  refreshBoard();
  refreshLibrary();
  save();
}

function repairPads() {
  for (const [layout, saved] of Object.entries(project.boards)) {
    const defaults = newBoard(layout);
    for (const [key, pad] of Object.entries(saved.pads)) {
      if (!sounds.has(pad.id)) saved.pads[key] = defaults.pads[key];
    }
  }
}

const record = setupRecorder(sampler, async sound => {
  await storeSample(sound);
  pick(sound);
});
$('#record').onclick = () => { stop(); record(); };

function addTrack(key) {
  if (board.tracks.some(t => t.key === key)) {
    notify('That pad already has a track');
    return;
  }
  remember();
  board.tracks.push({ key, steps: [] });
  refreshTracks();
  save();
  $('#add-track').scrollIntoView({ block: 'nearest' });
}

function setPad(key, next) {
  remember();
  sampler.silence(key);
  sampler.silenceTrack(key);
  board.pads[key] = next;
  pick(null);
  refreshTracks();
  save();
}

function hit(key) {
  if (!Object.hasOwn(board.pads, key)) return;
  if (picking === 'track') {
    pick(null);
    addTrack(key);
    return;
  }
  if (picking) {
    setPad(key, { level: board.pads[key].level, id: picking.id });
    flash(key);
    return;
  }
  flash(key);
  sampler.trigger(key, board.pads[key]).catch(error => notify(error.message));
  if (!armed) return;
  const step = transport.nearestStep();
  let track = board.tracks.find(t => t.key === key);
  if (track?.steps.includes(step)) return;
  remember();
  if (!track) {
    track = { key, steps: [] };
    board.tracks.push(track);
  }
  track.steps.push(step);
  refreshTracks();
  save();
}

$('#layouts').onclick = event => {
  const layout = event.target.closest('button')?.dataset.layout;
  if (!layout || layout === project.layout) return;
  stop();
  pick(null);
  project.layout = layout;
  board = project.boards[layout];
  page = 0;
  undo.length = 0;
  $('#undo').disabled = true;
  history.replaceState(null, '', '?layout=' + layout);
  refreshBoard();
  save();
};

const pads = $('#pads');
pads.onpointerdown = event => {
  const play = event.target.closest('.pad-play');
  if (!play || event.button !== 0) return;
  // Scrolling on touch cancels click. Mouse and pen can play on first contact.
  play.playedOnPress = event.pointerType !== 'touch';
  if (play.playedOnPress) hit(play.closest('.pad').dataset.key);
};
pads.onclick = event => {
  const key = event.target.closest('.pad')?.dataset.key;
  if (event.target.closest('.edit')) editPad(key, project.layout, board);
  else if (key && (event.detail === 0 || !event.target.closest('.pad-play')?.playedOnPress)) hit(key);
};
pads.ondragover = event => {
  event.preventDefault();
  event.target.closest('.pad')?.classList.add('over');
};
pads.ondragleave = event => event.target.closest('.pad')?.classList.remove('over');
pads.ondrop = event => {
  event.preventDefault();
  const pad = event.target.closest('.pad');
  if (!pad) return;
  pad.classList.remove('over');
  const key = pad.dataset.key;
  const id = event.dataTransfer.getData('application/x-bear-beats');
  if (sounds.has(id)) setPad(key, { level: board.pads[key].level, id });
  else importFiles([...event.dataTransfer.files], key);
};
document.ondragover = document.ondrop = event => event.preventDefault();

document.onkeydown = event => {
  if ($('dialog[open]')) return;
  if (event.key === 'Escape') {
    if ($('#library').classList.contains('open')) drawer(false);
    else if (picking) pick(null);
    else stop();
    return;
  }
  if (event.ctrlKey || event.metaKey || event.altKey || event.target.matches('input, select, textarea') || $('main').inert) return;
  if (event.code === 'Space' && !event.target.matches('button:focus-visible')) {
    event.preventDefault();
    if (!event.repeat) $('#play').click();
  } else if (!event.repeat) hit(event.key.toUpperCase());
};

const editPad = padEditor(sounds, sampler, setPad, addTrack);
document.querySelectorAll('.close').forEach(button => {
  button.onclick = () => button.closest('dialog').close();
});

$('#add-track').onclick = () => pick('track');
$('#tracks').onclick = event => {
  const row = event.target.closest('.lane[data-key]');
  if (!row) return;
  const track = board.tracks.find(t => t.key === row.dataset.key);
  const button = event.target.closest('button');
  if (!button) return;
  if (button.classList.contains('track-name')) return hit(track.key);
  remember();
  if (button.hasAttribute('data-step')) {
    const step = Number(button.dataset.step);
    toggleStep(track, step);
    button.setAttribute('aria-pressed', track.steps.includes(step));
  } else {
    sampler.silenceTrack(track.key);
    if (button.classList.contains('remove')) board.tracks.splice(board.tracks.indexOf(track), 1);
    else track.muted = !track.muted;
    refreshTracks();
  }
  save();
};
$('#bars').onchange = event => {
  remember();
  board.bars = Number(event.target.value);
  page = Math.min(page, board.bars - 1);
  refreshTracks();
  save();
};
$('#pages').onclick = event => {
  if (!event.target.matches('button')) return;
  page = Number(event.target.dataset.page);
  refreshTracks();
};
$('#clear').onclick = () => {
  remember();
  board.tracks.forEach(track => {
    sampler.silenceTrack(track.key);
    track.steps = [];
  });
  refreshTracks();
  save();
};
$('#undo').onclick = () => {
  if (!undo.length) return;
  Object.assign(board, undo.pop());
  $('#undo').disabled = !undo.length;
  page = Math.min(page, board.bars - 1);
  refreshBoard();
  save();
};

let refreshLibrary;
async function init() {
  try {
    for (const sound of await sampleStore('getAll')) sounds.set(sound.id, sound);
  } catch {
    // Never persist default pads over saved assignments during a temporary
    // IndexedDB failure. They may be loadable on the next visit.
    canSave = false;
    notify('Storage unavailable. Changes will last for this session');
  }
  repairPads();
  refreshLibrary = library(sounds, preview, pick, remove, importFiles);
  changeVolume(project.volume);
  $('#bpm').value = project.bpm;
  $('#click').setAttribute('aria-pressed', project.click);
  refreshBoard();
  save();
}
init();
window.addEventListener('pagehide', () => {
  $('#recorder').close();
  stop();
});
