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

## ADDED Requirements

### Requirement: opencode version detection and reporting
`uf doctor` MUST detect and report the installed opencode version
(raw string, normalized version, and source command) as a dedicated
result in its section, with failure modes distinct from "not
installed" (missing binary) and "unparseable" (present but not a
recognized version string).

#### Scenario: Version detected
- **GIVEN** opencode on PATH printing a recognized version
- **WHEN** `uf doctor` runs
- **THEN** a check reports the version (e.g. `opencode 2.1.0`) and the overall section does not fail on version grounds

#### Scenario: Binary missing
- **GIVEN** no opencode on PATH
- **WHEN** `uf doctor` runs
- **THEN** the check fails with an install hint; version detection is not attempted

#### Scenario: Unparseable version
- **GIVEN** opencode on PATH whose `--version` output matches no known pattern
- **WHEN** `uf doctor` runs
- **THEN** the check warns with the raw output included, sanitized (ANSI/control stripped, length-capped to 200 chars, first line only), and a hint to verify the install; it does not fail the section

### Requirement: Version-appropriate config expectations
`uf doctor` MUST validate the scaffolded opencode configuration
against the detected version's expectations and report concrete,
actionable findings: V1 systems — `plugin` array present with the
managed entries, `@opencode-ai/plugin` installed as declared; V2
systems — `plugins` array present with the managed entries,
`@opencode/plugin` installed as declared, and a stale V1 `plugin`
array flagged as a migration candidate (not a failure).

#### Scenario: V2 system with V1-only registration
- **GIVEN** opencode 2.x and a project carrying only a V1 `plugin` array
- **WHEN** `uf doctor` runs
- **THEN** a warning names the stale `plugin` key, states that V2 does not run V1 plugin implementations, and points to `uf init --force` to re-stamp the managed entries

#### Scenario: V1 system with V2-only registration
- **GIVEN** opencode 1.x and a project carrying only a V2 `plugins` array
- **WHEN** `uf doctor` runs
- **THEN** a warning names the incompatible registration for this runtime and points to re-running `uf init` on a version-matched install

#### Scenario: SDK dependency mismatch
- **GIVEN** a detected opencode version whose matching plugin SDK is absent from `.opencode/package.json` (or a lockfile mismatch)
- **WHEN** `uf doctor` runs
- **THEN** the check fails with the exact missing package and version pin

### Requirement: Version matrix visibility
Doctor output MUST name the supported opencode window (V1 ≥ 1.18.29,
V2 current) and the UF release's plugin format expectation, so a
support issue can be diagnosed from the output alone.

#### Scenario: Support window printed
- **GIVEN** any detected version
- **WHEN** `uf doctor` prints its opencode section
- **THEN** the section footer names the supported window and where the compatibility contract is documented
