# Deploy Street Brawl ke VM Linux

Satu VM menjalankan semuanya: file game, server online (WebSocket), dan HTTPS otomatis.

```
Pemain ──HTTPS/WSS──▶ Caddy (port 443, sertifikat otomatis) ──▶ Node server (127.0.0.1:8080)
                                                                   ├─ file game (index.html, src/, assets/)
                                                                   └─ /ws  room + relay input mabar
```

Simulasi pertandingan berjalan di browser masing-masing pemain (netcode rollback). Server hanya
mempertemukan pemain dan meneruskan input, jadi VM kecil sudah cukup.

## 1. Siapkan VM

- OS: **Ubuntu 22.04 / 24.04** atau **Debian 12**.
- Spesifikasi minimal: 1 vCPU, 1 GB RAM. Ini cukup untuk ratusan room sekaligus.
- Buka port **22** (SSH), **80**, dan **443** di firewall penyedia VM (security group atau firewall rules).
- Pilih region yang dekat dengan pemain (misalnya Jakarta atau Singapura), karena ping mempengaruhi rasa main.

## 2. Arahkan domain ke VM

Di Cloudflare, menu **DNS** untuk `renderixstudio.com`:

1. Ubah record `fight` menjadi **A** → **IP publik VM**.
2. Untuk pertama kali, set **Proxy status = DNS only (awan abu-abu)**. Tujuannya agar Caddy bisa
   mengambil sertifikat HTTPS langsung.
3. Tunggu 1–5 menit, lalu cek dengan `ping fight.renderixstudio.com`. IP yang muncul harus IP VM.

## 3. Jalankan setup (sekali saja)

Login ke VM lewat SSH, lalu jalankan:

```bash
curl -fsSL https://raw.githubusercontent.com/rendyyku/street-brawl-v2/main/deploy/setup.sh | sudo bash -s -- fight.renderixstudio.com
```

Script ini memasang Node.js 22, Caddy, dan git, menaruh game di `/opt/street-brawl`, menjalankannya
sebagai service `street-brawl` (otomatis hidup lagi kalau crash atau VM restart), lalu memasang HTTPS.
Kalau berhasil, di akhir muncul `{"ok":true,...}` dan tulisan `Selesai!`.

Buka **https://fight.renderixstudio.com**, lalu tekan **ONLINE**.

## 4. (Opsional) Nyalakan lagi proxy Cloudflare

Setelah HTTPS jalan, awan oranye (Proxied) boleh dinyalakan lagi untuk proteksi DDoS dan CDN:

- Cloudflare → **SSL/TLS** → mode **Full (strict)**.
- WebSocket sudah aktif secara default di Cloudflare, jadi tidak perlu diubah.
- Caddy tetap bisa memperbarui sertifikatnya lewat proxy.

Kalau setelah dinyalakan muncul error 525/526, pastikan modenya **Full (strict)**, bukan Flexible.

## 5. Update game

Setiap ada commit baru di GitHub, jalankan:

```bash
sudo bash /opt/street-brawl/deploy/update.sh
```

Restart ini memutus pertandingan yang sedang berjalan, jadi lakukan saat sepi.

## Perintah berguna

| Untuk | Perintah |
| --- | --- |
| Lihat log server (live) | `journalctl -u street-brawl -f` |
| Status server | `systemctl status street-brawl` |
| Restart server | `sudo systemctl restart street-brawl` |
| Cek kesehatan + jumlah room | `curl http://127.0.0.1:8080/healthz` |
| Log Caddy (HTTPS) | `journalctl -u caddy -f` |

## Masalah umum

- **Browser bilang "Server online tidak bisa dihubungi"**: cek `systemctl status street-brawl`.
  Kalau statusnya aktif, cek apakah port 443 terbuka dan DNS sudah mengarah ke VM.
- **Sertifikat gagal (log Caddy menyebut ACME / challenge)**: DNS belum mengarah ke VM, port 80
  tertutup, atau proxy Cloudflare masih oranye saat setup pertama. Lihat langkah 2.
- **Ping tinggi atau lawan terasa "loncat-loncat"**: VM jauh dari pemain. Pindahkan ke region terdekat.
  Tulisan `MENUNGGU LAWAN...` di pojok berarti koneksi lawan sedang tersendat.
- **`DESYNC` muncul di pojok saat bertanding**: ini seharusnya tidak pernah terjadi. Catat karakter dan
  stage yang dipakai, lalu laporkan, karena ini menandakan ada bug di engine.

## Coba di komputer sendiri

```bash
npm install
npm start                     # http://127.0.0.1:8080, buka di 2 tab lalu tekan ONLINE
SB_LAG=80,40 npm start        # simulasi lag 80-120 ms per arah untuk menguji rollback
```
