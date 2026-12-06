## Why

PR #1326 landed a GitLab backend as a skill (`.opencode/skills/
gitlab-forge-backend`) plus three `/gl.*` command twins. The review
on RFC #1325 accepted the GitLab mapping — it demonstrably works
against a self-hosted enterprise GitLab — but rejected the shape:

1. **Wrong seam.** The forge layer belongs in typed plugin tools
   behind injected runner seams, not in skill prose teaching the
   model which `glab api` call to make, how to encode `%2F`
   paths, and how to paginate — exactly the mechanical
   procedural prose the Determinism gate keeps out when a tool
   is feasible.
2. **Raw shapes leak.** The prototype's verbs mirror the CLIs, so
   raw GitLab JSON would reach commands alongside raw GitHub
   JSON — the model still has to know both dialects, and nothing
   tests the differences.
3. **One axis where there are two.** Forge and tracker are
   separate concerns. A single backend picked from `origin`
   cannot express GitLab merge requests plus Jira tickets, and
   `Closes #N` in `/uf.finale` means nothing for a Jira key.

The review proposed a division of labor. Steps 1 and 2 —
extracting the remaining `gh` calls from command prose into
tools, then introducing the `ForgeAdapter`/`TrackerAdapter`
interfaces with a behavior-preserving GitHub implementation,
forge-neutral error classes, and backend selection — are handled
outside this change (step 1 is partially landed in #745 and
#711, with remaining debt tracked in #664 and #671). Step 3 —
porting the #1326 GitLab mappings into a `glab` adapter and
adding a Jira tracker, tested with recorded fixtures through the
existing dependency injection — is this change.

## What Changes

- Implement the `glab` adapter against the landed
  `ForgeAdapter` and `TrackerAdapter` surfaces: merge-request
  reads (context, diff, threads, checks, failed-run logs),
  gated mutations (note, rebase, merge, job retry), issue
  operations (get, notes, labels, child creation), and
  `closingKey`.
- Implement the `jira` `TrackerAdapter`: issue operations and
  `Resolves KEY-N` closing keys, failing closed on missing or
  expired authentication.
- Port the hard-won API knowledge from the #1326 skill into
  TypeScript: URL-encoded (`%2F`) project paths, self-hosted
  host configuration, notes pagination, and `job_retry`
  403-on-pending with cancel-then-retry.
- Map glab and jira failure signals onto the shared
  forge-neutral decision table landed by the interfaces change.
- Test both adapters by recorded-fixture replay through the
  injected CLI runner — transcripts from the nine-repository
  enterprise prototype, sanitized — with parity fixtures
  asserting github and gitlab adapters normalize identical
  semantics identically.
- Supersede #1326: the PR closes in favor of this change, and
  its verb table becomes the adapter coverage checklist.

## Capabilities

### New Capabilities

- `gitlab-adapters`: The `glab` implementations of the landed
  forge and tracker surfaces — project/host resolution,
  normalized merge-request and issue operations with pagination
  and dialect mapping in TypeScript, gated mutations including
  the pending-job retry path, GitLab closing keys, and glab
  failure-signal mappings, all pinned by sanitized recorded
  fixtures and github-parity assertions.
- `jira-tracker`: The `jira` implementation of the landed
  tracker surface — issue reads, notes, child creation,
  `Resolves KEY-N` closing keys, actionable auth failures, and
  jira failure-signal mappings, with Jira-inexpressible
  operations listed as unimplemented.

### Modified Capabilities

- None. The adapter interfaces, the GitHub re-base, the shared
  error table, and backend selection land in the separate
  interfaces change this one depends on. Porting the six `/uf.*`
  forge commands onto the adapters stays one-command-per-change,
  per the RFC migration plan.

## Constitution Alignment

- **I. Autonomous Collaboration — PASS.** The adapters produce
  machine-parseable normalized objects through the landed
  interfaces; no new hero coupling is introduced.
- **II. Composability First — PASS.** The gitlab and jira
  adapters are independent, optional modules behind the
  interfaces; each is usable alone and neither modifies the
  other or the GitHub implementation.
- **III. Observable Quality — PASS.** Every adapter failure
  carries a code from the shared forge-neutral table, and every
  success returns a normalized object with provenance (forge,
  host, operation).
- **IV. Testability — PASS.** Adapters take an injected CLI
  runner and are tested by recorded-fixture replay in isolation;
  no external service or network access is required to run the
  suite.
- **V. Security by Default — PASS.** No new dependencies (the
  adapters wrap existing authenticated CLIs); fixtures are
  sanitized of the enterprise host; forge-tracker content
  crossing the boundary keeps its untrusted-content treatment.
- **VI. Deterministic Execution — PASS.** The mechanical GitLab
  procedure the #1326 skill encoded as prose moves into tested
  TypeScript tools, freeing model context for judgment work.
