# Street Brawl v2

MUGEN-style 2D chibi fighting game for the browser — 7 parody fighters, auto-combos, juggles,
2-level meter (ULTI 1 rush / ULTI 2 cinematic ultimate with its own "domain"), CC0 audio.

- Play: `npm install && npm start` → http://127.0.0.1:8080 (game + online server). Offline modes also
  work from any static server (`python -m http.server 8090 --bind 127.0.0.1`)
- **Online mabar**: room code, invite link (`?room=ABCD`) or quick match, with rollback netcode.
  Deploying to a Linux VM: [deploy/DEPLOY.md](deploy/DEPLOY.md) (one-command setup script)
- Scripted demo of every ultimate: `showcase.html`
- Controls: WASD move • J light (mash = auto-combo) • K heavy (S+K launcher) • L kick • I special
  (D+I second special) • U ULTI 1 • O ULTI 2 • double-tap forward = dash. Touch controls on phones.

**AI agents / contributors:** read [AGENTS.md](AGENTS.md) — architecture, the Codex image-generation
workflow for adding fighters, SFX/BGM rules and the verification tools.

Audio credits: [assets/audio/CREDITS.md](assets/audio/CREDITS.md).
