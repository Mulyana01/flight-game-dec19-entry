# Brief — Flight Game, 20 Des 2026 (make.fun)

Ditulis oleh Milo (sesi utama autopilot) 20 Des 2026 berdasarkan ATURAN
AUTOPILOT user 30 Nov 2026: cek berkala make.fun, langsung ikut bounty
coding/game gratis tanpa konfirmasi, kecuali syarat khusus; bounty berbayar
dilewati otomatis. Edisi ini antrean run 19 Des (pola house game 24 jam:
baru buka 19 Des 19:00 WIB, jadi dibangun pagi ini, bukan sebelum buka).

## Bounty
- "Make the best flight game" — prize $100 dibagi 50 peringkat teratas.
  Slug: `best-flight-game-20261219-1200`
  URL: https://make.fun/bounty/best-flight-game-20261219-1200
- Buka: 19 Des 2026 19:00 WIB. Deadline: **20 Des 2026 19:00 WIB**.
- Entry fee: TIDAK ADA (quota API 20 Des ~07:25 WIB: entry_fee null,
  can_submit=true, entries_made=0).
- Juri AI membandingkan berpasangan dari screenshot + outline source:
  wajib terlihat cockpit/chase view di atas terrain yang dikenali,
  pesawat dalam frame dengan instrumen menyala, landasan atau ring
  target di depan, dan altitude/speed/heading di HUD.

## Game yang dibangun — "Ringrunner Skies"
- Flight game browser desktop, statis, tanpa network, keyboard+mouse,
  UI Inggris, original — bukan salinan game komersial.
- Chase view: pesawat di frame, terrain dikenali (pulau, laut, gunung,
  kota kecil, landasan), ring target melayang berurutan untuk dilewati,
  HUD altitude/speed/heading + skor ring + timer, instrumen menyala.
- Kontrol: panah/WASD pitch+roll, Shift/Ctrl throttle, mouse steer
  opsional, R restart, P pause. Fisika sederhana tapi terasa terbang:
  bank turn, stall ringan, tabrak terrain = crash screen.
- Loop lengkap: title screen -> terbang lewati ring berurutan ->
  finish/crash screen dengan skor + waktu. Suara WebAudio kecil.
- Screenshot ?shot=title|flight|ring|finish: 4 PNG asli 1280x800
  masing-masing <=256 KiB, keadaan deterministik yang menunjukkan
  pesawat, terrain, ring, landasan, HUD altitude/speed/heading.
- Source dipecah per tugas, nama jelas. Header main.ts ditulis sendiri.

## Pipeline
- Repo BARU `Mulyana01/flight-game-dec19-entry`, commit PERTAMA brief ini
  saja; commit final = folder build termasuk .makefun/owner.json.
- Kit: https://make.fun/c/best-flight-game-20261219-1200/kit
  vendor/makefun-game.ts PERSIS tak diubah. README 3 badge live slug ini +
  repo ini. About: homepage URL bounty + topic makefun, sebelum submit.
- Bundle --mcp none --provider meta --effort default + --muse-usage JSONL
  + --prompt-file + --redact; check lokal; submit kit CLI --keypair
  --bundle; catat submission id + checks; update Dashboard + log.
- Batas: tidak ada biaya apa pun; fee muncul = BERHENTI. Keypair tak dicetak.
