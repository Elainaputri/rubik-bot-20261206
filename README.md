# Deterministic Rubik's Cube solver

A standalone 3×3 solver built for the [make.fun Rubik's Cube solver bounty](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206).

The solver uses a two-phase cubie search with six resumable searches over three orientations and their inverses. Search order and node budgets are fixed. Every candidate is replayed and verified before it can be written as an answer.

Run with Node 22:

```sh
node main.ts
```

The program reads `/input/<id>/cube.txt` for each sorted input directory and writes `/output/<id>/solution.txt`. It uses only Node built-in modules and builds its pruning tables at startup.

Local practice grading scored **686380**, answered all ten instances, and reproduced identical outputs. The two Docker executions took **11.220 and 11.394 seconds**. A separate robustness run verified **500/500** seeded random cubes. These are local results; the competition's final scored set is drawn after entries close.

See [NOTES.md](NOTES.md) for the algorithm, budgets, input/output contract, validation evidence and remaining limitations, and [evidence/](evidence/) for the recorded checks.

Licensed under the MIT License; see [LICENSE](LICENSE) and [NOTICE](NOTICE).
