# Brief: Fase 0 - Ekstrak blueprint ke root

- **Untuk:** role-backend   **Dari:** role-asisten   **Tanggal:** 2026-11-11
- **Disetujui user:** ya (2026-11-11)
- **Status:** done

## Tujuan
Menempatkan isi `cafe-ordering-blueprint.zip` di root proyek apa adanya agar bisa diaudit.

## Konteks
`docs/project-brief.md`, `docs/conventions.md`, `docs/decisions.md` (ADR-001 s/d 005). Profil risiko: ketat. Izin user wajib di tiap langkah.

## Yang diminta
- Ekstrak isi folder `cafe-ordering-blueprint/` (bukan folder pembungkusnya) ke root. Pastikan tidak menimpa `.agents/`, `docs/`, `prompt.md`, `CHANGELOG.md`.
- Tambahkan `.gitignore` (minimal `node_modules`, `dist`, `.env`).
- Jalankan `npm install` dengan versi sesuai `package.json` blueprint (ADR-004).
- Catat hasil di laporan dan `CHANGELOG.md`.

## Di luar cakupan
Mengubah isi schema, migrasi, atau kode blueprint; menaikkan versi; membuat modul baru; menyentuh database.

## Kriteria selesai
- `ls` menunjukkan `src/`, `package.json`, `drizzle.config.ts`, dan lainnya di root. (Terpenuhi)
- `npm install` sukses (sertakan output) dan tidak ada file yang tertimpa. (Terpenuhi: 410 packages installed)

## Hasil Eksekusi
- Selesai diekstrak pada 2026-11-11. File `.gitignore` dibuat. `npm install` sukses.
- Laporan lengkap: `docs/reports/2026-11-11-backend-fase-0-ekstraksi.md`.
