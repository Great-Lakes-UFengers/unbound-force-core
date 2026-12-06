## ADDED Requirements

### Requirement: Jira Tracker Operations

FR-001. The `jira` tracker MUST implement the landed
`TrackerAdapter` operations for issue reads, notes, child-issue
creation, and label mutations where Jira supports them,
returning normalized `Issue` and `IssueComment` objects.
Operations Jira cannot express MUST be listed as unimplemented
in the coverage checklist with the limitation named.

#### Scenario: Fetch a Jira issue with comments
- **GIVEN** a recorded jira transcript for issue `KEY-1` with
  three comments
- **WHEN** `issueGet` and `issueNotes` are invoked
- **THEN** the tracker returns a normalized `Issue` and
  normalized comments with author, body, and created date

#### Scenario: Jira-inexpressible operation
- **GIVEN** an operation the Jira API cannot express
- **WHEN** it is invoked on the `jira` tracker
- **THEN** the tool fails with a message naming the operation and
  the Jira limitation, and the coverage checklist lists it as
  unimplemented

### Requirement: Jira Closing Keys

FR-002. The `jira` tracker's `closingKey` MUST render a
`Resolves KEY-N` style reference. Consumers MUST obtain the
close-link text from the tracker instead of hardcoding `Closes
#N`.

#### Scenario: Finale on a Jira-tracked repository
- **GIVEN** `.uf/config.yaml` sets `tracker: jira` on a
  GitLab-hosted repository
- **WHEN** `/uf.finale` writes the merge request description
- **THEN** the close-link text is the `jira` tracker's rendering
  for the referenced key, not `Closes #N`

### Requirement: Auth Failures Are Actionable

FR-003. The `jira` tracker MUST detect missing or expired CLI
authentication and fail closed with an actionable message naming
the remediation.

#### Scenario: Jira CLI not authenticated
- **GIVEN** the jira CLI is installed but unauthenticated
- **WHEN** `issueGet` is invoked
- **THEN** the tool fails with `auth_failed`, not retryable, and
  the message names the login command

### Requirement: jira Failure Signals on the Shared Table

FR-004. The `jira` tracker MUST map its CLI failure signals onto
the shared forge-neutral decision table landed by the interfaces
change, pinned by fixture replay.

#### Scenario: Signal mapping pinned
- **GIVEN** a recorded jira failure transcript
- **WHEN** its mapping is added to the `jira` tracker
- **THEN** the fixture suite asserts its classification and
  retryability against the shared table in the same test run
