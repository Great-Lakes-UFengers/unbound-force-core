## ALIGNMENT NOTICE

This file is a pre-alignment draft. It MUST NOT be
implemented as written. Authority:
opsx/upstream-alignment-opencode-v2
(ALN-FR-001..ALN-FR-009) and upstream trackers
#714/#797/#798/#799/#800/#801.
Council-hardened edits are pending replay from the
stash on opsx/opencode-dual-version-support.
Contradictory clauses (--force migration scope,
manual-only canary as CI alternative, the
'latest V2 SDK pin' wording, missing
originating_issue, missing V/VI constitution
assessment) are superseded by the alignment contract.

<!--
  [P] marks tasks eligible for parallel execution.
  Add [P] when a task: (a) touches different files from
  other [P] tasks in the group, (b) has no dependency
  on prior tasks in the group, (c) can safely execute
  without ordering constraints.
  Do NOT add [P] when tasks modify the same file —
  parallel workers will cause merge conflicts.
  Tasks without [P] run sequentially first, then [P]
  tasks run in parallel.
-->

## 1. Plugin dual-runtime port

- [ ] 1.1 Port `invoke-agent` to the dual-runtime pattern: extract runtime-agnostic logic to `.opencode/plugins/invoke-agent/lib/`, keep the V1 path calling it, add the V2 `Plugin.define` default export (`@opencode/plugin`) with `setup(ctx)`; register V2 tools/hooks via the V2 domain APIs; `make plugin-test` green
- [ ] 1.2 [P] Port `review-dispatch` with the same pattern (extract `lib/`, V1 adapters unchanged in behavior, V2 entrypoint registering `ctx.tool.*`/`ctx.event.*`); keep the review verdict/dispatch mapping byte-identical; plugin-test green
- [ ] 1.3 [P] Port `uf-finale` with the same pattern; plugin-test green
- [ ] 1.4 [P] Port `uf-workflow` with the same pattern (largest surface — apply the lib extraction mechanically, SDK seams only); plugin-test green; no change to checkpoint/tool names or gate semantics
- [ ] 1.5 Mirror all four ports into `internal/scaffold/assets/opencode/plugins/`; extend the byte-identity sync test to cover `lib/` trees; confirm mirror check passes

## 2. Scaffold version awareness

- [ ] 2.1 Add opencode version detection (`opencode --version` → tolerant parse; `version: unknown` on failure) with unit tests for V1/V2/unparseable/missing cases
- [ ] 2.2 Make managed plugin registration version-aware in `configurePluginEntries`/`configureOpencodeJSON`: V1 → `plugin` (string paths, unchanged output), V2 → `plugins`; on V2 `--force` re-init, migrate stale managed entries from `plugin` into `plugins` preserving user entries verbatim and in order; re-init idempotent per version (zero diff) — Go tests for every branch
- [ ] 2.3 Stamp version-appropriate plugin SDK dependency(s) in the scaffolded `.opencode/package.json` (both copies in lockstep): V1 → `@opencode-ai/plugin` pinned (today's `1.19.0`); V2 → `@opencode/plugin` pinned; unknown → both; update scaffold tests and the `assets/opencode/package.json` mirror
- [ ] 2.4 Decide and implement `plugin_activation.go` behavior on V2 (activation probe must load the plugin through the detected runtime or report "activation unverified on V2"); tests cover both paths

## 3. Doctor version awareness

- [ ] 3.1 Add the opencode version detection check section to `uf doctor` (detected version report; missing binary = fail with install hint; unparseable = warning with raw output) + Go tests
- [ ] 3.2 Add per-version scaffold expectation checks: V1 → `plugin` key + `@opencode-ai/plugin` pin present; V2 → `plugins` key + `@opencode/plugin` pin present + stale V1 `plugin` array reported as migration candidate (warning naming `uf init --force`); SDK/lockfile mismatch = fail with exact pin + Go tests
- [ ] 3.3 Print the supported-window footer (OpenCode 1.x ≥ 1.18.29 and 2.x) in the opencode section; snapshot/format test for the section

## 4. Documentation

- [ ] 4.1 Update README.md / QUICKSTART.md / AGENTS.md: supported window, V1→V2 pointer (file-based configs carry over; plugins need the dual packages), detection behavior, and the "v1 left in place until V2 verified" guidance
- [ ] 4.2 CHANGELOG entry for the dual-runtime release (unreleased section): what changes for V1 users (nothing), V2 users (working toolchain), and unknown-version users (both SDKs)
- [ ] 4.3 [P] Update `docs/` scaffold documentation with the version-matrix table and the migration note for existing V1 installs; keep doc links verified

## 5. Verification

- [ ] 5.1 Run `make plugin-test` and `make check`; both green on the implementing machine; CI `plugin-test` (and doctor) gain a V1/V2 matrix axis or a documented manual canary
- [ ] 5.2 Constitution alignment verification: confirm (not just cite) that each of the four principles still holds — artifact-based outputs unchanged, plugins work standalone, doctor/plan output stays machine-parseable with provenance, and both runtimes are testable without external services; record the PASS checklist in the PR description
- [ ] 5.3 Canary end-to-end: scaffold a scratch project on an opencode-1.x install and one on an opencode-2.x install; `uf doctor` reports green/expected-warnings on both; scaffolded plugins execute one real tool each on both runtimes
- [ ] 5.4 Byte-mirror final check on this repo itself plus `uf doctor .` — expect a clean or documented-warning report; fix any drift it surfaces
- [ ] 5.5 Review gate: run `/uf.review-council` on the full diff; address CRITICAL/HIGH before merge; record verdicts in the PR
