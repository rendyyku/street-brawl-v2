# Deploy server online Street Brawl

Game-nya sendiri hanya file statis (`index.html`, `src/`, `assets/`). Supaya mode **ONLINE** jalan,
satu proses Node harus hidup di VM: ia mencatat siapa yang online di lobby, meneruskan ajakan mabar,
dan meneruskan input antar pemain. Simulasi pertandingan tetap berjalan di browser masing-masing
(netcode rollback), jadi VM kecil sudah cukup.

Semua alamat server game ada di bawah **`/sb/`** (`/sb/ws` untuk WebSocket, `/sb/healthz` untuk cek),
supaya tidak bentrok dengan aplikasi lain di domain yang sama (misalnya bot yang memakai `/ws` dan `/healthz`).

## Cara cepat (satu perintah)

SSH ke VM, lalu:

```bash
curl -fsSL https://raw.githubusercontent.com/rendyyku/street-brawl-v2/main/deploy/setup.sh | sudo bash -s -- fight.renderixstudio.com
```

Script ini:

1. Memasang Node.js 22 dan git, lalu menaruh server di `/opt/street-brawl`.
2. Menjalankannya sebagai service `street-brawl` di `127.0.0.1:8787`. Service ini otomatis hidup lagi kalau crash atau VM restart.
3. Memasang web server di depannya, dipilih otomatis:
   - **Kalau nginx sudah jalan** (seperti VM fight.renderixstudio.com): script menambahkan satu baris
     `include snippets/street-brawl.conf;` ke server block domain itu. Isinya `location /sb/` yang
     meneruskan ke Node. Konfigurasi lama dibackup ke `/etc/nginx/street-brawl-backup/`, lalu dites
     dengan `nginx -t`. **Kalau tesnya gagal, semua dikembalikan seperti semula** dan nginx tidak di-reload.
     File statis dan aplikasi lain (bot) tidak disentuh.
   - **Kalau belum ada web server**: memasang Caddy yang melayani seluruh game dengan HTTPS otomatis.
     Arahkan DNS domain ke IP VM dulu (Cloudflare: *DNS only* untuk pertama kali).

Port 8787 bisa diganti kalau sudah terpakai: `... | sudo PORT=8899 bash -s -- fight.renderixstudio.com`.

## Cek berhasil

Dari komputer mana pun:

```bash
curl https://fight.renderixstudio.com/sb/healthz
```

Hasilnya harus berisi `"game":"street-brawl"` dan jumlah pemain `online`. Buka game, tekan **ONLINE**:
namamu muncul dan pemain lain yang online tampil di daftar, tinggal tekan **AJAK**.

File statis game di nginx tetap di-update seperti biasa (yang sekarang sudah jalan). Pastikan versi
statisnya sudah yang terbaru, karena versi lama masih memanggil `/ws`.

## Update server

Setiap ada commit baru di GitHub:

```bash
sudo bash /opt/street-brawl/deploy/update.sh
```

Restart memutus pertandingan yang sedang berjalan, jadi lakukan saat sepi.

## Perintah berguna

| Untuk | Perintah |
| --- | --- |
| Log server (live) | `journalctl -u street-brawl -f` |
| Status server | `systemctl status street-brawl` |
| Restart server | `sudo systemctl restart street-brawl` |
| Cek lokal di VM | `curl http://127.0.0.1:8787/sb/healthz` |
| Lihat snippet nginx | `cat /etc/nginx/snippets/street-brawl.conf` |

## Masalah umum

- **`/sb/healthz` dibalas aplikasi lain atau 404**: include belum masuk ke server block domain itu.
  Tambahkan manual `include snippets/street-brawl.conf;` di dalam `server { }` untuk
  `server_name fight.renderixstudio.com`, lalu `sudo nginx -t && sudo systemctl reload nginx`.
- **"Server online tidak bisa dihubungi"** di game: cek `systemctl status street-brawl` dan `/sb/healthz` di atas.
- **Lobby kosong**: daftar hanya berisi pemain yang sedang membuka layar ONLINE. Tekan **AJAK TEMAN**
  untuk mengirim link game ke teman.
- **`MENUNGGU LAWAN...` di pojok saat bertanding**: koneksi lawan sedang tersendat.
- **`DESYNC` di pojok**: seharusnya tidak pernah terjadi. Catat karakter dan stage, lalu laporkan.

## Coba di komputer sendiri

```bash
npm install
npm start                     # http://127.0.0.1:8080, buka di 2 tab lalu tekan ONLINE di keduanya
SB_LAG=80,40 npm start        # simulasi lag 80-120 ms per arah untuk menguji rollback
```
