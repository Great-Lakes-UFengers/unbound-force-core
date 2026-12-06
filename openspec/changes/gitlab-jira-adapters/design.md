## Context

Review feedback on RFC #1325 / PR #1326 (jflowers) accepted the
GitLab mapping but redirected the architecture, with an explicit
division of labor:

- **Step 1 (elsewhere):** extract the remaining `gh` calls from
  command prose into tools. Partially landed (#745 for
  `/uf.unleash`, #711 for `/uf.finale`); remaining debt is
  tracked in #664 and #671.
- **Step 2 (elsewhere):** introduce the `ForgeAdapter` and
  `TrackerAdapter` interfaces behind the existing injected-runner
  seams, re-base the GitHub tools onto them with zero behavior
  change, generalize the error classes to a shared forge-neutral
  table, and add two-axis backend selection.
- **Step 3 (this change):** port the #1326 GitLab mappings into
  a `glab` adapter, add a Jira tracker, and test both with
  recorded fixtures through the existing dependency injection.

Relevant facts carried over from the #1326 prototype: it ran
daily against a self-hosted enterprise GitLab across nine
repositories — triage with labels and comments on real issues,
council reviews posted to real merge requests, and a full fix-ci
loop — so the GitLab mapping is proven; only the packaging was
rejected.

Constitution alignment is as stated in the proposal: all six
principles PASS.

## Goals / Non-Goals

### Goals

- Every landed `ForgeAdapter`/`TrackerAdapter` operation
  implemented for gitlab, or explicitly listed as unimplemented
  in the coverage checklist derived from the RFC verb table
- A Jira tracker with `Resolves KEY-N` closing keys and
  actionable auth failures
- glab and jira failure signals mapped onto the shared
  forge-neutral table
- Sanitized recorded-fixture replay for every implemented
  operation, with github-parity assertions where semantics align
- Zero changes to the interfaces, the GitHub adapters, or any
  command — gaps feed back to the interfaces change as issues

### Non-Goals

- The adapter interfaces, the GitHub re-base, the shared error
  table, and backend selection (steps 1-2, separate change)
- Porting the six `/uf.*` commands onto the adapters (follow-up
  changes, one command per change)
- Forgejo/Bitbucket backends
- Changing command semantics, confirmation gates, or artifact
  schemas
- Distributing `glab`/`jira` CLIs via `uf setup`
  `tool_methods` (follow-up; adapters fail closed with an
  actionable message when the CLI is missing)
- Running outside OpenCode: plugins do not carry to other
  harnesses, accepted per review

## Decisions

### D1: Implement to the landed contract, with fork-local
scaffolding

This change implements the interfaces as landed by the step-2
change and makes no interface modifications upstream. If a GitLab
or Jira behavior cannot be expressed cleanly, the gap is filed
against the interfaces change rather than patched locally — the
adapter lists the operation as unimplemented until the interface
catches up. Rationale: the interface shape is the part worth
converging on centrally; forking it per adapter recreates the
dialect problem the review rejected.

**Fork-local exception (added during apply):** while step 2 has
not landed upstream, this branch carries a minimal scaffolding of
the interfaces — normalized types, `ForgeAdapter`/
`TrackerAdapter` shapes, the `CliRunner` seam, and a thin
forge-neutral classification — in `.opencode/lib/`, marked
`FORK-LOCAL SCAFFOLD` in each header. The scaffolding exists only
so the adapters compile and the fixture suite runs for dogfooding
on this fork; it is replaced, not reconciled by hand, when the
step-2 change lands. The parity fixtures double as the acceptance
test for the eventual upstream interfaces: a landed github
adapter must normalize the github transcripts to the same objects
this branch's gitlab adapter produces.

### D2: The verb table is the coverage checklist

The RFC #1325 verb table (issue_get, issue_notes,
issue_add_labels, issue_create_child, mr_get, mr_diff, mr_note,
pipeline_latest, job_trace, mr_rebase, mr_merge, job_retry) is
the checklist of what the glab adapter must cover. The hard-won
API knowledge baked into the #1326 skill migrates into adapter
code and fixtures: URL-encoded `%2F` project paths, self-hosted
host configuration via `glab auth login --hostname`, notes
pagination shapes, and `job_retry` returning 403 for pending
jobs with cancel-then-retry as the remedy.

### D3: Recorded-fixture replay and parity

Both adapters take the injected CLI runner landed by the
interfaces change. Tests replay recorded CLI transcripts (stdout
JSON, stderr, exit codes) — captured from the nine-repository
enterprise prototype and sanitized to `gitlab.example.com` —
through the injection seam. Where github and gitlab semantics
align, parity fixtures assert the two adapters normalize
semantically identical transcripts to identical objects. This
answers RFC open question 4 for the GitLab side without standing
up a GitLab container.

### D4: Sequencing and disposition of #1326

This change depends on the interfaces change (steps 1-2)
landing first; it cannot merge before it. When it lands, PR
#1326 closes as superseded — its four files (the
`gitlab-forge-backend` skill and the three `/gl.*` command
twins) are withdrawn in favor of the adapters, with the verb
table and API knowledge preserved per D2. Command ports follow
one-per-change per the RFC migration plan.
