# uf-codex packaging skeleton

Target shape for the `uf-codex` repo:

- `.codex/agents/*.toml` — emitted custom agents
  (name/description/model_reasoning_effort/developer_instructions)
- `AGENTS.md` — native context file (works as-is, zero port)
- `.codex/config.toml` — project config:
  ```toml
  sandbox_mode = "read-only"      # match Divisor posture
  approval_policy = "on-request"
  ```
- Skills: native Agent Skills (copy of skills/ tree)
- CI: `codex exec` headless invocation of council scenarios

Hooks exist for deterministic gates; distribution story is
otherwise manual (repo + docs) — least mature of the four.
