import { $, icon, escapeText, waveform } from './ui.js';
import { layouts, stepsPerBar } from './kit.js';

export function drawPads(layout, board, sounds, assigning) {
  const pads = $('#pads');
  pads.className = layout;
  document.querySelectorAll('[data-layout]').forEach(button => {
    button.setAttribute('aria-pressed', button.dataset.layout === layout);
  });
  pads.innerHTML = layouts[layout].rows.map(row =>
    '<div class="pad-row">' + [...row].map(key => {
      const sound = sounds.get(board.pads[key].id);
      const name = escapeText(sound.name);
      return `<div class="pad" data-key="${key}" data-color="${sound.color}">
        <button class="pad-play" aria-label="${assigning ? 'Assign to' : 'Play'} ${name} (${key})" title="${key} · ${name}">
          <span class="pad-label"><kbd>${key}</kbd><span>${name}</span></span>
          ${waveform(sound, board.pads[key])}
        </button>
        <button class="edit plain" aria-label="Edit pad ${key}" title="Edit pad ${key}">${icon('ellipsis')}</button>
      </div>`;
    }).join('') + '</div>'
  ).join('');
}

export function flash(key) {
  const pad = $('#pads [data-key="' + key + '"]');
  if (!pad) return;
  pad.classList.add('hit');
  clearTimeout(pad.release);
  pad.release = setTimeout(() => pad.classList.remove('hit'), 140);
}

export function drawTracks(board, sounds, page, currentStep) {
  $('#bars').value = board.bars;
  $('#pages').hidden = board.bars === 1;
  $('#pages').innerHTML = Array.from({ length: board.bars }, (_, n) =>
    `<button data-page="${n}" aria-label="Bar ${n + 1}" aria-pressed="${n === page}">${n + 1}</button>`
  ).join('');
  const positions = Array.from({ length: stepsPerBar }, (_, i) => i + stepsPerBar * page);
  const numbers = positions.map(step =>
    `<span data-step="${step}">${step % stepsPerBar + 1}</span>`
  ).join('');
  const rows = board.tracks.map(({ key, steps, muted }) => {
    const sound = sounds.get(board.pads[key].id);
    const name = escapeText(sound.name);
    const cells = positions.map(step =>
      `<button data-step="${step}" aria-label="${name} ${key}, step ${step + 1}" aria-pressed="${steps.includes(step)}"></button>`
    ).join('');
    return `<div class="lane ${muted ? 'muted' : ''}" data-key="${key}" data-color="${sound.color}">
      <div class="track-label">
        <button class="plain toggle-mute" title="${muted ? 'Unmute' : 'Mute'} ${name}" aria-label="${muted ? 'Unmute' : 'Mute'} ${name}">${icon(muted ? 'volume-x' : 'volume-2')}</button>
        <button class="plain track-name" title="Play ${name} (${key})"><span>${name}</span></button>
      </div>
      ${cells}
      <button class="plain remove" title="Remove ${name} track" aria-label="Remove ${name} track">${icon('x')}</button>
    </div>`;
  });
  $('#tracks').innerHTML = '<div class="lane ruler"><span></span>' + numbers + '</div>' + rows.join('');
  $('#add-track').disabled = board.tracks.length === Object.keys(board.pads).length;
  markStep(currentStep);
}

export function markStep(step) {
  document.querySelectorAll('#tracks .current').forEach(cell => cell.classList.remove('current'));
  document.querySelectorAll('#tracks [data-step="' + step + '"]').forEach(cell => cell.classList.add('current'));
}
