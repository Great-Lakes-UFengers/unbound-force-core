## ADDED Requirements

### Requirement: Complete Coverage of the Adapter Surfaces

FR-001. The `glab` adapter MUST implement every `ForgeAdapter`
and `TrackerAdapter` operation landed by the interfaces change,
or list it explicitly as unimplemented in the coverage checklist
derived from the RFC #1325 verb table. Implemented operations
MUST return the landed normalized objects; raw GitLab JSON MUST
NOT cross the adapter boundary.

#### Scenario: Coverage checklist is complete
- **GIVEN** the coverage checklist derived from the RFC #1325
  verb table (issue_get, issue_notes, issue_add_labels,
  issue_create_child, mr_get, mr_diff, mr_note, pipeline_latest,
  job_trace, mr_rebase, mr_merge, job_retry)
- **WHEN** the checklist is reviewed
- **THEN** every verb is either implemented by the `glab`
  adapter or explicitly listed as unimplemented

#### Scenario: Command runs against a GitLab remote
- **GIVEN** the repository's `origin` points at a GitLab host
  and the landed backend selection resolves the gitlab forge
- **WHEN** a forge command requests review context for a merge
  request
- **THEN** the typed tool returns a normalized object from the
  `glab` adapter without any `glab api` procedure appearing in
  command or skill prose

### Requirement: Project and Host Resolution

FR-002. The `glab` adapter MUST resolve the project from the
`origin` remote using URL-encoded (`%2F`) path segments, and MUST
support self-hosted hosts configured through `glab auth login
--hostname`. An unresolvable remote MUST fail closed with an
actionable message.

#### Scenario: Self-hosted project path
- **GIVEN** `origin` is
  `git@gitlab.example.com:group/sub/repo.git`
- **WHEN** any adapter read is invoked
- **THEN** API calls address `projects/group%2Fsub%2Frepo/...`
  on the configured host

### Requirement: Dialect Mapping Lives in TypeScript

FR-003. Pagination of notes, notes-vs-comments thread grouping,
pipelines-vs-check-runs status mapping, and thread
resolution-state mapping MUST be performed inside the adapter,
not by command prose. Paginated reads MUST return all pages
merged.

#### Scenario: MR notes spanning two pages
- **GIVEN** a recorded gitlab transcript whose MR notes span two
  pages
- **WHEN** `reviewThreads` is invoked
- **THEN** the returned threads contain replies from both pages,
  grouped by thread, ordered oldest-first

### Requirement: Gated Mutations Encode the Pending-Job Behavior

FR-004. Adapter mutations (`changeRequestNote`,
`changeRequestRebase`, `changeRequestMerge`, `jobRetry`) MUST
remain side-effect-explicit operations that calling commands gate
behind human confirmation, unchanged from today's semantics. The
`jobRetry` operation MUST implement the 403-on-pending behavior:
when retry of a pending job returns 403, the adapter MUST cancel
the job and retry it, and report the sequence in the normalized
outcome.

#### Scenario: Retry a pending GitLab job
- **GIVEN** a recorded transcript where `jobs/<id>/retry` returns
  403 for a pending job
- **WHEN** `jobRetry` is invoked for that job
- **THEN** the adapter cancels the job, retries it, and the
  outcome reports both steps

### Requirement: GitLab Closing Keys

FR-005. The `glab` tracker's `closingKey` MUST render `Closes
#N` for issue references. Consumers MUST obtain the close-link
text from the tracker instead of hardcoding it.

#### Scenario: Finale on a GitLab-hosted repository
- **GIVEN** a GitLab-hosted repository with the native tracker
- **WHEN** `/uf.finale` writes the merge request description
- **THEN** the close-link text is the `glab` tracker's
  `closingKey` rendering

### Requirement: glab Failure Signals on the Shared Table

FR-006. The `glab` adapter MUST map its CLI failure signals
(exit codes, stderr text, spawn codes) onto the shared
forge-neutral decision table landed by the interfaces change.
Stderr text MUST outrank exit codes, preserving the established
gh behavior.

#### Scenario: Rate limit on glab
- **GIVEN** a recorded glab transcript exiting 1 with a
  rate-limit stderr line
- **WHEN** the failure is classified
- **THEN** the result is `rate_limited`, retryable

### Requirement: Sanitized Fixtures With GitHub Parity

FR-007. Recorded gitlab transcripts MUST be sanitized of the
enterprise host. Semantically identical github and gitlab
transcripts MUST normalize to identical objects, pinned by
parity fixtures replayed through the injected runner.

#### Scenario: Parity across forges
- **GIVEN** recorded github and gitlab transcripts describing the
  same merge request state (title, author, branches, one
  unresolved thread, one failing check)
- **WHEN** both transcripts are replayed through their adapters
- **THEN** the normalized objects are equal
