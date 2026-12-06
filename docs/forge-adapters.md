# Forge and Tracker Adapters (fork-local)

This branch carries the GitLab and Jira adapter implementations
from the `gitlab-jira-adapters` OpenSpec change — review step 3
of RFC #1325. It runs on a fork-local scaffold of the adapter
interfaces until the upstream step-2 change (ForgeAdapter /
TrackerAdapter interfaces, GitHub re-base, shared error table)
lands; when it does, the scaffold files below are replaced, and
the parity fixtures become its acceptance test.

## Layout

| File | Role |
|------|------|
| `.opencode/lib/forge-adapter-types.ts` | FORK-LOCAL SCAFFOLD: normalized types, adapter interfaces, `CliRunner` seam |
| `.opencode/lib/forge-error.ts` | FORK-LOCAL SCAFFOLD: forge-neutral failure table (gh/glab/jira signal mappings) |
| `.opencode/lib/gitlab-adapter.ts` | glab forge + tracker adapters, `GITLAB_COVERAGE` checklist |
| `.opencode/lib/jira-adapter.ts` | jira tracker adapter, `JIRA_COVERAGE` checklist |
| `.opencode/test/forge-error.test.ts` | signal-mapping parity rows (gh pinned against `classifyGhFailure`) |
| `.opencode/test/gitlab-adapter.test.ts` | glab adapter suite + github-parity harness |
| `.opencode/test/jira-adapter.test.ts` | jira adapter suite |
| `.opencode/test/fixtures/forge-adapters/` | sanitized recorded transcripts (`gitlab.example.com`) |

## Host setup

GitLab (self-hosted or gitlab.com):

```bash
glab auth login --hostname gitlab.example.com
```

Jira (go-jira CLI): the adapter drives `jira issue view` /
`jira issue comment list` / `jira issue create` with `--json`
output. The exact output flags are pinned by the fixtures —
confirm them against your installed CLI and adjust the
invocations, not the normalized shapes.

The adapters never invent host configuration: an
unauthenticated or missing CLI fails closed with an actionable
message (code `auth_failed` or `cli_not_found`, never
retryable).

## Testing

```bash
make plugin-test
```

The suites replay recorded transcripts through the injected
`CliRunner` — fully offline, no GitLab/Jira instance required.
To capture fresh transcripts from the enterprise prototype,
record `glab api` stdout/stderr/exit codes per invocation,
sanitize the host to `gitlab.example.com`, and extend
`transcripts.json`.

## Coverage checklists

`GITLAB_COVERAGE` and `JIRA_COVERAGE` (exported from the
adapter modules) map the RFC #1325 verb table to
implementation status. Jira lists `issue_add_labels` as
unimplemented with the limitation named; everything else is
implemented.
