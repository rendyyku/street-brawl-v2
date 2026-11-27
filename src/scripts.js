/**
 * Per-fighter showcase choreography. Each script is a list of [frame, action(k)] where `k`
 * is the demo API (pose changes, hits, fx, camera). Approach, combo route, rush and the
 * phase-3 ultimate attack differ per fighter; phases 1/2/4/5 share a structure but use the
 * fighter's theme, domain and strip.
 */

const at = (base, list) => list.map(([t, fn]) => [base + t, fn]);

function approach(k) {
  const { A, D, F } = k;
  const target = D.x - A.facing * 115;
  switch (F.move.approach) {
    case 'blink':
      return [
        [0, () => { k.pose(A, 'taunt'); }],
        [26, () => { k.burst(A.x, A.y - 100, 'code', 16); A.hidden = true; k.sfx('whoosh'); }],
        [32, () => { A.x = target; A.hidden = false; k.pose(A, 'dash', { pop: 1.25 }); k.burst(A.x, A.y - 100, 'code', 16); }],
      ];
    case 'glide':
      return [
        [0, () => { k.pose(A, 'taunt'); }],
        [26, () => { k.pose(A, 'dash', { smear: 6 }); A.vx = F.move.dashSpeed; k.sfx('whoosh'); }],
        ...Array.from({ length: 6 }, (_, i) => [28 + i * 3, () => k.burst(A.x - 30, A.y - 60, 'petal', 3, { speed: 3, g: 0.05 })]),
        [32, () => {}],
      ];
    case 'stomp':
      return [
        [0, () => { k.pose(A, 'taunt'); }],
        ...Array.from({ length: 4 }, (_, i) => [24 + i * 9, () => {
          k.pose(A, 'dash', { pop: 1.08 });
          A.x += 30;
          k.fx('dust', A.x, k.GROUND, { big: i === 3 });
          k.shake(5);
          k.sfx('stomp');
        }]),
        [32, () => {}],
      ];
    default: // sprint
      return [
        [0, () => { k.pose(A, 'taunt'); }],
        [26, () => { k.pose(A, 'dash', { smear: 8 }); A.vx = F.move.dashSpeed; k.speedlines(20); k.sfx('whoosh'); k.fx('dust', A.x, k.GROUND, {}); }],
        [32, () => {}],
      ];
  }
}

/** Ground chain -> launcher -> air combo -> smash, with fighter-specific poses and fx. */
function combo(k) {
  const { A, D, F, T } = k;
  const id = F.id;
  const steps = [];
  const P = (pose, extra = {}) => k.pose(A, pose, { smear: 3, ...extra });
  if (id === 'nadia') {
    steps.push(
      [0, () => { A.vx = 0; P('crLP'); k.hit(1); }],
      [10, () => { P('sweep'); k.hit(1, { low: true }); k.burst(A.x + 40, k.GROUND - 20, 'petal', 8); }],
      [22, () => { P('grab', { pop: 1.15 }); k.projectile('heart'); }],
      [40, () => { P('launcher', { pop: 1.2 }); k.hit(1, { big: true, launch: [2, -20] }); k.burst(D.x, D.y - 80, 'petal', 22, { up: true }); k.focus(D.x - 60, 220, 1.15); }],
      [52, () => { k.pose(A, 'backdash'); A.vy = F.move.jump; A.vx = 4; A.air = true; }],
      [68, () => { P('airP'); k.hit(1, { launch: [1.5, -7] }); }],
      [78, () => { P('airK'); k.hit(1, { launch: [1.5, -7] }); k.burst(D.x, D.y - 80, 'heart', 6); }],
      [90, () => { P('smash', { pop: 1.25 }); k.hit(1, { big: true, launch: [0, 26] }); D.slam = true; k.burst(D.x, D.y - 80, 'heart', 10); }],
    );
  } else if (id === 'owi') {
    steps.push(
      [0, () => { P('crLP'); k.hit(1, { big: true }); k.shake(8); }],
      [14, () => { P('sweep', { pop: 1.15 }); A.vx = 6; k.hit(1); k.fx('dust', A.x, k.GROUND, { big: true }); }],
      [30, () => { A.vx = 0; P('launcher', { pop: 1.25 }); k.hit(1, { big: true, launch: [2, -21] }); k.fx('bigslash', D.x, D.y - 100, { ang: -1.1, color: '#94a3b8' }); k.focus(D.x - 60, 220, 1.15); }],
      [44, () => { k.pose(A, 'jump'); A.vy = F.move.jump; A.vx = 3; A.air = true; }],
      [62, () => { P('airP'); k.hit(1, { launch: [1, -6] }); }],
      [72, () => { P('airK'); k.hit(1, { launch: [1, -6] }); }],
      [84, () => { P('smash', { pop: 1.3 }); k.hit(1, { big: true, launch: [0, 28] }); D.slam = true; k.burst(D.x, D.y - 60, 'cone', 8); }],
    );
  } else if (id === 'ganjar') {
    steps.push(
      [0, () => { A.vx = 0; P('crLP'); k.hit(1); }],
      [7, () => { P('lp'); k.hit(1); }],
      [14, () => { P('sweep', { smear: 6 }); A.vx = 10; k.hit(1, { low: true }); k.fx('dust', A.x, k.GROUND, {}); }],
      [24, () => { A.vx = 0; P('launcher', { pop: 1.2 }); k.hit(1, { big: true, launch: [2, -21] }); k.focus(D.x - 60, 220, 1.15); }],
      [32, () => { k.pose(A, 'jump'); A.vy = F.move.jump; A.vx = 5; A.air = true; }],
      [46, () => { P('airP'); k.hit(1, { launch: [1.5, -6] }); }],
      ...Array.from({ length: 6 }, (_, i) => [54 + i * 3, () => { P('airK', { pop: 1.06 }); k.hit(1, { launch: [0.6, -3.5], stop: 1 }); }]),
      [74, () => { P('smash', { pop: 1.25 }); k.hit(1, { big: true, launch: [0, 26] }); D.slam = true; }],
    );
  } else {
    steps.push(
      [0, () => { A.vx = 0; P('lp'); k.hit(1); }],
      [10, () => { P('hp'); A.x += 10; k.hit(1); k.burst(D.x, D.y - 100, 'code', 6); }],
      [22, () => { P('sweep'); k.hit(1, { low: true }); }],
      [36, () => { P('launcher', { pop: 1.2 }); k.hit(1, { big: true, launch: [2, -21] }); k.fx('pillar', D.x, k.GROUND, { color: T.primary }); k.fx('slash', A.x + 60, k.GROUND - 150, { color: T.secondary, size: 1.4 }); k.focus(D.x - 60, 220, 1.15); }],
      [48, () => { k.pose(A, 'jump'); A.vy = F.move.jump; A.vx = 4; A.air = true; }],
      [66, () => { P('airP'); k.hit(1, { launch: [1.5, -7] }); }],
      [76, () => { P('airK'); k.hit(1, { launch: [1.5, -7] }); k.fx('slash', D.x, D.y - 100, { color: '#a78bfa' }); }],
      [86, () => { P('airP'); k.hit(1, { launch: [1.5, -6] }); }],
      [98, () => { P('smash', { pop: 1.25 }); k.hit(1, { big: true, launch: [0, 26] }); D.slam = true; }],
    );
  }
  return steps;
}

/** ULTI 1-style rush with each fighter's own flavour. */
function rush(k) {
  const { A, D, F, T } = k;
  const out = [[0, () => { k.pose(A, 'rush', { pop: 1.15 }); A.vx = F.id === 'owi' ? 7 : 3; k.focus(D.x - 80, 300, 1.1); k.callout(F.rushName); k.sfx('rush'); }]];
  const n = F.id === 'ganjar' ? 18 : 13;
  const gap = F.id === 'ganjar' ? 2 : 3;
  for (let i = 0; i < n; i++) {
    out.push([2 + i * gap, () => {
      k.pose(A, i % 2 ? 'rush' : F.id === 'owi' ? 'rush' : 'hp', { pop: 1.05, smear: 2 });
      k.hit(1, { stop: 1, color: i % 2 ? T.secondary : T.primary, at: [D.x - 30 + Math.random() * 30, k.GROUND - 90 - Math.random() * 60] });
      if (i % 3 === 0) k.burst(D.x, D.y - 90, T.particle, 3);
      if (F.id === 'owi' && i % 4 === 0) k.shake(8);
    }]);
  }
  return out;
}

/** Phase 3 of the ultimate: the part that is most unique per fighter. */
function ultimateAttack(k) {
  const { A, D, F, T } = k;
  const out = [];
  if (F.ultStyle === 'petals') {
    for (let i = 0; i < 8; i++) {
      out.push([i * 6, () => {
        k.fx('bigslash', D.x, D.y - 100, { ang: [-0.4, 0.8, 0.1, -1][i % 4], color: i % 2 ? '#ffffff' : '#fb7185' });
        k.sfx('slash');
        k.burst(D.x, D.y - 100, i % 2 ? 'heart' : 'petal', 10, { colors: ['#fb7185', '#fda4af', '#ffffff'] });
        k.hit(2, { stop: 2, color: '#ffe4e6' });
        A.hidden = i % 2 === 0;
      }]);
    }
  } else if (F.ultStyle === 'kripto') {
    for (let i = 0; i < 8; i++) {
      out.push([i * 6, () => {
        k.burst(D.x + ((i % 3) - 1) * 120, 0, 'coin', 10, { speed: 3, g: 0.55, size: 1.6, colors: ['#facc15'] });
        k.burst(D.x, k.GROUND - 40, 'candle', 4, { up: true, speed: 9, colors: ['#22c55e', '#4ade80'] });
        k.pose(A, i % 2 ? 'powerup' : 'taunt', { pop: 1.08 });
        k.sfx('coin');
      }]);
      out.push([i * 6 + 5, () => k.hit(2, { stop: 2, color: '#facc15' })]);
    }
  } else if (F.ultStyle === 'inferno') {
    for (let i = 0; i < 8; i++) {
      out.push([i * 6, () => {
        k.fx('frond', D.x + ((i % 3) - 1) * 45, k.GROUND - 60, {});
        k.pose(A, i % 2 ? 'powerup' : 'taunt', { pop: 1.08 });
        k.burst(D.x, D.y - 100, 'ember', 8, { colors: ['#f97316', '#facc15', '#ef4444'] });
        k.sfx(i % 2 ? 'explosion' : 'whoosh');
      }]);
      out.push([i * 6 + 5, () => k.hit(2, { stop: 2, color: '#fde68a' })]);
    }
  } else if (F.ultStyle === 'legion') {
    for (let i = 0; i < 8; i++) {
      out.push([i * 6, () => {
        k.fx('spear', D.x + ((i % 3) - 1) * 40, k.GROUND - 70, {});
        k.pose(A, i % 2 ? 'powerup' : 'charge', { pop: 1.08 });
        if (i % 2 === 0) k.burst(D.x, D.y - 120, 'chat', 5, { colors: ['#ffffff', '#fde68a'] });
        k.sfx(i % 2 ? 'slash' : 'whoosh');
      }]);
      out.push([i * 6 + 5, () => k.hit(2, { stop: 2, color: '#facc15' })]);
    }
  } else if (F.ultStyle === 'girders') {
    for (let i = 0; i < 6; i++) {
      out.push([i * 8, () => {
        k.fx('girder', D.x + (i % 2 ? -50 : 50), k.GROUND - 60, {});
        k.sfx('stomp');
        k.pose(A, i % 2 ? 'launcher' : 'powerup', { pop: 1.1 });
      }]);
      out.push([i * 8 + 7, () => { k.hit(3, { stop: 3, big: i === 5, color: '#fde68a' }); k.burst(D.x, k.GROUND - 30, 'cone', 4, { up: true }); }]);
    }
  } else if (F.ultStyle === 'laps') {
    for (let i = 0; i < 8; i++) {
      out.push([i * 6, () => {
        A.x = i % 2 ? 80 : 880;
        A.facing = i % 2 ? 1 : -1;
        k.pose(A, 'dash', { smear: 8 });
        A.vx = A.facing * 40;
        k.speedlines(6);
        k.fx('bigslash', D.x, D.y - 90, { ang: 0.05 * (i % 2 ? 1 : -1), color: i % 2 ? '#f97316' : '#86efac' });
        k.sfx('whoosh');
        k.hit(2, { stop: 2, color: '#ffffff' });
      }]);
    }
  } else {
    for (let i = 0; i < 8; i++) {
      out.push([i * 6, () => {
        A.hidden = i % 2 === 0;
        A.x = D.x + (i % 2 ? -110 : 110);
        A.facing = i % 2 ? 1 : -1;
        k.pose(A, i % 2 ? 'hp' : 'hk', { pop: 1.2, smear: 3 });
        k.fx('bigslash', D.x, D.y - 100, { ang: [-0.6, 0.5, -0.2, 0.9][i % 4], color: T.slashColors[i % 2] });
        k.sfx('slash');
        k.burst(D.x, D.y - 100, 'code', 6, { colors: T.slashColors });
        k.hit(2, { stop: 2, color: '#ffffff' });
      }]);
    }
  }
  return out;
}

export function buildScript(k) {
  const { A, D, F, T } = k;
  const s = [];
  s.push([0, () => { k.comic('READYYY!', 55); k.sfx('ann_ready'); }]);
  s.push([60, () => { k.comic('FIGHHHT!!', 50); k.sfx('ann_fight'); }]);
  s.push(...at(110, approach(k)));
  s.push(...at(150, combo(k)));
  s.push(...at(300, rush(k)));
  const U = 360;
  s.push(...at(U, [
    [0, () => {
      A.vx = 0;
      A.facing = 1;
      k.pose(A, 'powerup', { pop: 1.25 });
      k.darken(T.dark);
      k.fx('aura', A.x, k.GROUND, { color: T.primary, life: 46 });
      k.fx('shockwave', A.x, k.GROUND, { color: T.primary, shake: 12 });
      k.burst(A.x, A.y - 90, T.particle, 24, { up: true, colors: [T.primary, T.secondary, T.core] });
      k.comic('ULTIMATE!!', 46, 76);
      k.focus(A.x, 300, 1.35);
      k.sfx('ult_' + F.id);
      k.music('boss');
    }],
    [40, () => { k.domain(true); }],
    [48, () => { k.cutin(true); k.speedlines(60); k.focus(480, 270, 1); }],
    [100, () => { k.cutin(false); }],
  ]));
  s.push(...at(U + 102, ultimateAttack(k)));
  s.push(...at(U + 152, [
    [0, () => {
      A.hidden = false;
      A.facing = 1;
      A.vx = 0;
      A.x = D.x - 260;
      A.strip = true;
      A.stripFrame = 0;
      k.focus(A.x + 150, 300, 1.12);
    }],
    [26, () => { k.fx('beam', A.x + 70, k.GROUND - 105, { color: T.primary, shake: 18, flash: true }); k.sfx('beam'); }],
    ...Array.from({ length: 10 }, (_, i) => [30 + i * 3, () => {
      k.hit(2, { stop: 1, color: T.core, at: [D.x, D.y - 100 + (Math.random() - 0.5) * 60] });
      if (i % 2) k.burst(D.x, D.y - 100, T.particle, 4, { colors: [T.primary, T.secondary] });
    }]),
    [64, () => {
      A.strip = false;
      k.pose(A, 'blast');
      k.impact(4);
      k.hit(6, { big: true, launch: [9, -16], stop: 10 });
      k.fx('shockwave', D.x, k.GROUND, { size: 1.6, color: '#ffffff', shake: 24, flash: true });
      k.fx('pillar', D.x, k.GROUND, { color: T.primary });
      k.fx('debris', D.x, k.GROUND, { count: 20 });
      k.burst(D.x, D.y - 100, F.id === 'ganjar' ? 'confetti' : T.particle, 40, { speed: 14, colors: [T.primary, T.secondary, T.core, '#facc15'] });
      k.slowmo(60);
      k.focus(D.x + 60, 280, 1.2);
      k.sfx('explosion');
    }],
    [140, () => { k.domain(false); k.lighten(); k.comic('K.O.!!', 80, 110); k.focus(480, 270, 1); k.sfx('ann_ko'); k.music('battle'); }],
    [200, () => { k.pose(A, 'win', { pop: 1.2 }); k.comic('WINNER!!!', 90, 90); k.sfx('ann_winner'); }],
    [320, () => k.next()],
  ]));
  return s;
}
