# uf-claude-code packaging skeleton

Target shape for the `uf-claude-code` repo once emitted:

- `.claude-plugin/plugin.json` — plugin manifest
- `.claude-plugin/marketplace.json` — one-plugin marketplace
  (or org-level marketplace in `.github` later)
- `agents/` — emitted from personas/ (`.claude/agents` content)
- `skills/` — emitted Agent Skills
- `.mcp.json` — Dewey/Replicator pointers (they already speak MCP)

Install: `claude plugin marketplace add Great-Lakes-UFengers/uf-claude-code`
then `claude plugin install unbound-force@great-lakes-ufengers`.

Not yet wired to the real repo; files here are the skeleton.
