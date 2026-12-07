# Audit of synthetic 774.27 vs practice 686380

Audit only; no solver or benchmark code changed and no solver search was rerun. Checked existing source, saved calibration, official practice fixtures, saved answer files, and the selected score fields of `/tmp/rubik-submission-detail.json`. Credentials and private receipt content are omitted.

## Finding

The server score `686380` means **686.380 points per instance on the 0–1000 scale**, not 686380 points on that scale. The saved synthetic result is 774.2747023290483 points per instance, a difference of **87.8945922009712 points** (11.35% below the synthetic estimate). The score formula and par definition match. The synthetic scramble generator does not match the official generator: its face-pair filter uses the wrong face-index relationship. This creates demonstrably reducible scrambles while retaining their original nominal `L - 2` par. The ten practice instances also differ from the 200 synthetic cases, so the entire score difference cannot be assigned causally to that bug from these observations alone.

## Source comparison

Paths below use `BOT = /root/makefun/rubik-bot` and `KIT = /root/.openclaw/workspace/rubiks-bounty/rubiks-cube-solver-01-run-20261206-kit`.

| Aspect | Synthetic benchmark | Official generator/scorer |
| --- | --- | --- |
| Face numbering | `URFDLB`, `BOT/main.ts:29` | `URFDLB`, `KIT/program/generator/subject/cube.mjs:24` |
| Length | `16 + next() % 3`, `BOT/main.ts:782` | Unbiased inclusive `rng.int(16,18)`, `KIT/program/generator/subject/generate.mjs:12` and `:19`; rejection sampling at `KIT/program/generator/rng.ts:48` |
| Move selection | Draw face with `next()%6`, reject face, then draw power with `next()%3`, `BOT/main.ts:783` | Draw one of 18 moves, reject by face, `KIT/program/generator/subject/generate.mjs:22` |
| Same-face rejection | `face === last`, `BOT/main.ts:784` | `face === last`, `KIT/program/generator/subject/generate.mjs:25` |
| Other face rejection | `(face === (last ^ 1) && face < last)`, `BOT/main.ts:784` | `face === last - 3`, `KIT/program/generator/subject/generate.mjs:25` |
| Par | `scrambleLength - 2`, `BOT/main.ts:792` | `{L, par: L - PAR_MARGIN}` with margin 2, `KIT/program/generator/subject/generate.mjs:15` and `:32` |
| Score per solved cube | `200 + 800 * min(1, par/result.length)^2`, `BOT/main.ts:795` | Same formula, `KIT/program/scorer/checker/check.mjs:19` and `:20` |
| Sample and RNG | 200 cases; one fixed xorshift32 stream, seed `0x51a7c0de`, `BOT/main.ts:605`, `:774`, `:780` | 10 cases; independently domain-separated SHA-256-seeded xoshiro128** streams, `KIT/program/generator/draw.ts:26`, `:72`; `KIT/program/generator/rng.ts:1`, `:88` |

With `URFDLB`, opposites are `U/D = 0/3`, `R/L = 1/4`, `F/B = 2/5`; their indices differ by 3. The official rule rejects transitions **D→U, L→R, B→F**, retaining the canonical opposite orders U→D, R→L, F→B. This also prevents a commuting opposite-face sandwich such as U D U.

The synthetic `^ 1` rule instead rejects **R→U, D→F, B→L**. These are adjacent-face pairs. It permits both orders for all three true opposite-face pairs and consequently permits patterns such as `R2 L' R`, which commutes and combines to `R' L'` (three nominal moves become two). This concrete pattern occurs in saved calibration trial 4.

The RNG and separate face/power draws also change the deterministic sample. Modulo draws have a tiny bias compared with official rejection sampling (at most four raw values out of 2^32 for `%6`), which is not a plausible explanation for an 87.9-point gap. The structural face-filter mismatch is materially different.

Par is **not the optimal solution distance** in either implementation. The generator explicitly describes L as an upper bound known from the scramble inverse and states that no optimal solver runs at draw time (`KIT/program/generator/subject/generate.mjs:5`). The saved nominal L and par must therefore remain attached to the official fixtures when reproducing official scoring.

## Quantification from existing calibration

`BOT/evidence/stage3-benchmark.txt:1` reports average length 17.745, average gap 2.775, and 774.27 points. `/tmp/rubik-calibration.json` contains 200 records with exactly those aggregate results before rounding. All 200 saved scramble strings were replayed through the official generator's `Cube` implementation and reproduced their saved facelet strings; this was a lightweight replay, not a search run.

- Nominal L distribution: 16 moves: 73 cases; 17 moves: 60; 18 moves: 67. Mean L = 16.970, mean par = 14.970.
- **182/200 scrambles (91%)** contain at least one transition forbidden by the official generator. There are 367 such adjacent transitions: D→U 136, L→R 95, B→F 136.
- A purely algebraic reduction that swaps reversed opposite faces and combines consecutive turns of the same face shortens **90/200 scrambles (45%)**, by 185 moves total. This uses only commutation and turn addition modulo four, not an optimal solver.
- Reduction histogram (moves removed: number of cases): 0:110, 1:34, 2:31, 3:17, 4:3, 5:4, 6:1. Mean reduced scramble length = 16.045, versus nominal 16.970.
- Illustrative sensitivity only: keeping the saved solver lengths and replacing each synthetic par with `(algebraically reduced scramble length - 2)` lowers its mean score to **715.9720992024609**, a decrease of 58.3026031265874 points. This is **not an official regrade or a causal decomposition**: the official generator samples different cubes and retains its own nominal L. It demonstrates how redundant scramble moves can inflate this particular synthetic estimate.

The practice mixture of L values is 16:3, 17:4, 18:3 (mean L 17, par 15). Reweighting the synthetic mean scores within each par group to this practice mixture gives **773.7655536350244**, only 0.5091486940239 points below its original mean. Thus the marginal mixture of 16/17/18-move lengths does not explain most of the observed gap; cube distribution and finite sample differences remain.

## Practice score reconstructed

The official fixture keys are in `KIT/practice/reference/manifest.json:1`. Saved solutions in `/tmp/rubik-final-practice-a/<id>/solution.txt` and `/tmp/rubik-final-practice-b/<id>/solution.txt` match byte for byte. Each practice input matches its reference cube. Replaying these saved answers through the official `points()` checker produced solved verdicts for all ten and the following values:

| Instance | L | Par | Answer moves | Points × 1000, rounded | Server |
| --- | ---: | ---: | ---: | ---: | ---: |
| i001 | 18 | 16 | 21 | 664399 | 664399 |
| i002 | 16 | 14 | 20 | 592000 | 592000 |
| i003 | 17 | 15 | 20 | 650000 | 650000 |
| i004 | 16 | 14 | 20 | 592000 | 592000 |
| i005 | 18 | 16 | 19 | 767313 | 767313 |
| i006 | 16 | 14 | 19 | 634349 | 634349 |
| i007 | 18 | 16 | 20 | 712000 | 712000 |
| i008 | 17 | 15 | 19 | 698615 | 698615 |
| i009 | 17 | 15 | 20 | 650000 | 650000 |
| i010 | 17 | 15 | 16 | 903125 | 903125 |

Mean answer length = **19.400**, mean par = **15.000**, mean gap = **4.400**. The synthetic mean answer is 1.655 moves shorter despite nearly equal mean par. Exact mean practice points = **686.3801101280771**. The scorer scales the mean by 1000 and rounds half up, obtaining **686380** (`KIT/program/scorer/score.ts:135` through `:139`). Aggregate scoring uses unrounded points, not an average of already rounded instance integers.

Server per-instance values and aggregate are at `/tmp/rubik-submission-detail.json:69` through `:83`. All ten match the reconstruction. Its practice dataset identifier at line 109 matches `BOT/evidence/grade-local-final.txt:2`, whose score line 10 also records the identical values. The local evidence records two completed 19-second executions inside the 60-second budget (`BOT/evidence/grade-local-final.txt:9`), so this observed gap does not require a timeout or scoring-formula explanation.

## Limits and next diagnostic action

The evidence proves a scramble-filter mismatch and fully reconstructs the practice score. It does not prove how many points the filter mismatch alone costs on fresh official-generator draws. The saved synthetic results and server run are different samples; no controlled same-seed, same-generator comparison was run in this audit. A future calibration should call the kit's actual `generate()` and RNG (or implement their semantics exactly), carry the emitted key, and use the actual checker. Keep any solver change separate from that benchmark correction so a before/after comparison can isolate the distribution change. No such code changes were made here.
