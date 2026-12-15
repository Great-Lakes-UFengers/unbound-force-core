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

### Requirement: OpenCode version detection at scaffold time
`uf init` MUST detect the installed `opencode` version by executing
`opencode --version` at the detection step, and MUST record the
detected version (raw string and normalized major/minor) in the
plan it applies. If detection fails (binary missing, unparsable
output, non-zero exit), the scaffold MUST proceed with V1 behavior
(today's default) and MUST emit a warning that the installed version
could not be determined.

#### Scenario: OpenCode 2.x detected
- **GIVEN** `opencode --version` prints a 2.x version
- **WHEN** `uf init` plans and applies its changes
- **THEN** the plan records the detected V2 version and the emitted configuration uses the V2 plugin registration shape (`plugins`)

#### Scenario: OpenCode absent or unparsable
- **GIVEN** `opencode --version` fails or returns an unparseable string
- **WHEN** `uf init` runs
- **THEN** it proceeds as V1 (unchanged behavior), records "unknown" for the detected version, and surfaces a warning naming the detection failure

### Requirement: Version-appropriate plugin registration
The scaffold MUST write plugin registration entries matching the
detected opencode version: V1 systems receive the V1 `plugin` array
(string paths to the scaffolded plugin directories, as today); V2
systems receive the V2 `plugins` array with equivalent directory
entries (and MAY use object entries when plugin options are scaffolded).
The scaffold MUST NOT write the V2 shape onto a detected V1 system
nor the V1 shape onto a detected V2 system when detection succeeded.

#### Scenario: V1 registration preserved
- **GIVEN** opencode 1.x detected
- **WHEN** the scaffold writes `opencode.json`
- **THEN** plugin entries land in `plugin` as `./assets/opencode/plugins/<name>` string paths, byte-identical to the pre-change output

#### Scenario: V2 registration emitted
- **GIVEN** opencode 2.x detected
- **WHEN** the scaffold writes `opencode.json(c)`
- **THEN** plugin entries land in `plugins` (V2 shape), and the legacy `plugin` key is not re-added

### Requirement: Version-appropriate plugin SDK dependency
The scaffolded `.opencode/package.json` MUST declare the plugin SDK
matching the detected version: `@opencode-ai/plugin` for V1 systems,
`@opencode/plugin` for V2 systems; when detection is unknown, both MAY
be declared to leave either runtime working. Plugin versions MUST be
pinned as today (exact versions, no ranges).

#### Scenario: V2 system gets the V2 SDK
- **GIVEN** opencode 2.x detected
- **WHEN** the scaffold materializes `.opencode/package.json`
- **THEN** `@opencode/plugin` is present at a pinned version and `@opencode-ai/plugin` is absent (unless explicitly retained for a dual-runtime rollback path, which MUST be documented in the plan output)

#### Scenario: Unknown version leaves both working
- **GIVEN** version detection failed
- **WHEN** the scaffold materializes `.opencode/package.json`
- **THEN** both SDKs are declared (pinned), so the project works on either runtime after the fact

### Requirement: Version-aware managed-entry migration
The managed-entry logic that registers federation/repo plugin paths
MUST handle both registration shapes: when re-running on a V2 system
that carries a stale V1 `plugin` array, the scaffold MUST migrate the
managed entries into `plugins` (preserving user-owned entries,
byte-for-byte, in their relative order) rather than duplicate them
across both keys; when re-running on a V1 system, it MUST leave a V2
`plugins` key untouched (out of scope for this change's writer
contract) and record that it was skipped.

#### Scenario: V1 plugin array migrates on a V2 re-init
- **GIVEN** a project with a managed V1 `plugin` array and opencode 2.x detected
- **WHEN** `uf init --force` re-runs
- **THEN** the managed entries reappear under `plugins`, user-owned entries are preserved verbatim, and the old managed entries are removed from `plugin`

#### Scenario: Re-init is idempotent per version
- **GIVEN** a project already scaffolded for its detected version
- **WHEN** `uf init` re-runs without `--force`
- **THEN** the registration keys are unchanged and the plan reports no managed-entry diff

## MODIFIED Requirements

### Requirement: Scaffold asset tree serves both runtimes
Previously: the scaffold asset tree (`internal/scaffold/assets/`)
shipped one plugin implementation generation. The scaffold asset tree
MUST ship the dual-runtime plugin packages so every scaffolded project
(regardless of detected version) receives code that loads on its
installed opencode.

#### Scenario: Fresh scaffold on either runtime
- **GIVEN** a green-field project on either opencode version
- **WHEN** `uf init` completes
- **THEN** `.opencode/plugins/<name>/index.ts` exists for all four plugins and loads on the installed opencode
