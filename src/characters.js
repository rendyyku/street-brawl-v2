/**
 * Fighter definitions for v2: assets, movement feel, theme and the moves that make each one distinct.
 * Pose names map to cells on the two 4x4 sheets (see POSE in demo.js); B-sheet poses are
 * character-specific, so the same slot means a different move per fighter (e.g. B8 = Nadia's
 * blown-kiss heart, OWI's collar grab).
 */
export const FIGHTERS = {
  rendy: {
    id: 'rendy',
    name: 'RENDY',
    title: 'Claude Code Striker',
    theme: {
      primary: '#d97757',
      secondary: '#4ade80',
      core: '#fef3c7',
      dark: '#0a0806',
      particle: 'code',
      slashColors: ['#d97757', '#4ade80'],
    },
    move: { dashSpeed: 15, gravity: 0.95, jump: -19, approach: 'blink' },
    rushName: 'GIT PUSH RUSH',
    ultName: 'CLAUDE CODE OVERDRIVE',
    ultStyle: 'teleport',
  },
  nadia: {
    id: 'nadia',
    name: 'NADIA',
    title: 'Sarjana Fighter',
    theme: {
      primary: '#f43f5e',
      secondary: '#fda4af',
      core: '#fff1f2',
      dark: '#1a0410',
      particle: 'petal',
      slashColors: ['#fb7185', '#ffffff'],
    },
    move: { dashSpeed: 13, gravity: 0.82, jump: -20, approach: 'glide' },
    rushName: 'ROSE DASH BARRAGE',
    ultName: 'HEARTSTORM BLOOM',
    ultStyle: 'petals',
  },
  owi: {
    id: 'owi',
    name: 'OWI',
    title: 'Blusukan Builder',
    theme: {
      primary: '#f59e0b',
      secondary: '#fde68a',
      core: '#fffbeb',
      dark: '#140c02',
      particle: 'cone',
      slashColors: ['#f59e0b', '#94a3b8'],
    },
    move: { dashSpeed: 9, gravity: 1.15, jump: -17, approach: 'stomp' },
    rushName: 'BLUSUKAN ROLLER',
    ultName: 'INFRASTRUKTUR FINALE',
    ultStyle: 'girders',
  },
  ganjar: {
    id: 'ganjar',
    name: 'GANJAR',
    title: 'Morning Run Sprinter',
    theme: {
      primary: '#ef4444',
      secondary: '#86efac',
      core: '#ffffff',
      dark: '#140606',
      particle: 'medal',
      slashColors: ['#f97316', '#86efac'],
    },
    move: { dashSpeed: 23, gravity: 1.0, jump: -19, approach: 'sprint' },
    rushName: 'MORNING RUN RUSH',
    ultName: 'MARATHON FINALE',
    ultStyle: 'laps',
  },
};

FIGHTERS.reza = {
  id: 'reza',
  name: 'REZA',
  title: 'Jenderal Ragnamok',
  theme: {
    primary: '#dc2626',
    secondary: '#facc15',
    core: '#fef3c7',
    dark: '#0a0000',
    particle: 'chat',
    slashColors: ['#dc2626', '#facc15'],
  },
  move: { dashSpeed: 11, gravity: 1.05, jump: -18, approach: 'stomp' },
  rushName: 'RAGNAMOK RAID',
  ultName: 'PUTUSAN RONGAWI',
  ultStyle: 'legion',
};

FIGHTERS.owo = {
  id: 'owo',
  name: 'OWO',
  title: 'Jenderal Gemoy',
  theme: {
    primary: '#f97316',
    secondary: '#facc15',
    core: '#fff7ed',
    dark: '#140500',
    particle: 'note',
    slashColors: ['#f97316', '#ef4444'],
  },
  move: { dashSpeed: 12, gravity: 1.08, jump: -17.5, approach: 'stomp' },
  rushName: 'OKE GAS RUSH',
  ultName: 'SAWIT INFERNO',
  ultStyle: 'inferno',
};

FIGHTERS.timothy = {
  id: 'timothy',
  name: 'TIMOTHY',
  title: 'King Kripto',
  theme: {
    primary: '#facc15',
    secondary: '#22c55e',
    core: '#fefce8',
    dark: '#020a06',
    particle: 'coin',
    slashColors: ['#facc15', '#22c55e'],
  },
  move: { dashSpeed: 16, gravity: 0.95, jump: -19, approach: 'sprint' },
  rushName: 'BULL RUN RUSH',
  ultName: 'KING KRIPTO',
  ultStyle: 'kripto',
};

export const FIGHTER_ORDER = ['rendy', 'nadia', 'owi', 'ganjar', 'reza', 'owo', 'timothy'];
