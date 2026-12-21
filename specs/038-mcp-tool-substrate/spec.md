# Feature Specification: MCP Tool Substrate

**Feature Branch**: `038-mcp-tool-substrate`
**Created**: 2026-12-20
**Status**: Draft
**Input**: User description: "A way to make switching between
OpenCode, Claude Code, Codex, pi, and goose simple, by moving
the host-agnostic deterministic tool layer to MCP."
**Repositories**: srslypleaswaite/Great-Lakes-UFengers (fork of
unbound-force/unbound-force). Fork-local direction per ADR-004;
upstream's #797 umbrella remains the org path.

## Background

A 2026-12-20 evaluation (Dewey learnings
`host-migration-20261220T17011*`) found ~60-70% of Unbound
Force is host-agnostic content (personas, Agent Skills, packs,
matrix YAML, MCP servers). The deterministic plugin layer
(~45k LOC `.opencode/plugins/` + ~16k LOC `.opencode/lib/`) is
the hard seam, coupled to the host at `executeAgentSession`
(`.opencode/lib/agent-executor.ts:650`). No candidate host has
an in-process TS plugin API. ADR-004 records the decision to
split the layer by host-context dependence instead of porting
it per host.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - UF Workflows on a Non-OpenCode Host (Priority: P1)

A maintainer wants to evaluate another host (Claude Code,
Codex, pi, goose) without rewriting the deterministic tool
layer. They install the fork's `unbound-force-tools` MCP
server, point the host at it, and the deterministic tools the
council and unleash pipelines depend on are available with the
same contracts the plugin layer provides.

**Why this priority**: This is the capability the whole change
exists for. Without it, a host switch is a 61k-LOC rewrite and
this fork's playground is unusable.

**Independent Test**: On OpenCode, disable the plugin tools one
by one and confirm the MCP server serves schema-identical
replacements; then point one non-OpenCode host at the server
and run a read-only council pass.

**Acceptance Scenarios**:

1. **Given** the MCP server is configured in a host, **When**
   the host lists tools, **Then** every migrated tool appears
   with the same name, arguments, and output shape as the
   plugin version it replaces.
2. **Given** a host-agnostic tool exists in both plugin and MCP
   form, **When** the contract-equivalence suite runs, **Then**
   both forms produce byte-identical outputs for the same
   inputs across the tool's test matrix.
3. **Given** a host-coupled tool is requested from the MCP
   server, **When** the server starts, **Then** it refuses to
   register it and reports the host must provide it via
   in-process plugin or HostPort adapter.

---

### User Story 2 - Host-Coupled Tools Behind a Port (Priority: P1)

The tools that need the host session (child-session spawn,
host model/variant introspection, provenance recording) are
refactored to depend on a single `HostPort` interface. The
OpenCode plugin implements it. Nothing else in the tree touches
the host SDK.

**Why this priority**: Without the extraction, "host-agnostic"
is unenforceable — ambient host imports creep back in and the
MCP split rots. It is also the seam #714 needs.

**Independent Test**: Build with the host SDK import restricted
(test-enforced) to the HostPort implementation files; run the
plugin test suite unchanged in behavior.

**Acceptance Scenarios**:

1. **Given** the refactor, **When** a dependency scan runs over
   `.opencode/lib/` and `.opencode/plugins/`, **Then** only the
   HostPort implementation files import the host SDK.
2. **Given** a host that cannot introspect its session,
   **When** a host-fallback dispatch is attempted, **Then** it
   fails with the existing `host_model_unavailable` class
   rather than silently degrading.

---

### User Story 3 - One Source, Per-Host Artifacts (Priority: P2)

Personas, skills, and convention packs remain the single
canonical source. An emitter generates the host-specific tree
(agent manifests, context files, permission config, packaging)
for each supported host, with drift and conformance tests for
every emitted shape.

**Why this priority**: Configuration is where silent divergence
lives; the dual-emission drift-test lesson applies to hosts,
not just scaffold shapes.

**Independent Test**: Run the emitter for each host, then its
conformance suite; delete a generated file and confirm drift
detection fails.

**Acceptance Scenarios**:

1. **Given** the canonical persona tree, **When** the emitter
   runs for Claude Code, Codex, pi, and goose, **Then** each
   target tree passes its conformance suite.
2. **Given** an emitted file is hand-edited, **When** drift
   tests run, **Then** they fail naming the file.

---

### User Story 4 - Gated, Reversible Rollout (Priority: P3)

Implementation does not begin until the #797 cutover (#807)
completes or a recorded human decision lifts the gate. Every
step is reversible: disabling the MCP server reverts to the
plugin-only path with no state migration.

**Why this priority**: The umbrella decision matrix forbids a
parallel migration; this spec must not smuggle one in.

**Independent Test**: Remove the MCP server from host config;
the plugin-only path passes the full gate suite unchanged.

**Acceptance Scenarios**:

1. **Given** the gate is closed, **When** any implementation
   task is attempted, **Then** the pipeline stops and reports
   the gate.
2. **Given** the MCP server is removed from configuration,
   **When** the council runs, **Then** behavior is
   indistinguishable from before the migration.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST expose every host-agnostic
  deterministic tool through one stdio MCP server
  (`unbound-force-tools`) with no host SDK imports.
- **FR-002**: The tool inventory MUST be split into
  host-agnostic (MCP-eligible) and host-coupled (in-process
  only) classes, recorded in a machine-readable manifest used
  by tests and doctor.
- **FR-003**: Host-coupled tools MUST depend only on the
  `HostPort` interface; an import-boundary test MUST enforce
  this.
- **FR-004**: Migrated tools MUST share one implementation
  with the plugin form during transition; the two adapters
  MUST NOT diverge in behavior.
- **FR-005**: Contract tests MUST assert name, argument
  schema, and output shape parity between plugin and MCP
  forms for every migrated tool.
- **FR-006**: Distribution MUST follow the Replicator/Dewey
  pattern: a single binary or package installed by
  `uf setup`, wired into `opencode.json` `mcp` by `uf init`,
  verified by `uf doctor`, mirrored by scaffold drift tests.
- **FR-007**: The MCP server MUST NOT receive CI-sandbox
  privileges beyond what the plugin layer holds today; the
  council-review-action threat model MUST be re-audited and
  recorded before the server is used in that path.
- **FR-008**: Implementation MUST NOT start before the #807
  cutover completes or a human decision recorded in the
  human-decision record lifts the gate.
- **FR-009**: Each supported host target MUST have emitted-tree
  drift tests and a conformance suite covering persona load,
  skill resolution, and one read-only council pass.
- **FR-010**: Rollback MUST be config-only: removing the MCP
  entry restores the plugin-only path with no state or schema
  migration.
- **FR-011**: The MCP server MUST be usable for the
  human-facing workflows (review-council, review-pr,
  triage-issue, unleash gates) without prose restating tool
  contracts.

### Key Entities

- **Tool manifest**: the classified inventory (host-agnostic vs
  host-coupled), consumed by tests, doctor, and the emitter.
- **HostPort**: the interface for host-session capabilities
  (child spawn, session introspection, provenance, permission
  context).
- **Host emitter**: generator producing a host's agent,
  command, skill, and config tree from the canonical source.
- **Conformance suite**: per-host behavioral checks (persona
  load, skill resolution, read-only council pass).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Switching a workstation to a second host takes
  under one working day: install server, point host at it,
  run emitter, pass conformance.
- **SC-002**: 100% of host-agnostic tools pass plugin↔MCP
  contract-equivalence tests before either form is removed.
- **SC-003**: Zero host SDK imports outside the HostPort
  implementation files, enforced in CI.
- **SC-004**: A read-only council pass on a non-OpenCode host
  produces findings within the same severity distribution
  envelope as OpenCode across the `.eval/council` scenarios.
- **SC-005**: Removing the MCP entry restores plugin-only
  behavior; `make check` passes unchanged after removal.
- **SC-006**: The council-review-action sandbox audit is
  recorded and shows no new capability reachable from the
  untrusted-diff path.

## Assumptions

- The host-migration learnings' coupling analysis
  (`executeAgentSession` as the single host coupling point)
  holds under a spike to be scheduled as the first task.
- Agent Skills support in all four candidates is sufficient for
  the canonical persona/skill format without lossy conversion.
- The #797 umbrella completes or a human decision lifts the
  gate before User Story 1 begins; seam extraction (Story 2)
  may proceed only as part of #714.

## Open Questions

- [NEEDS CLARIFICATION: should the MCP server ship as one
  binary or several domain-scoped servers (git/gh vs dispatch
  vs artifacts)?]
- [NEEDS CLARIFICATION: does the HostPort contract get published
  as a versioned schema so third-party hosts can adapt to it,
  or stay internal to this fork?]
