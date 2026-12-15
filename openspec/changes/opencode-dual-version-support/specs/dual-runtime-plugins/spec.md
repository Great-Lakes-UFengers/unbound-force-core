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

### Requirement: Dual-runtime plugin packages
Each of the four review/tooling plugins (`invoke-agent`,
`review-dispatch`, `uf-finale`, `uf-workflow`) MUST expose a working
implementation for both OpenCode 1.x (≥ 1.18.29) and OpenCode 2.x
from a single package, using the V1+V2 dual entrypoint pattern: a
V1 `server()` object entrypoint (V1 config normalization) and a V2
`Plugin.define({ id, setup(ctx) })` default export (`@opencode/plugin`).

#### Scenario: Plugin loads on OpenCode 1.x
- **GIVEN** a project on OpenCode 1.18.29 or newer with UF scaffold present
- **WHEN** opencode loads the plugin from `.opencode/plugins/<name>/index.ts`
- **THEN** the V1 `server()` entrypoint is invoked and the plugin's tools and hooks register with identical observable behavior to the pre-change release

#### Scenario: Plugin loads on OpenCode 2.x
- **GIVEN** a project on OpenCode 2.x with UF scaffold present
- **WHEN** opencode loads the same plugin file
- **THEN** the V2 `Plugin.define` default export is loaded, `setup(ctx)` registers its tools/hooks through the V2 domain APIs (`ctx.tool.*`, `ctx.session.*`, `ctx.event.*`), and no V1-only SDK import is evaluated at load time

#### Scenario: Plugin fails to load on either runtime
- **GIVEN** a syntax error or unloadable dependency in a plugin
- **WHEN** opencode attempts to load it
- **THEN** the failure is surfaced in the plugin diagnostics for that runtime, and the other runtime is unaffected

### Requirement: Behavioral parity between runtimes
For every tool and hook a plugin registers, the V1 and V2
implementations MUST produce equivalent observable outcomes for the
same inputs (same tool result shapes within runtime-appropriate
envelopes, same gate decisions, same recorded artifacts, same
fail-closed behavior on error), differing only in SDK mechanics.

#### Scenario: Same tool result across runtimes
- **GIVEN** the V1 and V2 entrypoints of the same plugin
- **WHEN** each runtime invokes the same tool with the same arguments
- **THEN** the tool returns equivalent structured output (identical payloads for the V2 content envelope and the V1 plain return) and equivalent side effects (file writes, bead updates, event emissions)

#### Scenario: Fail-closed paths match
- **GIVEN** a tool whose backing process fails
- **WHEN** invoked on either runtime
- **THEN** both return the same failure classification (non-zero status, stable error text) and never silently succeed

### Requirement: Shared internals, not duplicated logic
Where practical, the V1 and V2 entrypoints MUST delegate to shared
implementation modules so the decision logic exists once; the runtime
layers SHALL remain thin adapters (SDK shape in, SDK shape out).

#### Scenario: Logic change applies to both runtimes
- **GIVEN** a copied or moved plugin implementation
- **WHEN** maintainers change a shared decision path (e.g. review-dispatch verdict mapping)
- **THEN** the V1 and V2 adapters both pick up the change with no parallel edit

### Requirement: Scaffold mirror parity
The project plugins (`.opencode/plugins/*`) and the scaffold assets
(`internal/scaffold/assets/opencode/plugins/*`) MUST remain
byte-identical for the plugin source files and their package.json,
and the repo's existing sync convention MUST cover the dual-runtime
layout (no partially-ported mirror).

#### Scenario: Mirror drift is detected
- **GIVEN** a plugin file edited under `.opencode/plugins/`
- **WHEN** the sync check or test runs
- **THEN** it fails until the identical edit is applied under `internal/scaffold/assets/opencode/plugins/` (or vice versa)
