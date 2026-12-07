# Deterministic Rubik's Cube solver

A standalone 3×3 solver for the [make.fun Rubik's Cube solver bounty](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206). It uses a two-phase cubie search over three orientations and their inverses, verifies every candidate, and builds its pruning tables at startup. Only Node built-in modules are imported.

```sh
node main.ts
```

Node 22 runs one process for the sorted `/input/<id>/cube.txt` directories and writes `/output/<id>/solution.txt`.

The `opt2` branch starts directly from submitted commit `a1b59b3`. Its frozen solver is commit `dd76a4a`, with a deterministic pool of 200 million nodes for ten cubes, including initial searches and recovery. A final search slice can exceed the pool by at most 4,095 nodes. Search decisions do not depend on time.

The submitted version scored **686380 on server practice**, answered 10/10, and was reported prize eligible. The optimized version scores **700906 on official local Docker practice**, with two executions in **30.678 / 31.110 seconds** and a reproduced L1 regrade. It has not been resubmitted; these results do not establish a new server score or final prize result.

On exact kit-generated samples, the pool raises mean points per cube from **716.0402 to 734.4975** on 200 calibration cubes and **710.5452 to 727.1431** on 100 holdout cubes. No solution becomes longer on those 300 paired inputs. Against uniform allocation, all 50 tested lengths tie; the sample shows no adaptive-allocation advantage. The older synthetic estimate of 774.27 used a biased scramble filter and must not be used as an official projection.

Two cold production Docker practice runs produce byte-identical answers in **29.10 / 29.34 seconds**. Three cold stress runs finish in **29.34–29.84 seconds**, below the 35-second local target, including startup and table construction. These measurements are sample evidence, not a guarantee for every legal state or host.

See [NOTES.md](NOTES.md) for budgets, scoring, evidence, reproduction and limitations. Licensed under the MIT License; see [LICENSE](LICENSE) and [NOTICE](NOTICE).
