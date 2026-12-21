# ADR-004: MCP as the host-portability substrate for the
deterministic tool layer

**Status:** Accepted for the Great-Lakes-UFengers fork as of
2026-12-21 — Claude Code-only pilot approved; upstream
(unbound-force) unaffected, #797 remains the org path.

**Date:** 2026-12-20
**Context:** Great-Lakes-UFengers is the designated playground for
host-migration experiments (see learning
`host-migration-20261220T170125-sean-waite`). A 2026-12-20 evaluation
(learnings `host-migration-20261220T17011*`) assessed Claude Code,
Codex, pi, and goose as replacement hosts for OpenCode. Every
candidate shares one hard constraint: none has an in-process TS
plugin API, so the ~45k+16k LOC deterministic plugin layer
(invoke-agent, review-dispatch, uf-workflow, uf-finale plus
`.opencode/lib/`) cannot load on any of them unchanged. The layer's
single host coupling point is `executeAgentSession`
(`.opencode/lib/agent-executor.ts:650`), which drives
`client.session.create/prompt/abort/messages/get/children`.

This ADR records a fork-local architectural direction. It does not
change upstream's decided path: unbound-force#797 (OpenCode v1→v2
migration, D1–D5) remains the org-wide plan, and upstream artifacts
(#714 dual-entry plugins, #801 dual-emission scaffold, spec 038
coexistence) commit the migration to in-process plugins. Nothing here
is approved for upstream, and it does not start a parallel port
during the umbrella.

## Why not "just move everything to MCP"

Upstream artifacts that cut against a wholesale plugin→MCP shift:

- **Host introspection is load-bearing.** `dispatch_agent_run` reads
  the current assistant message to resolve the host's active model
  and variant and records `resolved_parent_model` provenance;
  `host_model_unavailable` is a designed failure class
  (host-fallback-provenance, model-matrix-delegation D8). An MCP
  server cannot introspect the host session; every host-fallback
  dispatch would need model identity threaded through tool calls.
- **#716 chose in-process plugin tools** for the deterministic
  layer; its own note documents the boundary: MCP tools are callable
  by the LLM but not from plugin code, and vice versa the layers
  cannot call each other inline.
- **council-review-action threat model.** The CI sandbox
  (`--pure`, `OPENCODE_CONFIG_CONTENT` denials) treats
  host-injected external capability as a bypass vector. A spawned
  MCP subprocess in the untrusted-diff path is a larger, less
  audited surface than in-process first-party code.
- **Distribution machinery is plugin-shaped.** `uf init` mirrors,
  byte-parity drift tests, and doctor's `reviewPluginPackages` all
  assume in-process plugins. specs/024 (replicator) shows MCP
  distribution is viable for standalone tools, not a drop-in for
  host-coupled ones.

## Options

| Option | Description | Verdict |
|--------|-------------|---------|
| A | Status quo: plugin-only, port per host | Rejected: rewrite per target |
| B | MCP-ify the entire suite incl. host-coupled | Rejected: breaks provenance; sandbox risk |
| C | Split by host-context dependence (below) | Chosen |
| D | Per-host native rewrites, no shared substrate | Rejected: 4x the rewrite |

Option C in one line: host-agnostic deterministic tools move to a
shared MCP server; host-coupled tools stay in-process behind an
explicit HostPort contract.

## Decision

Option C. Specifically:

1. **Host-agnostic deterministic tools** (git/gh mechanics,
   validators, gates, scanners, renderers, artifact/result writers,
   progress tracking that persists to local disk) are exposed through
   a single stdio MCP server (`unbound-force-tools`) whose core is
   shared pure modules — the same code compiled/packed for both the
   MCP server and (during transition) the plugin layer. No host SDK
   imports in the server.
2. **Host-coupled tools** (child-session spawn, host model/variant
   introspection, provenance, permission-context reads) remain
   in-process plugins. They depend on an explicit `HostPort`
   interface with the OpenCode adapter as the reference
   implementation. Any future host provides the same port explicitly
   or loses those tools; they are never silently stubbed.
3. **One canonical source for host artifacts.** Personas, skills,
   and convention packs stay Agent-Skills-native; per-host emitters
   (`.claude/agents/*.md`, `.codex/agents/*.toml`, goose recipes,
   pi templates, command files) generate host config from the
   canonical tree, with drift and conformance tests for every emitted
   shape (the dual-emission lesson,
   `opencode-v2-migration-20261102T003016`).
4. **Personas and packs do not change format.** The ~60
   markdown+frontmatter persona files and 19 skills are the
   common denominator.
5. **Sequencing is gated.** Phase 0 of this work is seam extraction
   inside #714's executor-seam work. No MCP-server implementation
   starts until the #797 cutover completes (#807) or a recorded human
   decision lifts the gate (cutover stalled, or host re-evaluation
   approved). See spec 038 for the gate as a requirement.

## Consequences

**Positive**
- Host switch cost drops from a rewrite to: swap config + run the
  host emitter + run conformance tests; the deterministic layer is
  host-neutral by construction.
- The split clarifies the codebase: host coupling becomes a named,
  auditable interface instead of ambient imports.
- Doubles as #714 prep: the `HostPort` seam is the same extraction
  the v2 port needs.
- Each host loses nothing: on OpenCode the MCP tools are additional
  or replacement tools served to the same commands.

**Negative / costs**
- Second distribution channel (binary + `mcp` config + doctor
  checks) to maintain; scaffold drift tests must cover both shapes.
- Transition duplication risk: plugin and MCP variants must be
  contract-equivalent or removed; no indefinite dual maintenance.
- Host-coupled tools are the hardest and most valuable ones; they
  stay hostage to host quality and cannot be MCP'd away.
- Diverges this fork from upstream's plugin-first architecture; if
  merged upstream later, it needs its own ADR superseding this one.

## Non-goals

- Replacing OpenCode or deciding the host question.
- Moving host-coupled tools behind MCP in any form.
- Starting implementation before the #807 gate or a recorded human
  decision.
- Changing specs/024's Replicator/Dewey precedent; those remain the
  distribution pattern for standalone deterministic tools.

## References

- learnings `host-migration-20261220T170114..170125-sean-waite`
- unbound-force#797 (umbrella), #714 (plugin port), #798/#799
  (Phase 0), #800/#801 (CI leg, scaffold dual-emission), #806
  (fleet dogfood), #807 (cutover)
- specs/024-replicator-migration (MCP distribution precedent)
- docs/decisions/001-opencode-over-claude-cli.md (ADR-001)
- council-review-action/docs/{architecture,security-risks,decisions}.md
- issue #716 (deterministic-instruction migration rationale)
- Constitution Principle VI (Deterministic Execution)
