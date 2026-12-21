# uf-goose packaging skeleton

Target shape for the `uf-goose` repo:

- `.agents/agents/*.md` — emitted custom agents
- `.agents/skills/` — emitted Agent Skills
- `recipes/` — one recipe per UF command (YAML:
  instructions/parameters/extensions/settings.model);
  recipes ≈ commands, and are the only deterministic-ish
  workflow surface goose offers
- `.goosehints` — always-on guidance
- MCP: Dewey/Replicator drop in unchanged

Constraints (lossy):

- No in-process TS plugin API; deterministic layer must be an
  external MCP server (see ADR-004) or `oi-kit` Rust agent —
  RPC boundary, no shared state.
- Read-only Divisor posture approximated via extension scoping,
  not per-agent tool deny.
- Deterministic dispatch (plan → dispatch → consolidate) must
  remain external code; Summon subagents are LLM-orchestrated.
