# AGENTS.md — Street Brawl v2 guide for AI agents

Read this before changing anything. It covers the architecture, how to add a fighter with
Codex image generation, how to design SFX/BGM, and how to verify your work.

## 1. What this is

A MUGEN-style 2D chibi fighting game for the browser (mobile-first). Plain ES modules, no build
step; the browser code has no dependencies (only the online server uses `ws`). Look = "hybrid": hand-drawn pose sheets + one frame-by-frame ultimate strip +
squash/stretch, smears, afterimages and full-screen VFX. Live: index.html (game), showcase.html (scripted demo).

```bash
npm test                                     # engine tests (node --test), must stay green
npm start                                    # game + online server on http://127.0.0.1:8080 (npm install once)
SB_LAG=80,40 npm start                       # same, with 80-120 ms fake lag on relayed inputs (rollback testing)
python -m http.server 8090 --bind 127.0.0.1  # static only (no ONLINE); open http://127.0.0.1:8090/
node tools/sim.mjs [fighterId]               # AI-vs-AI smoke test of every matchup
node tools/winrate.mjs [reps]                # balance: win % per fighter (target ~40-60%)
node tools/isolate.mjs <id> <mode>           # find which stat/move makes a fighter weak/strong
node tools/stamp.mjs                         # after ANY change in src/: refresh the ?v= cache-busting stamp
```

Always bind the dev server to 127.0.0.1 (binding all interfaces may be blocked by permissions).

Live site: https://fight.renderixstudio.com (behind Cloudflare, which caches `.js` for 4 h). `index.html` and
`showcase.html` therefore carry an import map that versions every module in `src/`; `npm test` fails if it is
stale, so run `node tools/stamp.mjs` before committing changes to `src/`.

## 2. Layout

| Path | Role |
| --- | --- |
| `src/engine/data.js` | Frame data: `BASE_MOVES` (shared normals), `FIGHTER_MOVES[id]` (sp, spF, u1, u2), `FIGHTER_STATS[id]` |
| `src/engine/engine.js` | Deterministic 60 fps simulation. **No DOM, no Math.random.** Emits events (`hit`, `move`, `ult`, `fx`, ...). Ultimate choreography per style lives in `ultimateScript()` |
| `src/characters.js` | `FIGHTERS[id]` (name, title, theme colours, particle kind, ult names/style) and `FIGHTER_ORDER` (roster order). Its `move` field is only used by the showcase |
| `src/game/render.js` | Game renderer: pose map `POSE`, projectile drawings, event -> VFX/audio (`handle`, `handleFx`, `handleUlt`), HUD |
| `src/game/main.js`, `input.js`, `ai.js` | Screens, keyboard/touch input, arcade AI |
| `src/game/ui.js` | Boot loader (preload + "tap to start"), title lineup fallback, select-screen panels, VS loading screen, settings, online lobby list + invite popup, result stats |
| `src/game/stage3d.js` | three.js menu backdrop (boot + title + lobby): roster arc on a glossy floor, spotlights, embers; fighters power on as their art loads. Returns null without WebGL (CSS fallback; `?flat` forces it) |
| `src/vendor/three.js` | Tree-shaken three.js r0.186.1 (MIT). Rebuild with `bash tools/vendor/build-three.sh` after adding an export to `tools/vendor/three-entry.js` |
| `assets/fonts/` | Russo One (display) + Chakra Petch (body), OFL, self-hosted woff2 |
| `src/fx.js` | Particle/VFX layer (`spawn` types) and `drawThemed` particle shapes |
| `src/audio.js` | `SAMPLES` (CC0 files), `MUSIC`, synth `stinger(id)` per fighter, `revSynth` |
| `src/demo.js`, `src/scripts.js` | Scripted showcase (showcase.html) |
| `src/net/rollback.js` | Rollback netcode (`RollbackSession`): input delay, prediction, snapshots via `engine.save()/load()`, desync checksums |
| `src/net/client.js` | WebSocket client for the online lobby (`/ws`) |
| `server/server.mjs` | Node server: static files (whitelist: `src/`, `assets/`, the pages) + lobby, invites, rooms, quick match, input relay. Endpoints under `/sb/` (`/sb/ws`, `/sb/healthz`) |
| `deploy/` | VM deployment: `setup.sh` (Node + systemd; nginx `location /sb/` via `nginx_include.py` when nginx runs, else Caddy), `update.sh`, `DEPLOY.md` (owner guide, Indonesian) |
| `assets/fighters/<id>/` | `sheetA.webp`, `sheetB.webp`, `ultimate.webp`, `cutin.webp`, `domain.webp`, `portrait.webp`, `splash.webp` (VS/select/title key art), `intro.webp` (6-frame round-1 entrance) (+ optional props, e.g. `car.webp`) |
| `assets/ui/` | `menu_bg.webp`, `vs_bg.webp`, `emblem.webp` (Codex, see `.work/gen_loading_art.py`) |
| `assets/stages/` | `<stage>_far.webp` + `<stage>_mid.webp` |
| `assets/audio/` | `sfx/`, `bgm/`, `announcer/` + `CREDITS.md` |
| `tools/` | `process_sprite.py`, `make_refs.py`, `sim.mjs`, `winrate.mjs`, `isolate.mjs`, `ult-preview.html`, `e2e-online.mjs` |
| `.work/` | **Gitignored scratch**: reference photos, raw generations, prompts. Never commit it |

### Pose sheets (both 4x4, faces RIGHT, magenta background before processing)
- **Sheet A** (same for everyone): idle1 idle2 walk1 walk2 / crouch jump block hurt / lp hp lk hk / charge blast ko win
- **Sheet B** (character-specific moves, same slots): dash backdash crLP sweep / launcher airP airK smash / grab throw airHurt tumble / getup powerup taunt rush

Move pose timelines in `data.js` reference these names (see `POSE` in `src/game/render.js`).

## 3. Codex access (image generation)

Art is generated with the **Codex CLI**, which has an image tool. Rules that matter:

```bash
cd .work
codex exec --skip-git-repo-check --sandbox workspace-write -i ref1.png -i ref2.png - < prompt.txt
```

- Put the prompt in a file and pass it on **stdin with `-`**. `-i` accepts several values and will
  swallow a positional prompt.
- Run from `.work/` so outputs land there. Use `--sandbox workspace-write`, never `--full-auto`.
- Independent generations (sheet B, cut-in, strip, domain) can run in parallel with `&` + `wait`.
- Always look at each output image before using it; regenerate with a sharper prompt if wrong.
- Create the style references first: `python tools/make_refs.py [existingFighterId]`.

## 4. SOP: add a fighter

Inputs from the owner: **photo + name + Ulti 1 theme + Ulti 2 theme** (+ optional ideas).
If a theme is missing, research the public persona (web search) and propose; ask if still unclear.

Content rules (repo is public): parodies of public figures are OK but keep them friendly; no flags,
national emblems, brand logos or text in art; avoid jokes about unproven allegations or that mock
groups of people. Never identify a person from a face — use the name the owner gives.

1. **Refs**: copy the photo to `.work/<id>_ref.png`; run `python tools/make_refs.py`.
2. **Sheet A** — images: `<id>_ref.png`, `nadia_sheet_ref.png`. Prompt skeleton:
   > Attached image 1 is the appearance reference for NAME: <hair, face, outfit>. Attached image 2 is
   > the STRICT art-style reference sheet. Create ONE 4x4 sprite sheet, 1024x1024, solid flat magenta
   > #FF00FF, no grid/text/shadows, all 16 poses face RIGHT, consistent height and foot line:
   > Row 1 idle1, idle2, walk1, walk2 / Row 2 crouch, jump, block, hurt / Row 3 light punch, heavy punch,
   > low kick, high kick / Row 4 special charge (<prop>), special release (<projectile>), knockdown lying
   > flat (nothing else in the cell), victory. Friendly, not mocking. Save as <id>_sheetA.png.
3. Then `python tools/make_refs.py <id>` and generate in parallel:
   - **Sheet B** (image `<id>_sheet_ref.png`): same rules, the 16 sheet-B slots above, styled to the
     character (e.g. Nadia = petals/hearts, OWI = girder/road roller, Timothy = coins/candles).
   - **Cut-in** (images `<id>_sheet_ref.png`, `nadia_cutin_ref.webp`): 1024x576 anime close-up for
     ULTI 2, face on the LEFT 40%, themed background, no text.
   - **Ultimate strip** (images `<id>_sheet_ref.png`, `nadia_ultimate_ref.png`): 1x6 frames ~1920x320,
     magenta, facing right, same foot line, frames separated: wind-up, charge, signature build-up,
     release, full beam/finisher, victory.
   - **Domain**: 1536x864 full-screen backdrop for ULTI 2, flat floor area in the bottom 15%, no people/text.
   - Optional **prop** (e.g. a vehicle) on magenta.
   - **Splash** (image `<id>_sheet_ref.png`): 1024x1536 full-body VERSUS-screen key art on magenta, facing right,
     effects hugging the body, margin on every side. Used by the title lineup, select panel, VS screen and results.
   - **Intro strip** (images `<id>_sheet_ref.png`, `nadia_ultimate_ref.png`): 1x6 frames like the ultimate strip,
     a pre-fight entrance ending in the fighting stance (plays during the round-1 intro).
   Prompt templates for both: `.work/gen_loading_art.py`.
4. **Process**:
   ```bash
   D=assets/fighters/<id>; mkdir -p $D
   python tools/process_sprite.py sheet  .work/<id>_sheetA.png  $D/sheetA.webp --portrait $D/portrait.webp
   python tools/process_sprite.py sheet  .work/<id>_sheetB.png  $D/sheetB.webp
   python tools/process_sprite.py strip  .work/<id>_ultimate.png $D/ultimate.webp
   python tools/process_sprite.py cutin  .work/<id>_cutin.png   $D/cutin.webp
   python tools/process_sprite.py domain .work/<id>_domain.png  $D/domain.webp
   python tools/process_sprite.py prop   .work/<id>_car.png     $D/car.webp      # optional
   python tools/process_sprite.py prop   .work/<id>_splash.png  $D/splash.webp --size 640
   python tools/process_sprite.py strip  .work/<id>_intro.png   $D/intro.webp
   ```
5. **Code** (copy the latest fighter as a template — e.g. search for `timothy`):
   - `src/characters.js`: add `FIGHTERS.<id>` (theme, particle, rushName, ultName, ultStyle) and append to `FIGHTER_ORDER`.
   - `src/engine/data.js`: `FIGHTER_MOVES.<id>` (`sp`, `spF`, `u1` with `cost: ULTI1_COST`, `u2: { name, style }`) and `FIGHTER_STATS.<id>`.
   - New ultimate style? Add a branch in `ultimateScript()` (engine.js) for the first 52 frames that
     emits `fx` events + `ultHit(...)`; draw it in `handleFx()` (render.js); mirror it in `ultimateAttack()` (scripts.js) for the showcase.
   - New projectile kind: `PROJECTILE_STYLE` + a branch in `drawProjectile()`. New particle: `drawThemed()` in fx.js.
   - Stinger: a branch in `stinger(id)` in `src/audio.js`.
   - Sounds: a `KITS.<id>` entry in `src/audio.js` (`sp`, `proj`, `hit`, `rush`, `ult`, `fx` -> files in
     `assets/audio/sfx/`) and voice lines in `VOICES.<id>` (`select`, `intro`, `sp`, `rush`, `ult`, `combo`,
     `hurt`, `win`, `ko`). See section 5.
   - Add the id to the ULTI 2 loop in `tests/engine.test.mjs`; widen `#roster` columns in `index.html`.
6. **Verify**: `npm test`; `node tools/sim.mjs <id>` (all rows end in `over`); `node tools/winrate.mjs`
   (aim 40-60%; use `tools/isolate.mjs` to find the cause); screenshot
   `/tools/ult-preview.html?id=<id>` and `/showcase.html?fighter=<id>&at=140,205,310,365,405,470,545,590`
   with headless Edge/Chrome and **look at the images**.
7. Commit (feature commit message), push, report to the owner with sources used for the persona research.

Balance lessons: stats matter more than moves. Gravity above ~1.0 or a jump of -19 breaks the
launcher jump-cancel chase; armor + high power makes heavy fighters dominate.

## 5. SFX / BGM

- Only **CC0** or original audio. Sources used: Kenney (kenney.nl, CC0 — download via the page's
  download button flow), OpenGameArt (check the license badge says CC0 on each page). Record every
  file in `assets/audio/CREDITS.md`.
- Convert with ffmpeg to mp3: SFX mono 96k (`-ac 1 -ar 44100 -b:a 96k`), BGM stereo 112-128k.
- Register samples in `SAMPLES` (`src/audio.js`); several files per key = random variation. Play with
  `sfx.play('<key>')` from `handle()` in render.js.
- Per-fighter ultimate stingers are synthesized (`stinger(id)`), using `tone()`/`revSynth()`.
- **Per-fighter kits** (`KITS` in `src/audio.js`): each fighter's specials, projectiles, strong hits, ULTI 1 and
  ultimate effects get their own CC0 layer (keyboard for Rendy, bells for Nadia, steel for OWI, bicycle for Ganjar,
  blades and war horn for Reza, fire for OWO, coins and an engine for Timothy). Build/cut list: `.work/build_sfx.py`
  (sources downloaded to `.work/sfx_dl/` by `.work/oga_fetch.py`, which only accepts pages licensed CC0).
- **Voice lines** (`VOICES`, `assets/audio/voice/`, NOT CC0, parody): sourced from myinstants and short YouTube
  clips; find the exact words with Whisper word timestamps (`.work/transcribe_dir.py`) and cut with
  `.work/build_voice2.py`. Record every clip in `assets/audio/CREDITS.md`. Skip clips about legal cases or
  accusations, insults at other people/groups, and sexual content.
- Volumes (master/music/sfx/voice) are user settings persisted in localStorage (`Sfx.setVolume`).
- Headless browsers cannot decode audio at all — audio must be checked by a human in a real browser.

## 6. Online (rollback netcode)

- Lobby protocol: `hello {name}` -> server `hello`/`lobby {players:[{id,name,status}]}`; `invite {to}` -> target gets
  `invite {from,name}`, answers `invite_reply {from, accept}`; accepted -> both get `room` + `peer` (inviter is P1).
  The live domain shares nginx with another app that owns `/ws` and `/healthz`, hence the `/sb/` prefix.
- The match runs in both browsers; the server only pairs players and relays `{f, b, c, a}` input packets.
  Everything therefore depends on the engine being **deterministic**: no `Math.random`, `Date`, DOM or
  transcendental math (`Math.sin/cos/pow/exp`, which may differ between browser engines) in `src/engine/`.
- Any new engine state must survive `engine.save()` / `engine.load()` (plain data; `stats`/`moves` are re-attached).
  `tests/rollback.test.mjs` replays laggy two-peer matches for every fighter and compares checksums with an
  offline run: if you add a fighter or mechanic and it fails, some state is not captured or not deterministic.
- Renderer/audio may use randomness freely; they only react to events (replayed frames do not repeat events).
- Two-browser check: `node tools/e2e-online.mjs` (Playwright; `SB_LAG=70,40` for lag), or two tabs on `npm start`.
  It must print `desyncAt: 0` and equal `frame`/`hp` for both sides.

## 7. Conventions

- Keep the engine deterministic and DOM-free; visuals only react to events.
- Match the existing style (2-space JS, single quotes, small purposeful comments).
- Large edits: write a Python patch script to `.work/` and assert each replacement matches once
  (long bash heredocs with nested quotes have been unreliable on this machine).
