import assert from 'node:assert/strict';
import test from 'node:test';
import { createGameServer, inputDelay } from '../server/server.mjs';

async function boot() {
  const srv = createGameServer({ log: () => {} });
  const { port } = await srv.listen(0, '127.0.0.1');
  return { srv, base: `http://127.0.0.1:${port}`, ws: `ws://127.0.0.1:${port}/sb/ws` };
}

/** WebSocket client that queues messages so tests can await the next one of a type. */
function client(url) {
  const ws = new WebSocket(url);
  const inbox = [];
  const waiters = [];
  ws.addEventListener('message', (e) => {
    const msg = JSON.parse(e.data);
    const i = waiters.findIndex((w) => w.t === msg.t);
    if (i >= 0) waiters.splice(i, 1)[0].resolve(msg);
    else inbox.push(msg);
  });
  return {
    ws,
    open: new Promise((r) => ws.addEventListener('open', r, { once: true })),
    send: (m) => ws.send(JSON.stringify(m)),
    next(t) {
      const i = inbox.findIndex((m) => m.t === t);
      if (i >= 0) return Promise.resolve(inbox.splice(i, 1)[0]);
      return new Promise((resolve, reject) => {
        waiters.push({ t, resolve });
        setTimeout(() => reject(new Error(`timeout waiting for ${t}`)), 2000);
      });
    },
  };
}

test('serves the game but never the server, tests or dotfiles', async () => {
  const { srv, base } = await boot();
  try {
    const home = await fetch(`${base}/`);
    assert.equal(home.status, 200);
    assert.match(await home.text(), /STREET BRAWL/);
    assert.equal((await fetch(`${base}/src/engine/engine.js?v=1`)).headers.get('cache-control'), 'public, max-age=31536000, immutable');
    for (const p of ['/server/server.mjs', '/tests/server.test.mjs', '/.git/config', '/AGENTS.md', '/package.json', '/src/../server/server.mjs', '/%2e%2e/package.json']) {
      assert.equal((await fetch(`${base}${p}`)).status, 404, p);
    }
    assert.equal((await (await fetch(`${base}/healthz`)).json()).ok, true);
    assert.equal((await (await fetch(`${base}/sb/healthz`)).json()).game, 'street-brawl');
  } finally {
    await srv.close();
  }
});

test('room code flow: create, join, pick, ready, start, relay inputs, leave', async () => {
  const { srv, ws } = await boot();
  const a = client(ws);
  const b = client(ws);
  try {
    await Promise.all([a.open, b.open]);
    a.send({ t: 'create' });
    const room = await a.next('room');
    assert.match(room.code, /^[A-Z2-9]{4}$/);
    assert.equal(room.slot, 0);
    b.send({ t: 'join', code: room.code.toLowerCase() });
    assert.equal((await b.next('room')).slot, 1);
    await Promise.all([a.next('peer'), b.next('peer')]);

    a.send({ t: 'pick', id: 'owi' });
    b.send({ t: 'pick', id: 'timothy' });
    a.send({ t: 'stage', id: 'pasar-malam' });
    assert.deepEqual(await b.next('stage'), { t: 'stage', id: 'pasar-malam' });
    await b.next('pick');
    await a.next('pick');
    await a.next('pick');
    a.send({ t: 'ready' });
    b.send({ t: 'ready' });
    const start = await a.next('start');
    assert.deepEqual(start.picks, ['owi', 'timothy']);
    assert.equal(start.stage, 'pasar-malam');
    assert.deepEqual(await b.next('start'), start);

    a.send({ t: 'in', f: 3, b: 17, c: 1, a: 0 });
    assert.deepEqual(await b.next('in'), { t: 'in', f: 3, b: 17, c: 1, a: 0 });
    b.send({ t: 'sum', f: 120, h: 'abc' });
    assert.deepEqual(await a.next('sum'), { t: 'sum', f: 120, h: 'abc' });

    const c = client(ws);
    await c.open;
    c.send({ t: 'join', code: room.code });
    assert.equal((await c.next('error')).msg, 'Room sudah penuh');
    c.ws.close();

    b.ws.close();
    await a.next('left');
    assert.equal(srv.rooms.size, 0);
  } finally {
    a.ws.close();
    await srv.close();
  }
});

test("input delay grows with both players' latency but stays playable", () => {
  assert.equal(inputDelay(20, 30), 2);
  assert.equal(inputDelay(120, 140), 2);
  assert.equal(inputDelay(160, 160), 4);
  assert.equal(inputDelay(900, 900), 5);
});

test('quick match pairs the next two players into a room', async () => {
  const { srv, ws } = await boot();
  const a = client(ws);
  const b = client(ws);
  try {
    await Promise.all([a.open, b.open]);
    a.send({ t: 'quick' });
    await a.next('queue');
    b.send({ t: 'quick' });
    const [ra, rb] = await Promise.all([a.next('room'), b.next('room')]);
    assert.equal(ra.code, rb.code);
    assert.deepEqual([ra.slot, rb.slot], [0, 1]);
    await Promise.all([a.next('peer'), b.next('peer')]);
    b.send({ t: 'join', code: 'ZZZZ' });
    assert.equal((await b.next('error')).msg, 'Room tidak ditemukan');
  } finally {
    a.ws.close();
    b.ws.close();
    await srv.close();
  }
});

test('lobby lists named players and an accepted invite seats both in a room', async () => {
  const { srv, ws } = await boot();
  const [a, b, c] = [client(ws), client(ws), client(ws)];
  try {
    await Promise.all([a.open, b.open, c.open]);
    a.send({ t: 'hello', name: 'Rendy <b>' });
    const helloA = await a.next('hello');
    assert.equal(helloA.name, 'Rendy b');
    b.send({ t: 'hello', name: 'Nadia' });
    const helloB = await b.next('hello');
    // c never says hello: it is not listed
    let lobby;
    do lobby = await a.next('lobby');
    while (lobby.players.length < 1);
    assert.deepEqual(lobby.players, [{ id: helloB.id, name: 'Nadia', status: 'online' }]);

    // Declined invite
    a.send({ t: 'invite', to: helloB.id });
    assert.equal((await a.next('invite_sent')).name, 'Nadia');
    const inv = await b.next('invite');
    assert.deepEqual(inv, { t: 'invite', from: helloA.id, name: 'Rendy b' });
    b.send({ t: 'invite_reply', from: helloA.id, accept: false });
    assert.equal((await a.next('invite_declined')).name, 'Nadia');

    // Accepted invite -> room with the inviter as P1
    a.send({ t: 'invite', to: helloB.id });
    await b.next('invite');
    b.send({ t: 'invite_reply', from: helloA.id, accept: true });
    const [ra, rb] = await Promise.all([a.next('room'), b.next('room')]);
    assert.equal(ra.code, rb.code);
    assert.deepEqual([ra.slot, rb.slot], [0, 1]);
    assert.equal((await a.next('peer')).name, 'Nadia');

    // A third player now sees both as fighting
    c.send({ t: 'hello', name: 'Owi' });
    let seen;
    do seen = await c.next('lobby');
    while (seen.players.length < 2);
    assert.deepEqual(seen.players.map((p) => p.status), ['main', 'main']);
    // Fighting players can't be invited
    c.send({ t: 'invite', to: helloA.id });
    assert.match((await c.next('invite_failed')).msg, /bertanding/);
  } finally {
    for (const x of [a, b, c]) x.ws.close();
    await srv.close();
  }
});
