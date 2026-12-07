# Independent bounded scheduler review

Scope: main.ts lines 657–778, one source read, no edits. Reviewer returned a substantive result; the earlier broader audit timed out and is not counted as passed.

No concrete scheduler correctness bug was found in the reviewed range. Both node-slice yield sites recheck the shared solution-length bound on resume. Backtracking resets child frames. Initial, remapped, and fallback candidates are verified before acceptance. No clock affects scheduler decisions.

The optimization node limit is soft by at most one slice (4,095 extra nodes); initial, optimization and fallback budgets are separate. Worst-case search can therefore approach 61 million nodes, rather than six million total. Fallback runs only if no verified best exists; it is a recovery path rather than an additional quality search. Budget exhaustion provides no optimality proof.

Limitations: this review did not independently validate cubie conversion, move relabeling helpers, orientation definitions, move-list tables, pruning tables or the verifier. Separate simulator, orientation, fault-injection and kit-checker tests provide empirical coverage for those paths. No claim of completeness over all legal cube states follows from this review.
