import { layouts, newBoard } from './kit.js';

const projectKey = 'bear-beats.project.v1';

export function readProject() {
  const boards = Object.fromEntries(Object.keys(layouts).map(layout => [layout, newBoard(layout)]));
  const initial = { bpm: 96, volume: 75, click: false, layout: 'grid', boards };
  try {
    const saved = JSON.parse(localStorage.getItem(projectKey));
    if (!saved || !Object.hasOwn(layouts, saved.layout)) return initial;
    if (!Number.isInteger(saved.bpm) || saved.bpm < 40 || saved.bpm > 240) return initial;
    if (!Number.isFinite(saved.volume) || saved.volume < 0 || saved.volume > 100) return initial;
    for (const [layout, board] of Object.entries(boards)) {
      const data = saved.boards?.[layout];
      if (!data || ![1, 2, 4].includes(data.bars)) continue;
      if (!Object.keys(board.pads).every(key => data.pads?.[key]?.id)) continue;
      if (!Array.isArray(data.tracks) || !data.tracks.every(t => Object.hasOwn(board.pads, t.key) && Array.isArray(t.steps))) continue;
      boards[layout] = data;
    }
    return { ...saved, boards };
  } catch {
    // Storage may be blocked in a private browser. The in-memory kit still works.
  }
  return initial;
}

export function saveProject(project) {
  localStorage.setItem(projectKey, JSON.stringify(project));
}

// Keep binary audio out of localStorage. Resolve writes only after commit, so
// a quota failure can't leave the UI claiming a sample was saved.
let connection;
export function sampleStore(action, value) {
  connection ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('bear-beats', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('samples', { keyPath: 'id' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return connection.then(database => new Promise((resolve, reject) => {
    const transaction = database.transaction('samples', action === 'getAll' ? 'readonly' : 'readwrite');
    const request = transaction.objectStore('samples')[action](value);
    transaction.oncomplete = () => resolve(request.result);
    transaction.onabort = () => reject(transaction.error);
  }));
}
