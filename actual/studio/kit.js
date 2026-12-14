// IDs match the original filenames, including case on static hosts.
const groups = [
  ['Kicks', 'drums', 'KICKS', { kick11: 'Deep kick', kick13: 'Punch kick', kick3: 'Short kick' }],
  ['Snares', 'drums', 'SNARES', { snare1: 'Dry snare', snare5: 'Snap snare', snare6: 'Wide snare' }],
  ['Hi-hats', 'tops', 'HIHATS', { chat1: 'Closed hat', chat3: 'Tight hat', ohat1: 'Open hat', ohat5: 'Loose hat' }],
  ['Percussion', 'tops', 'PERCUSSION', { perc2: 'Perc 1', perc6: 'Perc 2', perc7: 'Perc 3' }],
  ['Percussion', 'tops', '', { Claves: 'Claves' }],
  ['Bass', 'bass', 'BASS', { bass1: 'Bass 1', bass3: 'Bass 2', bass4: 'Bass 3', obass2: 'Bass 4' }],
  ['Drum loops', 'loops', 'DRUMLOOPS', { drum1: 'Drum loop 1', drum2: 'Drum loop 2', drum3: 'Drum loop 3', drum4: 'Drum loop 4' }],
  ['Melodies', 'melody', 'MELODIES', { loop1: 'Melody 1', loop4: 'Melody 2', loop5: 'Melody 3', loop7: 'Melody 4', loop10: 'Melody 5' }],
  ['Clips', 'clips', '', { cubstarttest: 'Wake', ...Object.fromEntries(
    Array.from({ length: 8 }, (_, i) => ['cantsay' + i, 'Can’t say ' + (i + 1)])
  ) }]
];

export const kit = groups.flatMap(([group, color, folder, sounds]) =>
  Object.entries(sounds).map(([id, name]) => ({
    id, name, group, color, path: [folder, id + '.wav'].filter(Boolean).join('/')
  }))
);

export const layouts = {
  grid: {
    rows: ['12345', 'QWERT', 'ASDFG', 'ZXCVB', '67890'],
    sounds: [
      'kick11', 'kick13', 'kick3', 'snare1', 'snare5',
      'chat1', 'chat3', 'ohat1', 'ohat5', 'perc2',
      'perc6', 'bass1', 'bass3', 'bass4', 'obass2',
      'snare6', 'drum1', 'drum2', 'drum3', 'drum4',
      'loop1', 'loop4', 'loop5', 'loop7', 'loop10'
    ]
  },
  keyboard: {
    rows: ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'],
    sounds: [
      'drum2', 'drum3', 'drum4', 'loop7', 'kick11', 'kick13', 'kick3', 'snare1', 'snare5', 'snare6',
      'loop1', 'loop4', 'loop5', 'bass1', 'bass3', 'bass4', 'obass2', 'perc6', 'perc7',
      'loop7', 'drum1', 'chat1', 'chat3', 'ohat1', 'ohat5', 'perc2'
    ]
  },
  numpad: {
    rows: ['123', '456', '789'],
    sounds: kit.filter(sound => sound.group === 'Clips').map(sound => sound.id)
  }
};

export const stepsPerBar = 16;
export const stepDuration = bpm => 60 / bpm / 4;
export const keysFor = layout => [...layouts[layout].rows.join('')];

export function newBoard(layout) {
  const keys = keysFor(layout);
  const pads = Object.fromEntries(keys.map((key, index) => [key, { id: layouts[layout].sounds[index], level: 100 }]));
  const tracks = layout === 'numpad'
    ? ['1', '2', '3', '4'].map(key => ({ key, steps: [] }))
    : [
        ['kick11', [0, 6, 8, 10]], ['snare1', [4, 12]],
        ['chat1', [0, 2, 4, 6, 8, 10, 12, 14]], ['perc2', [3, 7, 15]]
      ].map(([id, steps]) => ({ key: keys[layouts[layout].sounds.indexOf(id)], steps }));
  return { pads, tracks, bars: 1 };
}

export function toggleStep(track, step) {
  const index = track.steps.indexOf(step);
  if (index === -1) track.steps.push(step);
  else track.steps.splice(index, 1);
}

// Each pad has its own voice. End a long sample at the next hit or loop seam.
export function hitsAt(board, step) {
  const hits = [];
  for (const track of board.tracks) {
    if (track.muted || !track.steps.includes(step)) continue;
    const end = Math.min(board.bars * stepsPerBar, ...track.steps.filter(s => s > step));
    hits.push({ key: track.key, ...board.pads[track.key], length: end - step });
  }
  return hits;
}
