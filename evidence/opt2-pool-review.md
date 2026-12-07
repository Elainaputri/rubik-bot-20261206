# Global node-pool review

Reviewed `/root/makefun/rubik-bot/main.ts` uncommitted source, SHA-256 `9a20dceed70c3c0b64d897715a7bfe037b3ca0cbd38e0022778fd4d0d5a09ae7`, against `git show a1b59b3:main.ts`. Focus: `createSearch` (734–756), `advanceSearch` (757–782), `solveBatch` (789–832), and unchanged `searchView` (657–725). No solver edits, table initialization, real cube searches, Docker runs, publication, or submission. Cheap extracted-function/iterator-stub checks only. Parent calibration is not duplicated here.

## Findings requiring attention

### 1. The declared global budget is soft, not a strict cap

`advanceSearch` checks its allowance only before calling `iterator.next()` (760, 768). A real search view can then visit up to 4,096 nodes before yielding. Consequently the last call may exceed its allowance by 4,095 nodes, and `solveBatch` can return `batchNodes > batchBudget`. Charging each actual return to `spent` correctly prevents these overruns from accumulating into one extra slice per cube: for finite nonnegative integer inputs and these generators, the reported global excess is at most 4,095 nodes overall.

Cheap reproduction using the actual extracted `advanceSearch` function, with one iterator that increments `shared.nodes` by 4,096 on each `next()`:

```json
{"requested":1,"used":4096,"overshoot":4095,"done":false}
```

This is a concrete accounting-contract issue if `batchBudget` is intended as a hard cap; it is a small bounded caveat if explicitly accepted as a soft slice budget. Do not assert `batchNodes <= batchBudget` without changing the stopping mechanism. An allowance rounded down to a slice is not sufficient by itself to establish exact accounting because each view can have a different partial-slice position after candidate yields.

Separately, pre-existing `solve` increments `spent` before checking `spent > nodes` and reports `Math.min(spent, nodes)` (phase1/phase2, 502–576). Each exhausted initial/fallback call therefore executes one extra attempted node-entry check absent from its reported count. At most two such unreported checks per cube here. This does not change output determinism, but reported counts are not a literal count of all function entries or all CPU work.

### 2. The promised 6M optimization coverage is not guaranteed after rescue work

The comment at 806 says the six-view 6M-node coverage is preserved before top-ups. Startup only reserves `5M * remainingCubes` (797), so rescue work can consume everything beyond the remaining startup allocations. The optimization pass at 807–810 can give later cubes zero nodes, or omit optimization for every cube.

Cheap reproduction using the actual extracted `solveBatch` and controlled startup stubs for a two-cube batch (36M pool):

- Cube 0 receives 5M initial plus 26M fallback, all consumed; it obtains a verified backup at the end.
- Cube 1 receives 5M initial plus zero fallback, consumed; it obtains a verified backup.
- The pool is exhausted at 36M. Neither cube receives any optimization nodes.

The stub run returned `optimizationNodes: 0` for both states and `batchNodes: 36000000`. This proves the scheduling case, not the occurrence of a real cube requiring these costs. If baseline coverage is a requirement, reserve optimization as well as startup, or explicitly define rescue as overriding that requirement. The simpler pool currently favors earlier sorted IDs for expensive rescue, which is deterministic but can materially alter quality and robustness for later IDs.

### 3. Initial/fallback failure now aborts before alternative views can rescue it

`createSearch` performs fallback immediately after initial failure, then constructs the views. `solveBatch` throws at 803 if both fail. It never runs the six views in this case. Baseline `a1b59b3` tried the six views before invoking its fallback, so an orientation/inverse rescue that previously succeeded can now be excluded entirely. For a one-cube batch the fallback is capped at 13M rather than the old 50M; later cubes in a larger batch can receive zero fallback after early rescue spending.

This is a concrete changed failure path and reduced recovery coverage, not a demonstrated real-fixture failure. Every legal cube may still succeed on the intended distribution; current source inspection cannot establish that. Fault injection should specifically cover initial failure + fallback failure + a viable alternative view. If robustness requires preserving that old recovery path, the current early throw is incompatible with it. The single-cube `solveOptimized` wrapper also now runs fallback before the optimization views, potentially spending 50M before the former 6M rescue stage.

## Deterministic correctness observations

- No clock, timer, random draw, environment-dependent timing decision, or asynchronous interleaving occurs in `searchView`, `createSearch`, `advanceSearch`, `solveOptimized`, or `solveBatch`. The production input/output tail also has no clock use. Benchmark-only `process.hrtime.bigint()` and development harness `performance.now()` are separate from production decision paths. Keep any 48-second watchdog outside the solver, as in `tools/docker_verify.py`.
- Production IDs use default `.sort()` and remain aligned with `cubes` and returned states. This is a stable lexical order, including lexical ordering of numeric-looking IDs. Equal scheduler priorities retain the first state in that order because the comparison uses strict `>`.
- `cursor` persists across `advanceSearch` calls and advances when a view is selected. A top-up resumes the next view rather than accidentally restarting the first view. For ordinary successful startup cases, the first 6M optimization pass follows the previous round-robin sequence, modulo the same final slice overrun.
- `shared.length` decreases only after verification of a strictly shorter mapped candidate; the backup is also verified. Mapping failures cannot replace the current best. Final batch output receives another verification.
- Both null-yield sites in unchanged `searchView` recheck the shared bound immediately after resume. The phase-1 outer/inner loops and phase-2 depth loops also recheck it. A bound tightened by another view can make a suspended branch useless, but the resumed branch exits rather than accepting an obsolete-length result. Candidate-yield resume unconditionally leaves that phase-2 branch, which was already the baseline behavior. No new shared-bound resume bug found.
- The maximum of the phase-1 lower bounds over rotated/inverted views is still a valid lower bound on full solution length: each heuristic is admissible and those transformations preserve move length. Matching it permits termination. Exhausting these bounded searches alone should not be described as proving unrestricted optimality; budget exhaustion certainly does not.

## Integer priority and termination

`weight * selectedStale > selectedWeight * stale` compares `weight/stale` without division. `stale = 2097152 + shared.nodes - lastImprovement` remains positive because improvements record the current monotonically increasing node count. With a verified batch backup of at most 30 moves, weight is 1–16. JavaScript multiplication here uses Numbers, not signed 32-bit arithmetic: exceeding 2^31 is harmless. A ten-cube 180M pool keeps products below roughly 2.914 billion, far below 2^53; all priority products are exact integers. Extremely large arbitrary input counts would eventually need safe-integer guards, but this is not a practical ten-cube concern.

For these real generators, each `next()` either advances a finite search, yields a candidate, yields after node work, or finishes. The scheduler's per-call loop keeps going through zero-node completion/candidate events. If all views are done, it marks `state.done` and exits even with zero nodes consumed; a cheap stub check returned `{allDoneUsed:0, allDone:true}`. Reaching the lower bound also marks done. Thus the top-up loop cannot spin forever on exhausted valid states. Completion may be discovered on a later call if the allowance was reached exactly at the last yield, which is harmless. This reasoning assumes finite nonnegative budgets and legal cube inputs, as supplied by production; `advanceSearch` is not hardened as a general public API for NaN/Infinity/negative values.

## Resource and validation caveats

The pool bounds counted search work, not wall time. Table building, coordinate conversion, remapping, verification, scanning all states, reading all inputs, and writing all outputs are outside the node count. Search throughput varies with phase mix and candidate frequency. Only an actual cold production-path run under the 1-CPU/512-MB envelope establishes margin against the 60-second whole-batch limit. An external 48-second watchdog is appropriate validation and does not violate the no-clock production requirement.

Unlike the old per-cube loop, production retains all cube states and six suspended generators per cube, then writes answers only after the whole batch succeeds. This adds O(number of cubes) live search state and means one late failure prevents writing any new answers. For the expected ten cubes, typed stacks are modest relative to shared pruning/move tables; no memory-limit claim was measured by this review. A watchdog kill before `solveBatch` returns likewise leaves no new solutions from this execution.

`--benchOpt200` and `--robust500` call `solveOptimized`, not `solveBatch`. They cannot validate the new production allocation, batch recovery, order dependence, or cold whole-batch runtime. `tools/evaluate.mjs` must be called with its explicit `batch` mode to exercise the pool; its averaged per-cube seconds are a batch-cost allocation, not individual solver runtimes. Check the output `mode` and matching source SHA, then validate actual production CLI execution independently.

## Focused test needs for the parent

1. On the same immutable source and fixture batch, run the actual production CLI twice under the external watchdog and compare output bytes. Use the kit's independent checker for every answer. Record cold total time including tables and container startup.
2. Exercise `advanceSearch` at allowances 0, 1, 4,095, 4,096, and near the final pool remainder. Assert the documented soft cap (`spent <= budget + 4095`), accurate sum of per-state reported nodes, preserved cursor, and no reset when a cube is revisited.
3. Suspend one real view at each null-yield site, tighten `shared.length` from another view, and resume. Also tighten while a candidate yield is suspended. Verify retained solutions, no stale-bound acceptance, and eventual done. This can use targeted instrumentation on a separate validation copy without changing production.
4. Fault-inject startup and fallback success/failure with controlled counts: verify no negative allowance, reserve behavior, exact early-abort semantics, skipped optimization after rescue, and behavior when a different view could have supplied a rescue. Decide whether those paths meet the intended robustness contract.
5. Cover empty batch, solved cube (zero-move solution), all views exhausted, equal-priority states, and reordered input IDs. Identical ordered inputs must produce identical bytes; different batches/orders may intentionally allocate work differently.
6. Calibrate batch mode on official-generator fixtures and a held-out set. Preserve the declared budget/coverage semantics in the evidence instead of interpreting single-cube robustness or old benchmark timing as a production-pool pass.

No new invalid-solution or shared-bound-resumption defect was found. The concrete concerns are soft-cap reporting, the unconditional baseline-coverage claim despite rescue consumption, and the newly excluded rescue paths. No real-cube search was run to estimate their frequency.
