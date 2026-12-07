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

Satu file teks UTF-8 `solution.txt` per instance, maksimum 1.024 byte. Langkah dipisah whitespace; token legal adalah `U`, `U2`, `U'`, demikian pula `R F D L B`. Hanya putaran muka yang diizinkan: slice, wide move, dan rotasi kubus tidak ada dalam parser checker dan tidak boleh dipakai. Baris kosong sah sebagai urutan nol langkah hanya bila kubus input sudah solved.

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

Catatan ketidakpastian: tidak ada poin a–e yang masih tidak pasti setelah membaca kit. Status dry-run transkrip dan keterbatasan provenance dicatat di laporan akhir di bawah.

## Implementasi dan perbedaan dari usulan awal

Solver memakai satu `main.ts`, hanya `node:fs` dan `node:path`. Move/pruning table dibangun sekali per proses; solusi setiap kubus dan setiap remap diperiksa simulator sebelum dipakai. Enam iterator (tiga sumbu × asli/inverse) memakai stack typed array, round-robin setiap 4.096 node, dan batas panjang global yang diperiksa kembali setelah iterator dilanjutkan.

Phase 1 memakai twist 2.187, flip 2.048, slice combination 495 seperti usulan. Phase 2 mempertahankan koordinat cubejs yang sudah digunakan baseline kit: `URFtoDLF` 20.160 dan `URtoDF` 20.160, masing-masing digabung slice-permutation 24 dan parity 2. Dua tabel pruning masing-masing berukuran 967.680 byte. Ini varian two-phase yang berbeda dari tabel permutation penuh 40.320 × 24 yang diusulkan, dengan cakupan koordinat dan verifikasi yang diuji; bukan tabel jawaban instance.

`NODE_BUDGET=6.000.000` untuk optimasi, `NODE_SLICE=4.096`, pencarian solusi awal maksimal 5.000.000 node, fallback maksimal 50.000.000 node pada batas panjang 30. Batas optimasi dapat terlewati paling banyak satu irisan. `LAST_SEARCH_NODES` menghitung seluruh initial + optimasi + fallback. Tidak ada penghentian berdasarkan jam. Waktu hanya dibaca pada mode benchmark. Jika seluruh budget gagal, program berhenti dengan error, tidak menulis jawaban yang salah. Pengujian terbatas tidak membuktikan jaminan waktu/solusi untuk seluruh state legal.

Kalibrasi final 200 kubus (`0x51a7c0de`): rata-rata panjang 17,745, maksimum 21, gap 2,775, estimasi 774,27 poin/kubus; waktu rata-rata 0,8280 detik, maksimum 1,6314 detik, maksimum 7.963.515 node total; build tabel 1,0560 detik. Tahap 2 pada sampel sama: panjang 21,495, gap 6,525, estimasi 591,73 poin, 0,0147 detik/kubus, build 1,0531 detik. Bukti mentah ada di `evidence/stage2-benchmark.txt` dan `evidence/stage3-benchmark.txt`. Seed membentuk scramble sintetis legal 16–18 langkah; distribusinya bukan salinan persis generator kit.

Tahap 4 bersyarat tidak diperlukan: maksimum kalibrasi <3,5 detik dan top-10 terberat selesai 18,6902 detik di Docker, termasuk startup dan build tabel. Tidak ada WASM atau klaim optimalitas.

## Jadwal dan transkrip menurut kit

Deadline 8 Desember 2026 00:00 UTC. Final mulai **00:10 UTC**, berakhir 15 Desember 00:10 UTC. `competition.yaml` menetapkan `transcripts_required: false` dan `min_authored_coverage: 0`; RULES juga menyatakan tidak ada transcript gate. Transkrip opsional. Dry-run hanya pemeriksaan lokal, bukan upload maupun submission. Instruksi runtime terlindungi dan hidden reasoning tidak disalin ke laporan atau arsip.


## Perbandingan tahap

Sampel kalibrasi yang sama: 200 scramble legal dengan panjang 16–18, seed `0x51a7c0de`; par untuk estimasi = panjang scramble − 2. Estimasi di tabel ini dalam poin per kubus (maksimum 1.000), bukan skor integer grade-local (maksimum 1.000.000). Waktu per kubus mengecualikan build tabel.

| Tahap | Rata-rata panjang | Rata-rata L − par | Estimasi skor/kubus | Waktu/kubus | Waktu build tabel |
|---|---:|---:|---:|---:|---:|
| 0–1: kontrak + simulator | — | — | — | — | — |
| 2: two-phase solusi pertama | 21,495 | 6,525 | 591,73 | 0,0147 dtk | 1,0531 dtk |
| 3: enam pencarian resumable | 17,745 | 2,775 | 774,27 | 0,8280 dtk | 1,0560 dtk |
| 4: profiling/WASM bersyarat | tidak diperlukan | — | — | maksimum tahap 3: 1,6314 dtk | — |

## Verifikasi akhir dan status pengerjaan

Kode solver final: commit `0aafb80774f151028d5068d554eda5d0d5983f4d`. Commit laporan berikutnya hanya menambah dokumentasi/bukti. Grade ulang commit ini: `status=finished`, valid, answered=10, passed=1, skor practice **686380**, dibanding house two-phase **585405** (+100975; sekitar +17,25%). Dua run Docker Node 22.23.4: **11,220 / 11,394 detik**, L1 regrade reproduced. Hash action log sama dengan grade scheduler sebelumnya, sehingga guard tidak mengubah jawaban practice. Bukti: `evidence/grade-local-guard.json`. Waktu grade sebelumnya 19 detik saat pengujian CPU lain berjalan; angka waktu perlu dibaca bersama kondisi beban host.

Hasil akhir tujuh uji Tahap 5:

| No. | Uji | Status | Bukti |
|---|---|---|---|
| 1 | Grade-local Docker | **LULUS** | `grade-local-guard.json`: score 686380 vs house 585405; 10/10 terjawab, passed=1; dua run 11,220 / 11,394 dtk; L1 reproduced. |
| 2 | Determinisme practice + 50 acak | **LULUS** | `determinism.json`: kedua run byte-identik untuk 10 practice dan 50 acak, semua jawaban diverifikasi checker kit. Practice di Docker Node 22, random50 di host Node 24. |
| 3 | Sepuluh kubus terberat ≤40 dtk | **LULUS** | `stress-top10.json`: 18,6902 dtk di Docker Node 22 termasuk startup dan tabel; 10/10 lolos checker kit. |
| 4 | Robustness 500 kubus | **LULUS** | `robustness500-final.txt`: seed 0x27b35d91, scramble 16–18; 500/500 terverifikasi, 0 crash; panjang rata-rata 17,700 / maksimum 21; waktu rata-rata 0,8044 / maksimum 1,8088 dtk; maksimum total node 8573340; build 1,1255 dtk. |
| 5 | Ukuran ≤1 MiB, tanpa node_modules | **LULUS** | `source-audit.json`: repo 164854 byte termasuk .git saat audit, main.ts 37595 byte; tanpa node_modules. Ukuran diukur ulang setelah commit laporan. |
| 6 | Tidak ada string/ID practice di kode | **LULUS** | `source-audit.json`: semua 10 literal facelet dan ID practice dicek, 0 ditemukan; import hanya node:fs dan node:path. |
| 7 | Bundle --dry-run | **LULUS eksekusi; provenance belum lengkap** | `bundle-dry-run.json`: exit 0, dryRun=true, archiveCreated=false; run.missing masih prompt. Ini tidak membuktikan bundle siap submit. |

Hasil baseline lama dengan panjang rata-rata 20,898 dan waktu 0,0194 detik/kubus bukan robustness scheduler final; tidak dipakai sebagai bukti tahap 5. Bukti robustness final berasal dari kode guard final dan proses yang keluar 0.

Pilihan budget akhir tetap **6.000.000 node optimasi**: enam view mendapat giliran deterministik, rata-rata panjang turun 3,750 langkah dari tahap 2 pada sampel sama, maksimum kalibrasi/robustness di bawah target 3,5 dtk/kubus, dan top-10 18,69 dtk di bawah batas lokal 40 dtk. Initial 5 juta dan fallback 50 juta adalah budget terpisah; enam juta bukan batas total per kubus. Tidak ada klaim bahwa konfigurasi ini optimal di antara semua budget.

Pemeriksaan kit pada commit kode final juga menghasilkan `ok=true`, `failed=[]` (`evidence/kit-check.json`). Setelah commit dokumentasi/bukti, check dijalankan ulang untuk snapshot akhirnya; output final disimpan di luar repo agar tidak mengubah commit yang diperiksa.

Uji tambahan: fault injection membuang kandidat remap invalid dan mempertahankan solusi awal atau fallback yang terverifikasi; empat state ilegal ditolak (`evidence/fallback-fault-injection.txt`). Audit independen terbatas tidak menemukan bug konkret pada rentang scheduler; batas dan cakupannya ada di `evidence/scheduler-review.md`.

Bundle native dry-run scoped keluar **0**, prompt file cocok dengan permintaan pengguna, tetapi `run.missing` masih berisi `prompt`: metadata collector menandai chat sebagai subagent dan root parent tidak termasuk. Tidak ada klaim provenance lengkap atau bundle siap upload. Parent otomatis sebelumnya membawa opening prompt percakapan lain, sehingga tidak dipakai untuk membuktikan provenance. Transkrip opsional menurut kit; ini tidak menghalangi kelulusan check source tanpa transkrip. Tidak ada perubahan log native, relabel origin, upload, atau submission.

Risiko yang tersisa: set final belum diketahui; sampel sintetis tidak membuktikan seluruh distribusi atau seluruh state legal. Node budget deterministik tidak menjamin waktu di semua host; jalur fallback dapat mendekati 61 juta node total dan belum muncul dalam sampel normal. Kode berhenti dengan error jika seluruh budget tidak mendapat solusi terverifikasi. Skor lokal bukan hasil server; versi Node proses grader lokal berbeda dari server dan memengaruhi result hash. Publikasi repo, pembuktian owner, freshness repository di GitHub, dan keberadaan commit di remote diperiksa saat submission; belum ada publikasi/submission yang diminta. Tidak ada transcript cost sehingga kategori efficiency lokal tidak eligible (`cost_unpriced`), meski local performance menyatakan ranked/prize eligible.
