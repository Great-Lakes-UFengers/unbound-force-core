# uf-pi packaging skeleton

Target shape for the `uf-pi` repo (git-installable pi package):

- `package.json` with `pi.extensions` + `pi.skills` (see
  evaluation/host-matrix/pi/package.json)
- `extensions/uf-persona-gates/` — tool_call gate enforcing
  read-only Divisor posture (stub only)
- `extensions/uf-dispatcher/` — (future, #714 seam) deterministic
  council fan-out via TS SDK; NOT LLM-orchestrated subagents
- `skills/` — emitted personas (as skills) + 18 shared skills

Install: `pi install git@github.com:Great-Lakes-UFengers/uf-pi`

pi has no built-in subagents: UF dispatch must ship as an
extension/SDK orchestration, not as pi "agents".
