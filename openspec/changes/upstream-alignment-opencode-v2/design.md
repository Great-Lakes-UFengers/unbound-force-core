## Context

The org has a standing OpenCode v2 migration tracked under
#797 (umbrella), with #714 (Phase 1 core plugin port,
technical reference, VALID triage) and #801 (Phase 2 scaffold
version-gated dual-emission + v2 installer paths). Phase 0
(#798 spike, #799 strategic spec) has NOT landed. The local
`opsx/opencode-dual-version-support` branch proposed a
self-contained OpenSpec tactical change for the same ground,
hardened through four review-council iterations, and its
artifacts live on that branch (uncommitted).

Constitution alignment inherited from the proposal:
I — PASS (artifact-based handoff);
II — PASS (dual entry additive, independence retained);
III — PASS (machine-parseable contracts kept);
IV — PASS (isolated fixtures both runtimes);
V — PASS (pin governance strengthened);
VI — PASS (sequencing deterministic).

The stashed edits (`git stash` on
`opsx/opencode-dual-version-support`) hold the four rounds of
review fixes; they must be replayed/applied into the aligned
change during implementation, not reinvented.

## Goals / Non-Goals

### Goals
- One aligned implementation vehicle (the
  `opencode-dual-version-support` change) that satisfies
  #714 + #801 without forking the upstream spec.
- Upstream sequencing honored: Phase 0 (#798/#799) is a
  precondition; implementation holds until it lands.
- The hardening decisions from local council review are
  fed back to #799, preserving them instead of discarding
  or silently diverging.
- Pin governance and CI gating match upstream — no local-only
  weakening.

### Non-Goals
- Implementing the plugin port in THIS change (artifacts only,
  plus the one code artifact: `scripts/check-v2-preflight`
  and its tests — task 0.1).
- Editing upstream issue states (this change links/threads,
  it does not operate the tracker).
- Replacing the #799 strategic spec with this change.
- Shipping the in-place `opencode.json` migration
  (deferred or dropped; #801's version-gated emission is the
  upstream base).

## Decisions

1. **Alignment as a delta, not a rewrite.** This change
   carries only the alignment specification
   (`specs/migration-alignment/spec.md`); the aligned content
   lands in
   `openspec/changes/opencode-dual-version-support/` during
   implementation, replaying the stashed edits onto that
   branch. Rewriting the in-flight change wholesale here
   would duplicate state and immediately diverge again.
2. **Sequencing gate.** Implementation is blocked until
   #798 + #799 close upstream, and until the #800 v2 CI
   leg is merged and green — or a recorded human decision
   (a decision id in the human-decision record at
   `.uf/progress/<branch>/human-decisions.json`,
   referenced by check (b)'s waiver argument) waives it —
   the waiver is valid ONLY as a recorded human decision id
   present as a KEY in the branch-scoped human-decision
   record; the record MUST parse as JSON (parse failure =
   FAIL); the record MUST be a regular file (no symlink,
   mode ≤0640, owner matches the current user); and the
   matching `answer` MUST contain the literal marker
   `WAIVE #800` (case-insensitive) AND MUST NOT contain any
   negation marker (`no`, `not`, `reject`, `refus`,
   `deny`, `block`, `wait`) — an answer like
   "Rejected: #800 must not be waived" contains the
   substring but is NOT a waiver. Freshness is operator
   responsibility, documented here: the operator supplies
   the decision id deliberately at invocation time.
   Enforcement is fail-closed in
   `scripts/check-v2-preflight` (task 0.1), called from
   exactly tasks 1.1, 1.3, 1.4, 2.0, 2.1, 4.1, 4.2, 6.3,
   6.4, and 6.6 (1.2 reads issue text only and does
   not call the script; 6.1, 6.2, and 6.5 do not call it
   either);
   a failed check is STOP and
   report, never a skipped gate. Additionally the
   aligned artifacts are banner-marked stale in this
   commit until the stash replay lands (task 2.x):
   `.openspec.yaml`, proposal, design, tasks, and the
   three deltas all carry the ALIGNMENT NOTICE header
   pointing at this change as the authority. The stash
   safety risk below is mitigated by snapshotting the
   stash payload to /tmp with mode ≤0600 plus a
   checksum and a backup branch at the stash ref BEFORE
   popping (task 2.0, verified by preflight check (f));
   popping is never attempted without the backup verified.
   Instruction-file budget for the aligned change (DE-004):
   AGENTS.md grows by an estimated ≤10 lines (pin + floor
   references); README/QUICKSTART by ≤30 lines combined;
   the aligned change's PR body states actual vs budget.
   The installed uf (0.24.0, pre-v2) is irrelevant to the
   port; contributors verify under the isolated v2 target
   only (container / ocv2@lap2 per #797 tooling
   environment — never in a v1 HOME).
3. **Tier: stay OpenSpec, record the decision.** The
   umbrella mandates #799 as the strategic artifact of
   record; escalating this tactical change to Speckit now
   would duplicate #799 wholesale. Instead, the aligned
   change's design.md records: OpenSpec tactical vehicle,
   strategic authority = #799, alignment re-checked at
   implementation against whatever #799 says. Escalation
   path remains open if #799 lands incompatible.
4. **The stashed hardening folds upstream.** ALN-FR-009
   enumerates the council-derived decisions (JSONC
   fail-closed, atomic snapshot, managed-set path rule,
   load-resolution tests, round-trip seam test,
   unverified-unless-proven activation, grep-checked AGENTS.md
   acceptance, untrusted-data framing); each becomes an
   upstream #799 input comment during alignment work —
   not silent divergence. If #799 adopts them, local tasks
   cite FR ids; if not, the local scope shrinks to the
   upstream minimum.
5. **Pin strategy deferred to post-spike.** Exact
   `@opencode/plugin` version is resolved at implementation
   time from the #798 spike findings (per #714); the spec
   does not guess a version. `@opencode-ai/plugin` stays
   `1.19.0`.
6. **Scaffold scope = #801, not a migration of existing
   installs.** Version-gated emission + drift tests +
   doctor pin check; the in-place `--force` migration and
   atomic-rewrite hardening remain as inputs to #799 / a
   follow-up — they are strictly additive safety, not the
   upstream base.
7. **CI gate = #800.** The v2 leg is non-blocking at first
   but required before promotion; local matrix mirrors it.
8. **Branch relationship.** This alignment branch was cut
   from `opsx/opencode-dual-version-support`; the in-flight
   branch holds the artifacts to be aligned. The stash is
   popped (not re-applied) onto the in-flight branch as
   part of implementation step A.

## Risks / Trade-offs

- **Two-change dependency**: alignment artifacts are
  meaningless without the in-flight change; mitigated by
  explicit branch relationship + implementation step A +
  the ALIGNMENT NOTICE banners carried by the stale
  artifacts in this commit.
- **Stash loss**: the stash is the single unversioned
  copy of the hardening; mitigated by task 2.0's payload
  snapshot to /tmp plus a `stash-backup-` branch at the
  ref before the pop; never pop without the backup.
- **Upstream may contradict local council findings** (e.g.
  migration semantics, JSONC handling): mitigated by
  ALN-FR-009's "#799 wins" clause; local artifacts amended,
  no silent divergence.
- **Staleness**: #798/#799 may restructure the port
  entirely; mitigated by treating the aligned change as a
  carrier, not an authority; worst case it is archived
  and its content upstreamed wholesale.
- **Stash safety**: popping the stash restores four
  council iterations of edits; conflict with any new
  in-flight edits must be resolved deliberately, never
  with `git checkout --` on the artifact files.
- **Gate scope creep**: alignment tasks could grow into a
  second migration spec; mitigated by the artifact-of-record
  rule (#799) and minimal-scope tasks.
