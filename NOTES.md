# Kontrak, algoritma, dan hasil opt2

## Status versi

Branch `opt2` dibuat langsung dari commit submission `a1b59b3f1d306b163cb1a3c0f2f1e54acaa7bd10`. Server practice versi itu selesai dengan skor **686380**, answered=10, instances=10, passed=1, dua eksekusi, wall_ms=8856, ranked=true dan prize_eligible=true. Ini hasil practice, bukan hasil final. Tidak ada resubmission atau publikasi opt2 yang dilakukan.

Implementasi pool dibekukan pada `dd76a4abdac5737fcfa8daa34611058d1fe5ee93`; SHA256 `main.ts` adalah `ee37032d78404092f0ec88a8994fda001018513d8155296957f76ae821904822`. Commit setelahnya hanya menambah alat audit, bukti dan dokumentasi. Angka validasi lama tetap tersimpan sebagai arsip; angka tersebut tidak membuktikan performa opt2.

## Kontrak kit

Kit: `/root/.openclaw/workspace/rubiks-bounty/rubiks-cube-solver-01-run-20261206-kit`. Satu proses `node /bot/main.ts`, Node 22 erasable TypeScript, membaca sepuluh subfolder terurut `/input/<id>/cube.txt`, menulis `/output/<id>/solution.txt`. Untuk pengujian lokal tersedia `MAKEFUN_INPUT_DIR` dan `MAKEFUN_OUTPUT_DIR`.

Input berupa tepat 54 facelet dalam urutan URFDLB, masing-masing sembilan warna, pusat tetap. Parser memeriksa cubie, orientasi dan paritas. Output UTF-8 maksimal 1.024 byte; hanya 18 face turn (U, U2, U', dan analog untuk RFDLB), dipisah whitespace. Solusi nol langkah hanya sah untuk kubus solved. Semua kandidat dan remap direplay sebelum dipakai, dan semua output diverifikasi lagi sebelum ditulis. Kegagalan mendapat solusi terverifikasi menghasilkan error.

Grader membatasi satu proses set pada 60 detik, satu CPU, RAM 512 MB, 64 proses, tanpa jaringan. Dua eksekusi harus menghasilkan byte identik. Snapshot repository maksimal 1.048.576 byte; pruning table dibangun runtime. Import solver hanya `node:fs` dan `node:path`, tanpa npm.

Skor solusi valid: `200 + 800 * min(1, par / length)^2`, maksimum 1.000 poin/kubus; solusi kosong yang sah mendapat 1.000. Skor agregat practice maksimum 1.000.000. Solusi invalid/missing mendapat nol dan menggagalkan syarat seluruh instance terjawab. Rumus dan par lokal cocok dengan semua instance server practice.

Transkrip tidak wajib (`transcripts_required: false`); pemeriksaan akhir dilakukan tanpa transkrip. Isu metadata prompt opsional tidak dikerjakan lebih lanjut. Deadline kit 8 Desember 2026 00:00 UTC; final mulai 00:10 UTC. Tidak ada instruksi runtime terlindungi atau hidden reasoning yang diekspor.

## A: diagnosis 774 versus 686

Benchmark sintetis lama memakai `last ^ 1` untuk membatasi face berlawanan. Pada penomoran URFDLB, pasangan berlawanan berbeda tiga; generator resmi menolak `face === last - 3`. Akibatnya 182/200 scramble lama melanggar filter transisi resmi; 90/200 dapat dipendekkan dengan komutasi/penggabungan turn, sementara benchmark mempertahankan par nominal.

Estimasi lama **774.2747 poin/kubus tidak boleh dipakai sebagai proyeksi resmi**. Temuan membuktikan bias generator, tetapi tidak membagi selisih poin secara kausal dengan presisi. Pada 200 kubus dari generator dan RNG kit persis, source submission menghasilkan rata-rata **716.0402**, panjang **18.93**, dan rentang rata-rata set sepuluh kubus **647.0531–778.1583**. Practice **686.3801** berada di dalam rentang sampel itu. Holdout 100 kubus tetap terpisah saat pemilihan budget. CHECKPOINT A telah dilaporkan sebelum batas tiga jam.

Bukti: `opt2-checkpoint-a.md`, `opt2-diagnosis-review.md`, `opt2-a-calibration.json`, `opt2-a-practice.json` di `evidence/`.

## B: pool deterministik

Two-phase cubie search memakai enam iterator resumable: tiga orientasi × asli/inverse. Phase 1 memakai twist 2.187, flip 2.048 dan slice combination 495. Phase 2 memakai koordinat URFtoDLF dan URtoDF 20.160, slice permutation 24 dan parity 2; dua pruning table masing-masing 967.680 byte. Ini tabel koordinat generik, tanpa lookup jawaban instance.

Pool total **20.000.000 × jumlah kubus** (200 juta untuk sepuluh), termasuk pencarian awal, semua view, dan fallback. Initial maksimal lima juta; enam juta node cakupan view per kubus dicadangkan. Jika initial gagal, enam view dicoba sebelum serial fallback, dengan reserve untuk kubus lain. Fallback nominal maksimal 50 juta tetapi dibatasi sisa pool yang dapat digunakan. Ini mengganti budget fallback terpisah versi submission.

Setelah cakupan dasar, top-up memilih rasio `(panjang−14)/(2 juta + node sejak perbaikan)`, melalui perkalian integer dan tie menurut urutan input. Slice 4.096 node dapat melampaui allowance; pool bersifat **soft budget**, maksimum overrun final 4.095 node. Semua node aktual tetap dihitung. Pada 30 set kalibrasi/holdout, overrun terukur 84–4.068 node/set; practice 200.000.002 node. Angka 20 juta adalah skala pool per kubus, bukan batas keras kerja tiap kubus.

Tidak ada keputusan produksi berdasarkan jam. Pembacaan jam hanya ada di fungsi benchmark eksplisit. Watchdog **48 detik berada di harness Docker eksternal**. Target lokal termasuk startup dan tabel adalah 35 detik. Budget 210 juta menghasilkan 34.8727 detik pada stress resmi tanpa jawaban lebih pendek; 200 juta dipilih untuk margin waktu, sebelum holdout dibandingkan.

| Sampel | Baseline poin/kubus | Pool poin/kubus | Gain | Panjang baseline → pool | Kubus membaik / seri / memburuk |
|---|---:|---:|---:|---:|---:|
| Kalibrasi, 200 | 716.0402 | 734.4975 | +18.4573 | 18.93 → 18.59 | 43 / 157 / 0 |
| Holdout, 100 | 710.5452 | 727.1431 | +16.5979 | 18.88 → 18.57 | 17 / 83 / 0 |

Set sepuluh kubus membaik/seri/memburuk: kalibrasi **17/3/0**, holdout **8/2/0**. Ini pengamatan sampel; scheduler tidak menjamin no-regression pada semua state legal. Pool menghabiskan sekitar tiga kali kerja baseline: waktu host tanpa build tabel 473.4804 detik untuk 200 kalibrasi dan 232.8654 detik untuk 100 holdout. Waktu record batch dibagi rata atas sepuluh kubus, sehingga tidak boleh dipakai sebagai timing individual.

Ablasi pada 50 kalibrasi pertama memberi hasil **seri untuk seluruh 50 panjang dan lima skor set**. Adaptive dan uniform sama-sama panjang 18.96 dan 712.6056 poin/kubus; waktu solve 122.0642 versus 120.2049 detik. Uniform memakai 20 juta termasuk initial per kubus, juga soft slice (20.000.111–20.003.924 node/kubus). Sampel ini tidak membuktikan keunggulan alokasi adaptif; kenaikan terhadap baseline dapat dijelaskan oleh bertambahnya pencarian. Tidak ada klaim konfigurasi optimal.

Empat evidence helper lengkap telah dibaca ulang parent, dan **450/450 solusi** (300 pool, 100 baseline holdout, 50 uniform) direplay independen dengan checker kit. Identitas input, skor, panjang, accounting node dan perbandingan dipasangkan ulang. Status run helper tercatat timeout, tetapi berkas hasil selesai dan audit parent lulus; kesimpulan bergantung pada isi berkas, bukan status run.

Bukti: `opt2-b-calibration.json`, `opt2-b-holdout.json`, `opt2-a-holdout.json`, `opt2-ablation.json`, `opt2-parent-audit.json`, `opt2-pool-review.md`, `opt2-pool-checks.json`, `opt2-budget-exploration.json`.

## D: validasi produksi beku

Harness `tools/docker_verify.py` menjalankan image kit Node 22.23.4, satu CPU, 512 MB, 64 proses, read-only root, tanpa jaringan. Waktu berikut termasuk startup container dan build tabel; tidak ada pekerjaan CPU lain yang dijalankan bersamaan oleh sesi ini.

| Uji Docker dingin | Detik | Hasil |
|---|---:|---|
| Practice run 1 | 29.0997 | 10/10 checker valid |
| Practice run 2 | 29.3440 | 10/10 valid, seluruh file byte-identik |
| Top-10 berat baseline generator resmi | 29.3365 | 10/10 valid |
| Top-10 berat sintetis lama | 29.8360 | 10/10 valid |
| Batch holdout paling lambat yang terukur (set 24) | 29.5418 | 10/10 valid |

Semua di bawah target 35 detik. Pemilihan holdout berdasarkan waktu seluruh batch pool, bukan timing individual. Hash gabungan dua output practice sama: `ac393381a3ce8fe8bbb29f0614bca6a49a09f166f9412e706f20dd0b9488966c`.

Practice lokal pool **700906**, dibanding submission **686380**, gain **14526** (sekitar 2.12%). Kubus i001 membaik 21→19, i004 20→19, delapan lainnya tetap. Skor ini tidak mengubah submission server yang masih menunjuk a1b59b3. Bukti produksi: `opt2-d-practice-1.json`, `opt2-d-practice-2.json`, `opt2-d-heavy.json`, `opt2-d-oldheavy.json`, `opt2-d-holdout.json`.

Audit source menemukan nol literal facelet/ID practice, hanya import built-in, ukuran main.ts 41.319 byte. Pemeriksaan scheduler terarah mencakup slice accounting, cursor continuation, done/lower bound, alternative-view rescue, reserve fallback dan total accounting. Bukti ini bukan bukti matematis seluruh state. Official grade-local Docker pada commit beku selesai: valid=true, answered=10, passed=1, skor **700906**, dua eksekusi **30.678 / 31.110 detik**, dan L1 reproduced=true. Semua tetap di bawah target 35 detik. Flag informasional `wall_budget_over_half` muncul karena waktu melampaui separuh limit 60 detik; tidak ada invalid/error. Eligibility lokal ranked/prize=true bukan receipt server. Versi Node host grader berbeda dari server sehingga result hash lokal tidak diklaim sama dengan server; entry tetap memakai image Node 22 yang sama. Kit check tanpa transkrip lulus **ok=true, failed=[]**. Bukti: `opt2-grade-local.json` dan `opt2-kit-check.json`. Check snapshot dokumentasi akhir diulang dan disimpan di luar repo agar commit yang diperiksa tetap bersih.

## Reproduksi

```sh
node tools/pool_checks.mjs
node tools/audit_opt2.mjs
node tools/fixtures.mjs KIT /tmp/opt2-fixtures.json
node tools/evaluate.mjs KIT main.ts /tmp/opt2-fixtures.json /tmp/opt2-run.json 0 10 batch
python3 tools/docker_verify.py INPUT OUTPUT RESULT
node KIT/cli/makefun.mjs grade-local --kit KIT --bot . --commit COMMIT --driver docker --save /tmp/opt2-grade --json
node KIT/cli/makefun.mjs check --kit KIT --repo . --commit COMMIT --json
```

Ganti KIT dan path dengan lokasi yang benar. Fixture/evidence memuat facelet lengkap; beberapa alat audit bergantung pada path lokal kit dan fixture sementara. Baseline didapat melalui `git show a1b59b3:main.ts`; jangan membandingkan baseline opt2 yang sudah ditambah pool. Mode `single`, `batch`, dan `uniform` tersedia pada harness evaluasi saja.

## Batas bukti dan cakupan

Tidak ada jaminan waktu, solusi, no-regression atau skor untuk seluruh state legal dan host lain. Fallback ekstrem belum muncul pada sampel normal; jalurnya diuji terarah. Solver berhenti jika pool tidak menghasilkan solusi terverifikasi. Pengaman eksternal mencegah benchmark berjalan melewati 48 detik dan tidak ikut source produksi. Determinisme diuji byte-per-byte, tetapi pengujian terbatas tidak menggantikan kewajiban dua eksekusi server.

A dan B diprioritaskan dan D dituntaskan. C tidak dikerjakan karena rincian tahap C tidak tersedia dalam konteks yang diperiksa dan tidak diperlukan untuk memvalidasi implementasi ini. Tidak ada WASM, perubahan ke submission sesi lain, publikasi branch, atau resubmission opt2. Persetujuan baru diperlukan sebelum resubmission karena belum diizinkan. Semua skor opt2 di sini lokal; eligibility server lama tidak otomatis membuktikan eligibility opt2.
