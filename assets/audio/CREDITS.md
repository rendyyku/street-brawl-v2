# Audio Credits (CC0 1.0 or original, except `voice/` — see below)

| File | Source |
| --- | --- |
| `bgm/battle_rock.mp3` | ["JRPG Epic Rock Battle Theme #1" by HydroGene](https://opengameart.org/content/jrpg-epic-rock-battle-theme-1) — CC0 |
| `bgm/battle_epic.mp3` | ["Boss Battle Music" (Epic Boss Battle, seamless loop) by Juhani Junkala / SubspaceAudio](https://opengameart.org/content/boss-battle-music) — CC0 |
| `bgm/menu.mp3` | ["Menu Music" by mrpoly](https://opengameart.org/content/menu-music) — CC0 |
| `sfx/whoosh_*.mp3` | ["Swishes Sound Pack"](https://opengameart.org/content/swishes-sound-pack) — CC0 |
| `sfx/slash_*.mp3` | ["20 Sword Sound Effects" by StarNinjas](https://opengameart.org/content/20-sword-sound-effects-attacks-and-clashes) — CC0 |
| `sfx/explosion.mp3` | ["25 CC0 bang / firework SFX"](https://opengameart.org/content/25-cc0-bang-firework-sfx) — CC0 |
| `sfx/hit_*`, `block`, `ko_impact`, `stomp`, `ui_*` | [Kenney Impact / Interface Sounds](https://kenney.nl/assets/impact-sounds) — CC0 |
| `sfx/fireball`, `sfx/beam` | [Kenney Sci-fi Sounds](https://kenney.nl/assets/sci-fi-sounds) — CC0 |
| `announcer/ready, fight, winner, perfect, draw, round_*, final_round` | [Kenney Voiceover Pack: Fighter](https://kenney.nl/assets/voiceover-pack-fighter) — CC0 |
| `announcer/ko`, `announcer/double_ko` | Windows TTS processed with ffmpeg — original, CC0 |
| Ultimate stingers | Synthesized at runtime in `src/audio.js` — original |

### Second batch (cut and normalised by `.work/build_sfx.py`, all CC0)

| Files | Source |
| --- | --- |
| `punch_m*`, `punch_h*`, `guard*`, `step*`, `bodyfall*`, `owi_clang`, `ganjar_tap` | [Kenney Impact Sounds](https://kenney.nl/assets/impact-sounds) |
| `ui_click`, `ui_back`, `ui_ok` | [Kenney Interface Sounds](https://kenney.nl/assets/interface-sounds) |
| `ui_hover` | [Kenney UI Audio](https://kenney.nl/assets/ui-audio) |
| `meter_ready`, `rendy_zap*` | [Kenney Digital Audio](https://kenney.nl/assets/digital-audio) |
| `owi_roller` | [Kenney Sci-fi Sounds](https://kenney.nl/assets/sci-fi-sounds) |
| `tim_chips`, `tim_collide` | [Kenney Casino Audio](https://kenney.nl/assets/casino-audio) |
| `jingle_win`, `jingle_lose` | [Kenney Music Jingles](https://kenney.nl/assets/music-jingles) |
| `ann_go`, `ann_hurry`, `ann_timeover`, `ann_powerup`, `ann_youwin`, `ann_youlose` | [Kenney Voiceover Pack](https://kenney.nl/assets/voiceover-pack) (male) |
| `blast*`, `charge`, `lightning`, `vs_slam`, `rendy_shot`, `rendy_ult`, `nadia_petal*`, `nadia_sparkle`, `owo_fire*`, `reza_draw` | ["150 Combat Sound Effects"](https://opengameart.org/content/150-combat-sound-effects) |
| `reza_blade*`, `owo_burst` | ["80 CC0 RPG SFX"](https://opengameart.org/content/80-cc0-rpg-sfx) |
| `owi_metal*`, `owi_slam`, `owi_hammer`, `owi_break` | ["100 CC0 metal and wood SFX"](https://opengameart.org/content/100-cc0-metal-and-wood-sfx) |
| `crowd_roar` | ["Crowd shouting/speaking ambience"](https://opengameart.org/content/crowd-shoutingspeaking-ambience) |
| `applause` | ["Applause in a large hall or church"](https://opengameart.org/content/applause-in-a-large-hall-or-church) |
| `ult_ready` | ["Power-up sound effects"](https://opengameart.org/content/power-up-sound-effects) |
| `rendy_type*` | ["Keyboard soundpack 1"](https://opengameart.org/content/keyboard-soundpack-1-typing-and-single-keystrokes) |
| `nadia_bell*` | ["Bell dings/chimes"](https://opengameart.org/content/bell-dingschimes) |
| `nadia_magic`, `nadia_bloom` | ["Magic words + healing sound effect"](https://opengameart.org/content/magic-words-healing-sound-effect) |
| `ganjar_bell` | ["Rotating bicycle bell"](https://opengameart.org/content/rotating-bicycle-bell) |
| `ganjar_horn` | ["Bicycle horn"](https://opengameart.org/content/bicycle-horn) |
| `ganjar_spokes` | ["Bicycle sounds"](https://opengameart.org/content/bicycle-sounds) |
| `reza_clash` | ["Medieval sound effects: weapon impacts"](https://opengameart.org/content/medieval-sound-effects-weapon-impacts) |
| `reza_horn` | ["Their coming (generic horn sound)"](https://opengameart.org/content/their-coming-generic-horn-sound) |
| `owo_flame` | ["Catching fire"](https://opengameart.org/content/catching-fire) |
| `tim_coin*` | ["12 coin sound effects"](https://opengameart.org/content/12-coin-sound-effects) |
| `tim_engine` | ["Car engine start 01"](https://opengameart.org/content/car-engine-start-01) |
| `voice/nadia_*` (select, intro, ult, combo, win, ko) | ["Voice clip packs for visual novels and RPGs" (Bright Female)](https://opengameart.org/content/voice-clip-packs-for-visual-novels-and-rpgs), cut by `.work/build_voice_nadia.py` |
| `voice/nadia_*` (sp, rush, hurt) | ["Female RPG voice starter pack"](https://opengameart.org/content/female-rpg-voice-starter-pack) |

## Voice lines (`voice/`) — NOT CC0

Short meme clips (trimmed, mono, normalized; cut list in `.work/build_voice.py`). They are recordings of public
figures / streamers with no stated license, used as parody. Remove on request.

Kinds: `select` picked / VS screen, `intro` round-1 taunt, `sp` special, `rush` ULTI 1, `ult` ULTI 2 cut-in,
`combo` 8-hit combo, `hurt` took a big hit, `car` Timothy's supercar dash, `win` match won, `ko` round lost.
Second batch cut list: `.work/build_voice2.py` (timestamps found with Whisper).

| File | Line | Source |
| --- | --- | --- |
| `owi_intro` | "saya pun akan bekerja keras" | [Jokowi Mati matian](https://www.myinstants.com/en/instant/jokowi-mati-matian-45454/) |
| `owi_sp` | "sudah tapi belum" | [Jokowi Sudah tapi belum](https://www.myinstants.com/en/instant/jokowi-sudah-tapi-belum-25483/) |
| `owi_rush` | "kerja kerja kerja" | [kerja kerja kerja](https://www.myinstants.com/en/instant/kerja-kerja-kerja-37140/) |
| `owi_ult` | "saya akan lawan" | [jokowi saya akan lawan](https://www.myinstants.com/en/instant/jokowi-saya-akan-lawan-23091/) |
| `owi_win` | "saya masih sanggup" | [Jokowi - Saya Masih Sanggup](https://www.myinstants.com/en/instant/jokowi-saya-masih-sanggup-82789/) |
| `owi_ko` | (gasp) | [jokowi kaget](https://www.myinstants.com/en/instant/jokowi-kaget-2947/) |
| `ganjar_intro`, `ganjar_ko` | "waduh waduh waduh" | [Waduh waduh ganjar](https://www.myinstants.com/en/instant/waduh-waduh-ganjar-60333/) |
| `ganjar_ult` | "untung saya di tengah" | same clip |
| `owo_intro` | "hei, orang-orang pinter" | [hei orang orang pinter](https://www.myinstants.com/en/instant/hei-orang-orang-pinter-84636/) |
| `owo_sp` | "kopi itu senjata rahasia saya" | [Prabowo - Kopi Itu Senjata Rahasia Saya](https://www.myinstants.com/en/instant/prabowo-kopi-itu-senjata-rahasia-saya-82084/) |
| `owo_rush` | "oke gas, oke gas" | [oke gas](https://www.myinstants.com/en/instant/oke-gas-97615/) |
| `owo_ult` | "sodara-sodara" | [Prabowo - Sodara sodara](https://www.myinstants.com/en/instant/prabowo-sodara-sodara-61956/) |
| `owo_win` | "emang gue pikirin" | [Prabowo_Emang Gue Pikirin](https://www.myinstants.com/en/instant/prabowo-emang-gue-pikirin-98396/) |
| `owo_ko` | "sorry ye" | [prabowo - sorry ye](https://www.myinstants.com/en/instant/prabowo-sorry-ye-18732/) |
| `reza_sp` | "busyuk!" | [Busyukkkk reza auditore](https://www.myinstants.com/en/instant/busyukkkk-reza-auditore-14799/) |
| `reza_rush` | donation alert | [Sound Donate Reza Auditore](https://www.myinstants.com/en/instant/sound-donate-reza-auditore-87183/) |
| `reza_ult` | "gila, amor!" | [Gila Kamu Reza Auditore](https://www.myinstants.com/en/instant/gila-kamu-reza-auditore-86643/) |
| `reza_win` | "is that real, chat?" | [is that real chat](https://www.myinstants.com/en/instant/is-that-real-chat-88778/) |
| `timothy_*` (8 files) | "simple kan kalau mau jadi orang kaya", "gua kerja keras", "makanya karir lu di situ-situ aja", ... | Four short social-media videos of Timothy Ronald supplied by the repo owner |

### Second batch

| File | Line | Source |
| --- | --- | --- |
| `owi_select` | "hidup Jokowi!" (crowd) | [myinstants](https://www.myinstants.com/media/sounds/hidup-jokowi.mp3) |
| `owi_rush2` | "jalannya mulus" | [myinstants](https://www.myinstants.com/media/sounds/jalan-nya-mulus-jokowi.mp3) |
| `owi_hurt` | "saya manusia biasa, makan nasi" | [myinstants](https://www.myinstants.com/media/sounds/jokowi-saya-manusia-biasa-makan-nasi.mp3) |
| `owi_ko2` | "saya akan kembali ke kota saya, Solo" | [myinstants](https://www.myinstants.com/media/sounds/saya-akan-kembali-ke-kota-saya-solo.mp3) |
| `owi_win2` | "terima kasih, Pak Jokowi" | [myinstants](https://www.myinstants.com/media/sounds/trimakasih-pak-jokowi.mp3) |
| `owi_win3` | "saya masih sanggup" | [myinstants](https://www.myinstants.com/media/sounds/jokowi-saya-masih-sanggup-2.mp3) |
| `owi_combo` | "ini zaman digital" | [myinstants](https://www.myinstants.com/media/sounds/jokowi-ngerap.mp3) |
| `owi_combo2` | "stop the war" | [myinstants](https://www.myinstants.com/media/sounds/jokowi-stop-the-war.mp3) |
| `owo_combo` | "jadi kalau 10 tambah 6 itu kan 17" | [myinstants](https://www.myinstants.com/media/sounds/prabowo-10-6.mp3) |
| `owo_select` | "lagu favorit saya itu, itu bunyinya" | [myinstants](https://www.myinstants.com/media/sounds/lagu-favorite-prabowo.mp3) |
| `owo_ult2` | "jadi tepung itu bisa meredam api" | [myinstants](https://www.myinstants.com/media/sounds/prabowo-padamkan-api-pakai-tepung.mp3) |
| `ganjar_win` | "wong saya suka kok" | [myinstants](https://www.myinstants.com/media/sounds/wong-saya-suka-kok.mp3) |
| `ganjar_rush`, `ganjar_select` | "kita beresin saat itu" | [YouTube uW_-kBOvKQQ](https://www.youtube.com/watch?v=uW_-kBOvKQQ) 1:36 |
| `reza_intro`, `reza_select` | "oh, mau perang!" | [YouTube eJidVeLsZPY](https://www.youtube.com/watch?v=eJidVeLsZPY) 0:17 |
| `reza_combo` | "jangan turun, jangan turun, tahan dulu!" | same video 0:35 |
| `reza_hurt`, `reza_ko` | "ini ga good" | [YouTube 5Gx-xseyo10](https://www.youtube.com/watch?v=5Gx-xseyo10) 0:09 (contains a swear word, kept at the owner's request) |
| `reza_win2` | "katanya sekolah, kok nggak berbusana" | [myinstants](https://www.myinstants.com/media/sounds/reza-auditore.mp3) |
| `timothy_car` | "McLaren lu warna apa, bos?" | [YouTube nRCNIwjgqrI](https://www.youtube.com/watch?v=nRCNIwjgqrI) 0:00 |
| `timothy_select` | "Bitcoin itu adalah revolusi teknologi" | [YouTube rB8yob6xzJM](https://www.youtube.com/watch?v=rB8yob6xzJM) 0:11 |
| `rendy_select` | "nah, ini baru mantap" | [myinstants](https://www.myinstants.com/media/sounds/nah-ini-baru-mantap.mp3) |
| `rendy_combo` | "kamu nanya?" | [myinstants](https://www.myinstants.com/media/sounds/kamu-nanya.mp3) |
| `rendy_win` | "hari yang mantap!" | [myinstants](https://www.myinstants.com/media/sounds/hari-yang-mantap.mp3) |

Skipped on purpose: clips about legal cases or accusations, insults aimed at other people or groups
(e.g. lists of diseases as insults), sexual content, and political attack lines.
