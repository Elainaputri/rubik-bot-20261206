# Kit dan kontrak I/O

Kit yang dipakai: `/root/.openclaw/workspace/rubiks-bounty/rubiks-cube-solver-01-run-20261206-kit` (ditemukan setelah `~/makefun/kit` ternyata kit kompetisi lain).

## a. Cara bot menerima input

Satu proses menangani **10 kubus sekaligus**. `starter/main.ts` menetapkan direktori input/output dan memproses setiap subfolder terurut:

> `const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';`
>
> `const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';`
>
> `for (const id of readdirSync(I).sort()) {`
>
> `readFileSync(join(I, id, 'cube.txt'), 'utf8');`
>
Di grader nama foldernya `i001` sampai `i010`; tiap input ada di `/input/<id>/cube.txt`. Jawaban ditulis ke `/output/<id>/solution.txt`. Variabel `MAKEFUN_INPUT_DIR` dan `MAKEFUN_OUTPUT_DIR` disediakan kit untuk uji lokal.

## b. Format input

Tepat 54 huruf, 9 facelet untuk tiap sisi, urutan sisi **U, R, F, D, L, B**, dibaca baris demi baris dari luar kubus. Alfabet huruf adalah nama warna pusat/face (`U`,`R`,`F`,`D`,`L`,`B`), bukan warna arbitrer. Huruf pusat selalu tetap pada facelet indeks tengah; string solved adalah `UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB`. Dikonfirmasi dari komentar `cube.mjs` di baseline dan simulator checker.

## c. Format output

Satu file teks UTF-8 `solution.txt` per instance, maksimum 1.024 byte. Langkah dipisah whitespace; token legal adalah `U`, `U2`, `U'`, demikian pula `R F D L B`. Hanya putaran muka yang diizinkan: slice, wide move, dan rotasi kubus tidak ada dalam parser checker dan tidak boleh dipakai. Baris kosong secara format bisa dibaca, tetapi tidak menyelesaikan kubus.

## d. Rumus skor

`program/scorer/checker/check.mjs`:

> `const share = moves.length === 0 ? 1 : Math.min(1, key.par / moves.length);`
>
> `return { points: SOLVED_POINTS + LENGTH_POINTS * share * share, ... }`

`SOLVED_POINTS = 200`, `LENGTH_POINTS = 800`. Dengan solusi valid, `score(L, par) = 200 + 800 × min(1, par/L)^2`; maksimum 1.000. Bila tidak terselesaikan, checker memberi 0. Poin di bawah dibulatkan dua desimal untuk tampilan; scorer menghitung formula, dan skor agregat dibulatkan half-up.

| L dibanding par | par−4 | par−3 | par−2 | par−1 | par | par+1 | par+2 | par+3 | par+4 | par+5 | par+6 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Poin saat par=14 | 1000.00 | 1000.00 | 1000.00 | 1000.00 | 1000.00 | 896.89 | 812.50 | 742.56 | 683.95 | 634.35 | 592.00 |
| Poin saat par=15 | 1000.00 | 1000.00 | 1000.00 | 1000.00 | 1000.00 | 903.12 | 822.84 | 755.56 | 698.61 | 650.00 | 608.16 |
| Poin saat par=16 | 1000.00 | 1000.00 | 1000.00 | 1000.00 | 1000.00 | 908.65 | 832.10 | 767.31 | 712.00 | 664.40 | 623.14 |

Catatan: header kolom menyatakan offset terhadap `par`; poin tetap bergantung pada nilai par. Untuk par=15, pemangkasan par+1 ke par bernilai 96,875 poin; tidak ada poin tambahan bila kedua panjang sudah <= par.

## e. Salah / timeout

Token ilegal membuat jawaban invalid dan 0 poin. Token legal tetapi urutan yang tidak menyelesaikan kubus memberi 0 poin. Jawaban hilang, bukan file reguler, lebih dari 1.024 byte, atau bukan UTF-8 juga tidak terjawab (0 poin); jika ada instance tak terjawab, `passed=0` dan entry berada di bawah seluruh entry yang menjawab semua instance serta tidak berhak hadiah. Melewati wall 60 detik membatalkan run: tidak ada skor untuk set itu, berada di bawah entry yang mendapat skor, dan tidak berhak hadiah.

## Bukti aturan runtime

`RULES.txt` menetapkan `node /bot/main.ts` pada Node 22, TypeScript erasable, modul bawaan Node saja, tanpa jaringan; 1 CPU, 512 MB, satu wall 60 detik untuk seluruh set. Dua eksekusi di set yang sama wajib menulis byte identik. Solusi harus menghitung budget berdasarkan kerja, bukan jam. Ukuran seluruh repo dibatasi 1 MiB.

Baseline rumah ada di `baselines/two-phase/`; catatan implementasi dan lisensinya ada dalam `NOTICE` dan `LICENSE` direktori itu. Starter dan baseline mengurutkan ID sebelum mengeluarkan jawaban.

## Referensi lokal

- `RULES.txt` bagian “The task”, “Scoring”, “Runtime and sandbox”, “Time limits”, “Grade locally”.
- `starter/main.ts` (kontrak path dan 10 folder).
- `baselines/two-phase/cube.mjs` (konvensi facelet dan notasi).
- `program/scorer/checker/check.mjs` (replay dan poin).
- `program/scorer/score.ts` (pembacaan output dan skor agregat).
- `cli/makefun.mjs`: CLI satu berkas; `node cli/makefun.mjs grade-local --kit <dir> --bot <repo> --driver docker|process`; bundle mendukung `--dry-run`.

Catatan ketidakpastian: tidak ada poin a–e yang masih tidak pasti setelah membaca kit. `bundle --dry-run` akan diperiksa dari bantuan CLI dan hasil perintah akhir.

## Implementasi dan perbedaan dari usulan awal

Solver memakai satu `main.ts`, hanya `node:fs` dan `node:path`. Move/pruning table dibangun sekali per proses; solusi setiap kubus dan setiap remap diperiksa simulator sebelum dipakai. Enam iterator (tiga sumbu × asli/inverse) memakai stack typed array, round-robin setiap 4.096 node, dan batas panjang global yang diperiksa kembali setelah iterator dilanjutkan.

Phase 1 memakai twist 2.187, flip 2.048, slice combination 495 seperti usulan. Phase 2 mempertahankan koordinat cubejs yang sudah digunakan baseline kit: `URFtoDLF` 20.160 dan `URtoDF` 20.160, masing-masing digabung slice-permutation 24 dan parity 2. Dua tabel pruning masing-masing berukuran 967.680 byte. Ini varian two-phase yang berbeda dari tabel permutation penuh 40.320 × 24 yang diusulkan, dengan cakupan koordinat dan verifikasi yang diuji; bukan tabel jawaban instance.

`NODE_BUDGET=6.000.000` untuk optimasi, `NODE_SLICE=4.096`, pencarian solusi awal maksimal 5.000.000 node, fallback maksimal 50.000.000 node pada batas panjang 30. Batas optimasi dapat terlewati paling banyak satu irisan. `LAST_SEARCH_NODES` menghitung seluruh initial + optimasi + fallback. Tidak ada penghentian berdasarkan jam. Waktu hanya dibaca pada mode benchmark. Jika seluruh budget gagal, program berhenti dengan error, tidak menulis jawaban yang salah. Pengujian terbatas tidak membuktikan jaminan waktu/solusi untuk seluruh state legal.

Kalibrasi final 200 kubus (`0x51a7c0de`): rata-rata panjang 17,745, maksimum 21, gap 2,775, estimasi 774,27 poin/kubus; waktu rata-rata 0,8280 detik, maksimum 1,6314 detik, maksimum 7.963.515 node total; build tabel 1,0560 detik. Tahap 2 pada sampel sama: panjang 21,495, gap 6,525, estimasi 591,73 poin, 0,0147 detik/kubus, build 1,0531 detik. Bukti mentah ada di `evidence/stage2-benchmark.txt` dan `evidence/stage3-benchmark.txt`. Seed membentuk scramble sintetis legal 16–18 langkah; distribusinya bukan salinan persis generator kit.

Tahap 4 bersyarat tidak diperlukan: maksimum kalibrasi <3,5 detik dan perkiraan total sepuluh kubus memiliki margin besar. Tidak ada WASM atau klaim optimalitas; pengujian top-10 Docker tetap wajib.

## Jadwal dan transkrip menurut kit

Deadline 8 Desember 2026 00:00 UTC. Final mulai **00:10 UTC**, berakhir 15 Desember 00:10 UTC. `competition.yaml` menetapkan `transcripts_required: false` dan `min_authored_coverage: 0`; RULES juga menyatakan tidak ada transcript gate. Transkrip opsional. Dry-run hanya pemeriksaan lokal, bukan upload maupun submission. Instruksi runtime terlindungi dan hidden reasoning tidak disalin ke laporan atau arsip.
