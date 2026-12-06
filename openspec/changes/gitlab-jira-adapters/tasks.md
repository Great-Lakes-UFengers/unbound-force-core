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

## 1. GitLab Forge Adapter (glab)

- [x] 1.1 Implement project and host resolution: `origin` remote
  → URL-encoded (`%2F`) project path, self-hosted host support
  via `glab auth login --hostname`, fail closed on unresolvable
  remotes. (gitlab-adapters FR-002)
- [x] 1.2 Implement merge-request reads: get, diff, review
  threads (notes pagination merged, thread resolution state
  mapped), checks (pipelines → jobs), and failed-run logs (job
  traces), returning the landed normalized objects.
  (gitlab-adapters FR-001, FR-003)
- [x] 1.3 Implement gated mutations: note, rebase, merge, and
  `jobRetry` with the 403-on-pending cancel-then-retry path.
  (gitlab-adapters FR-004)

## 2. GitLab Tracker Adapter (glab)

- [x] 2.1 Implement `issueGet`, `issueNotes` (paginated),
  `issueAddLabels`, `issueCreateChild`, and `closingKey`
  rendering `Closes #N`. (gitlab-adapters FR-001, FR-005)

## 3. Jira Tracker Adapter

- [x] 3.1 Implement `issueGet`, `issueNotes`, child creation,
  and label mutations where Jira supports them; list
  Jira-inexpressible operations as unimplemented with the
  limitation named. (jira-tracker FR-001)
- [x] 3.2 Implement `closingKey` rendering `Resolves KEY-N` and
  auth detection that fails closed with an actionable message.
  (jira-tracker FR-002, FR-003)

## 4. Failure Signal Mappings

- [x] 4.1 Map glab failure signals (exit 1-with-stderr, spawn
  codes, timeout text) onto the shared forge-neutral table
  landed by the interfaces change; stderr text outranks exit
  codes. (gitlab-adapters FR-006)
- [x] 4.2 Map jira failure signals onto the same table.
  (jira-tracker FR-004)

## 5. Fixtures and Parity

- [x] 5.1 [P] Record and sanitize the enterprise gitlab
  transcripts (nine-repository prototype) for every implemented
  operation; replay them through the injected runner.
  (gitlab-adapters FR-007)
- [x] 5.2 [P] Parity fixtures: semantically identical github and
  gitlab transcripts MUST normalize to identical objects.
  (gitlab-adapters FR-007)
- [x] 5.3 [P] Jira fixtures for issue operations, closing keys,
  and failure signals. (jira-tracker FR-001 through FR-004)

## 6. Supersede #1326

- [ ] 6.1 Close PR #1326 as superseded after confirming the
  verb table and API knowledge have migrated (coverage checklist
  plus adapter code and fixtures). (design D2, D4) — DEFERRED:
  kept open until the fork branch has been dogfooded; the
  upstream PR must not be updated before then.
- [x] 6.2 Document self-hosted host setup (`glab auth login
  --hostname`, jira CLI configuration) in the adapter docs;
  update CHANGELOG.

## 7. Verification

- [x] 7.1 Verify constitution alignment per proposal: run the
  fixture suite with no network access (Principle IV), confirm
  every adapter failure carries a shared-table code (Principle
  III), confirm the coverage checklist is complete (Principles
  I/II), and confirm no command or skill text instructs direct
  `glab`/`jira` forge calls (Determinism gate, Principle VI).
  Verified: full plugin suite 79 files / 2779 tests green,
  offline transcript replay only.
- [x] 7.2 Confirm no interface changes were needed; file any
  gaps against the interfaces change instead of patching locally
  (design D1). No gaps beyond the documented fork-local scaffold
  (design D1, fork-local exception): the scaffold files are the
  single reconciliation point when step 2 lands.
