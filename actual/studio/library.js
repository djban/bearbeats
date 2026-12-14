import { $, escapeText, icon } from './ui.js';

export function library(sounds, preview, assign, remove, importFiles) {
  const search = $('#search');
  const category = $('#category');
  const list = $('#sounds');
  const groups = new Set(['All sounds', 'My sounds', ...Array.from(sounds.values(), sound => sound.group)]);
  for (const group of groups) category.add(new Option(group, group));

  function render() {
    const query = search.value.toLowerCase().trim();
    const visible = Array.from(sounds.values()).filter(sound =>
      (category.value === 'All sounds' || category.value === sound.group) &&
      (sound.name + ' ' + sound.group).toLowerCase().includes(query)
    );
    $('#count').textContent = visible.length;
    list.innerHTML = visible.map(sound => {
      const name = escapeText(sound.name);
      const trash = sound.blob
        ? `<button class="plain delete" title="Delete ${name}" aria-label="Delete ${name}">${icon('trash-2')}</button>`
        : '';
      return `<div class="sound" draggable="true" data-id="${sound.id}" data-color="${sound.color}">
        <button class="plain audition" title="Preview ${name}" aria-label="Preview ${name}">
          ${icon('play')}<span class="sound-name">${name}</span><span class="duration">${sound.duration.toFixed(2)} s</span>
        </button>
        ${trash}
        <button class="plain assign" title="Assign ${name} to a pad" aria-label="Assign ${name} to a pad">${icon('plus')}</button>
      </div>`;
    }).join('') || '<p class="empty">' + (query ? 'No matching sounds' : 'Import or record a sound to add it here') + '</p>';
    list.scrollTop = 0;
  }

  search.oninput = category.onchange = render;
  list.onclick = event => {
    const row = event.target.closest('.sound');
    if (!row) return;
    const sound = sounds.get(row.dataset.id);
    if (event.target.closest('.assign')) assign(sound);
    else if (event.target.closest('.delete')) remove(sound);
    else preview(sound, row);
  };
  list.ondragstart = event => {
    const row = event.target.closest('.sound');
    if (!row) return;
    event.dataTransfer.setData('application/x-bear-beats', row.dataset.id);
    event.dataTransfer.effectAllowed = 'copy';
  };
  $('#import').onclick = () => $('#files').click();
  $('#files').onchange = event => {
    importFiles([...event.target.files]);
    event.target.value = '';
  };
  $('#library').ondragover = event => event.preventDefault();
  $('#library').ondrop = event => {
    event.preventDefault();
    importFiles([...event.dataTransfer.files]);
  };
  render();
  return function refresh(showCustom = false) {
    if (showCustom) {
      search.value = '';
      category.value = 'My sounds';
    }
    render();
  };
}
