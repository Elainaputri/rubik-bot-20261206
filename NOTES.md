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
| Poin saat par=14 | 1000 | 1000 | 1000 | 1000 | 1000 | 896.89 | 809.88 | 729.59 | 655.56 | 587.35 | 524.57 |
| Poin saat par=15 | 1000 | 1000 | 1000 | 1000 | 1000 | 903.13 | 812.35 | 727.16 | 647.22 | 572.16 | 501.65 |
| Poin saat par=16 | 1000 | 1000 | 1000 | 1000 | 1000 | 908.16 | 814.20 | 723.96 | 637.04 | 556.25 | 480.17 |

Catatan: header kolom menyatakan offset terhadap `par`, jadi rasio dan poin sama untuk seluruh par. Satu langkah yang dipangkas bernilai besar di atas par (misalnya `par+1` ke par = 96.88 poin), dan nol poin tambahan jika kedua panjang tetap `<= par`.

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
