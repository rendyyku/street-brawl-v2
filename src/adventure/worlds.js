/**
 * Adventure mode worlds: each fighter rules a world built from their ultimate domain.
 * Dialogue uses {hero} (player's fighter name) and {boss}; keep jokes friendly (repo is public).
 */
export const WORLDS = [
  {
    boss: 'rendy',
    name: 'VOID TERMINAL',
    tagline: 'Dunia kode tanpa ujung',
    minions: { a: 'Glitch Bug', b: 'Error Bot' },
    power: 1.0,
    intro: [
      ['narrator', 'Layar gelap. Hujan kode turun tanpa henti. Kamu masuk ke VOID TERMINAL.'],
      ['boss', '> whoami... oh, {hero}. Kamu masuk tanpa izin. Itu namanya bug.'],
      ['hero', 'Aku cuma mau lewat!'],
      ['boss', 'Request ditolak. Bug-bug, tolong di-debug ya.'],
    ],
    preBoss: [
      ['boss', 'Semua bug-ku kamu hapus? Lumayan. Tapi aku belum pernah kalah... tanpa --force.'],
      ['hero', 'Ayo, push ke main kalau berani!'],
    ],
    win: [
      ['boss', 'Build failed... GG. Kode kemenanganmu clean.'],
      ['narrator', 'Rendy membuka gerbang ke dunia berikutnya.'],
    ],
  },
  {
    boss: 'nadia',
    name: 'TAMAN MAWAR',
    tagline: 'Taman cinta yang berduri',
    minions: { a: 'Mawar Berduri', b: 'Ngengat Cinta' },
    power: 1.05,
    intro: [
      ['narrator', 'Kelopak mawar beterbangan. Wangi... tapi kok durinya banyak?'],
      ['boss', 'Halo {hero}! Mau ke mana? Wisuda dulu dong, baru boleh lewat!'],
      ['hero', 'Aku udah lulus dari kehidupan!'],
      ['boss', 'Belum sidang skripsi berarti belum lulus. Mawar-mawarku, uji dia!'],
    ],
    preBoss: [
      ['boss', 'Kamu tega banget sama bunga-bungaku...'],
      ['hero', 'Bunganya duluan yang nyerang!'],
      ['boss', 'Oke. Sekarang dosen pembimbing yang turun tangan.'],
    ],
    win: [
      ['boss', 'Revisi diterima! Selamat, kamu lulus cum laude.'],
      ['narrator', 'Nadia melempar toga ke udara. Jalan ke dunia berikutnya terbuka.'],
    ],
  },
  {
    boss: 'owi',
    name: 'PROYEK MEGA',
    tagline: 'Pembangunan yang tak pernah selesai',
    minions: { a: 'Kerucut Hidup', b: 'Robot Mandor' },
    power: 1.1,
    intro: [
      ['narrator', 'Crane di mana-mana. Jalan tol setengah jadi melayang di langit.'],
      ['boss', 'Oh, {hero}. Kamu lewat jalur yang belum diresmikan.'],
      ['hero', 'Kapan diresmikannya, Pak?'],
      ['boss', 'Sudah... tapi belum. Pekerja, amankan lokasi!'],
    ],
    preBoss: [
      ['boss', 'Lumayan juga kamu. Kerja, kerja, kerja.'],
      ['hero', 'Sekarang giliran Bapak yang kerja!'],
    ],
    win: [
      ['boss', 'Proyeknya... saya resmikan. Silakan lewat.'],
      ['narrator', 'Pita merah dipotong. Jembatan ke dunia berikutnya selesai dibangun.'],
    ],
  },
  {
    boss: 'ganjar',
    name: 'STADION MARATON',
    tagline: 'Lari pagi yang tidak pernah berakhir',
    minions: { a: 'Pelari Bayangan', b: 'Sepeda Liar' },
    power: 1.15,
    intro: [
      ['narrator', 'Matahari pagi menyilaukan. Lintasan lari membentang sampai cakrawala.'],
      ['boss', 'Pagi {hero}! Udah olahraga belum hari ini?'],
      ['hero', 'Ini bukan jam olahraga!'],
      ['boss', 'Selalu jam olahraga. Pemanasan dulu sama teman-temanku!'],
    ],
    preBoss: [
      ['boss', 'Napasmu masih kuat? Bagus. Sekarang lomba lari sama aku.'],
      ['hero', 'Garis finish-nya di mana?'],
      ['boss', 'Di belakangku. Kalau bisa nyusul.'],
    ],
    win: [
      ['boss', 'Kamu menang! Ini medalinya, jangan lupa pendinginan.'],
      ['narrator', 'Pita finish putus. Pintu stadion terbuka ke dunia berikutnya.'],
    ],
  },
  {
    boss: 'reza',
    name: 'COLOSSEUM RONGAWI',
    tagline: 'Kekaisaran Romawi versi Ngawi',
    minions: { a: 'Legiun Chat', b: 'Gladiator Emoji' },
    power: 1.2,
    intro: [
      ['narrator', 'Matahari gerhana merah. Sorak penonton menggema di Colosseum RONGAWI.'],
      ['boss', 'Siapa yang berani masuk wilayahku? {hero}?'],
      ['hero', 'Aku cuma numpang lewat, Jenderal.'],
      ['boss', 'Di Rongawi tidak ada numpang lewat. RAGNAMOK!!'],
    ],
    preBoss: [
      ['boss', 'Legiunku tumbang semua... Penonton, siapkan putusan!'],
      ['hero', 'Putusan apa?'],
      ['boss', 'Kalau kalah, kamu DIHYTAMKAN.'],
    ],
    win: [
      ['boss', 'Putusan... dibatalkan. Kamu boleh lewat, prajurit.'],
      ['narrator', 'Jenderal Ragnamok membetulkan kacamatanya dan memberi hormat.'],
    ],
  },
  {
    boss: 'owo',
    name: 'KEBUN SAWIT TERBAKAR',
    tagline: 'Panas... tapi tetap joget',
    minions: { a: 'Roh Api', b: 'Buah Sawit Brutal' },
    power: 1.25,
    intro: [
      ['narrator', 'Asap jingga di mana-mana. Pohon sawit menyala seperti obor.'],
      ['boss', 'Eh, {hero}! Sudah makan siang belum?'],
      ['hero', 'Pak, ini kebakaran!'],
      ['boss', 'Tenang, tenang. Oke gas, oke gas! Pasukan, sambut tamu kita!'],
    ],
    preBoss: [
      ['boss', 'Kamu hebat. Gemoy juga.'],
      ['hero', 'Pak, apinya makin besar...'],
      ['boss', 'Makanya kita selesaikan cepat. Joget dulu!'],
    ],
    win: [
      ['boss', 'Kamu menang. Ini, makan siang gratis buat pemenang.'],
      ['narrator', 'Hujan turun dan memadamkan api. Jalan ke dunia terakhir terbuka.'],
    ],
  },
  {
    boss: 'timothy',
    name: 'BURSA KRIPTO',
    tagline: 'To the moon... atau to the floor?',
    minions: { a: 'Bot Candle Merah', b: 'Koin Meme' },
    power: 1.3,
    intro: [
      ['narrator', 'Chart hijau melesat ke bulan. Koin emas berjatuhan dari langit.'],
      ['boss', 'Wah, {hero}. McLaren lu warna apa, bos?'],
      ['hero', 'Aku naik angkot.'],
      ['boss', 'Pantes. Bot-botku, tunjukkan rasanya market merah!'],
    ],
    preBoss: [
      ['boss', 'Portfolio bot-ku habis kamu hajar. Oke, sekarang aku turun tangan sendiri.'],
      ['hero', 'Siap-siap koreksi, King!'],
    ],
    win: [
      ['boss', 'Market lagi merah... buat aku. Respect.'],
      ['narrator', 'Semua penguasa dunia sudah kamu kalahkan!'],
    ],
  },
];

/** Waves per world: longer and denser as the adventure goes on. */
export function levelFor(index) {
  const w = WORLDS[index];
  const waves = [];
  const count = 3 + Math.floor(index / 2);
  for (let i = 0; i < count; i++) {
    waves.push({
      at: 700 + i * 900,
      spawns: [
        { type: 'a', count: 2 + Math.floor((index + i) / 3) },
        { type: 'b', count: 1 + Math.floor((index + i) / 2) },
      ],
    });
  }
  return { length: 700 + count * 900 + 500, waves, minionPower: w.power };
}

export function fillLine(text, heroName, bossName) {
  return text.replaceAll('{hero}', heroName).replaceAll('{boss}', bossName);
}
