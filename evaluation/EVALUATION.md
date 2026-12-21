# Host-matrix evaluation (spike), 2026-12-21

Draft spike artifacts. Nothing here is production or committed
policy. Scope: feasibility of CC / Codex / pi / goose as UF
hosts, per the 2026-12-20 host-migration learnings and
ADR-004. All generated trees live under `evaluation/`.

## What ran, what did not

| Check | CC | Codex | pi | goose |
|---|---|---|---|---|
| CLI present | claude 2.1.337 ✓ | ✗ not installed | ✗ not installed | ✗ not installed |
| Auth smoke | ✓ claude-haiku-4-5 via Vertex (WIF), "ok" in 3.7s, ~$0.03 | n/a | n/a | n/a |
| Persona emission (22/22) | ✓ `.claude/agents/` | ✓ `.codex/agents/*.toml` | ✓ as skills + gate stub | ✓ `.agents/agents/` |
| Skill emission (18/22) | ✓ `.claude/skills/` | ✓ `.codex/skills/` | ✓ (+22 persona-skills) | ✓ `.agents/skills/` |
| Discovery smoke (CLI lists personas) | ✓ 22/22 after adding required `name:` frontmatter | n/a | n/a | n/a |
| Behavioral eval on `.eval/council` | BLOCKED: requires the port (dispatch determinism is the product, not the personas) | blocked + not installed | blocked + not installed | blocked + not installed |

Both emission bugs found and fixed: missing required `name:`
frontmatter in CC agents (0/22 discovered → 22/22), and
non-ASCII description escaping.

## Findings per host

### Claude Code (claude 2.1.337)
- Strongest fit. Personas → `.claude/agents/*.md` works with a
  1:1 frontmatter mapping: description, disallowedTools (from
  opencode `permission:` deny list), permissionMode: plan for
  the 12 read-only personas.
- Subagent discovery verified headlessly. Skills are native.
  Distribution story best in class (plugins + marketplace +
  managed settings). Headless `claude -p` works and is better
  than `opencode run` (`--max-turns`, `--max-budget-usd`,
  `--allowedTools`) — ADR-001 supersession analysis required
  before CI adoption.
- Hard constraint: Anthropic-only models. Vertex (existing
  council setup) works; the non-Anthropic Divisor fan-out
  (#multi-model) cannot be reproduced without gateways.
- Temperature frontmatter is dropped (CC does not expose it).

### Codex (not installed)
- Personas → `.codex/agents/*.toml` (name, description,
  model_reasoning_effort derived from temperature:
  <=0.2 → low, else medium). AGENTS.md is native — zero
  context-file port, the only host where that is true.
- Skills native. Hooks exist for deterministic gates.
- Coarser sandbox per persona (no per-agent tool allowlist;
  approximated via sandbox_mode + approval_policy).
  Distribution least mature (repo + docs). OpenAI models only.
- Install: `npm i -g @openai/codex` (not done — needs your OK).

### pi (not installed)
- No built-in subagents (deliberate) → personas emit as
  Agent Skills; deterministic dispatch MUST be an extension /
  SDK orchestration (see pi/ package skeleton + gate stub).
- pi-ai unified multi-provider API: best model-matrix fit of
  the four (no Anthropic-only ceiling).
- Node >=22.19. pi is git-installable as a package; no npm
  org needed yet.
- Install: pi via GitHub (earendil-works/pi) — not done.

### goose (not installed)
- Custom agents ≈ `.agents/agents/*.md`; recipes ≈ commands;
  skills native; Summon subagents are LLM-orchestrated, so
  dispatch determinism stays external (MCP or oi-kit).
- Best interactive UX; MCP-first (Dewey/Replicator unchanged).
- Lossy: no per-agent tool deny (extension scoping only);
  RPC boundary for any deterministic layer (ADR-004 split).
- Install: goose via brew/curl — not done.

## Persona permission mapping (from manifest.json)
| Bucket | Count | Hosts' handling |
|---|---|---|
| Read-only posture (edit/write/patch deny or bash *:deny) | 12 | CC disallowedTools+plan; codex sandbox_mode; pi tool_call gate; goose extension scoping |
| Dewey-gate bash allowlists (curator, distiller) | 2 | Not expressible per-agent anywhere; needs host-specific gate (pi tool_call / CC hooks / goose extension allow) |
| No permission block | 7 | Full tools (impl personas, background workers) |

## Context files (item 3)
| Host | Native | UF/AGENTS.md handling | Status |
|---|---|---|---|
| CC | CLAUDE.md | `@AGENTS.md` import inside CLAUDE.md, or symlink; CC also auto-reads AGENTS.md in some versions — verify on your install | needs-verify |
| codex | AGENTS.md | as-is | verified (native) |
| pi | AGENTS.md | pi reads AGENTS.md per repo docs — verify | needs-verify |
| goose | .goosehints | ship .goosehints (see host-matrix/goose/.goosehints) or rely on AGENTS.md if supported — verify | needs-verify |

## Packaging skeletons
See `evaluation/packaging/{claude-code,codex,pi,goose}/`.
CC gets plugin.json + marketplace.json (single-plugin
marketplace, `great-lakes-ufengers`); pi gets a git-installable
pi package; codex is repo+docs; goose is recipes+agents.

## Eval runbooks (blocked on installs / port)
- CC: `claude -p --output-format json --max-turns N` per
  scenario rep on .eval/council; score with .eval/score.sh.
  Prereq: personas load (verified), but council *workflow*
  needs the CC dispatcher port or manual fan-out.
- codex: `codex exec` per rep on same fixtures; compare
  severity envelope vs opencode baseline (88e2d464).
- pi: SDK/pi print-mode driver invoking council skill;
  same fixtures.
- goose: recipe-driven council run per rep; same fixtures.
All four score against the same answer keys; the metric that
matters is the severity envelope + recall, not raw finding
count.

## Decisions needed
1. Install codex/pi/goose CLIs locally to run discovery smokes?
   (Global installs + their auth setups.)
2. CC council eval: proceed as spec-038 follow-up after port,
   or stop at discovery-verified + smoke results?
3. uf-codex / uf-pi / uf-goose repos: create when emitters
   land (deferred; uf-claude-code already exists).

## 2026-12-21 update — CLIs installed, smokes re-run

Installed: `codex-cli 0.179.0` (npm -g @openai/codex),
`pi 1.10.0` (npm -g --ignore-scripts @earendil-works/pi-coding-agent),
`goose 1.64.0` (release tarball to ~/.local/bin; not on PATH by
default — add `export PATH="$HOME/.local/bin:$PATH"`).

| Host | Auth | Smoke ("reply ok") | Notes |
|---|---|---|---|
| claude-code | Vertex WIF (CLAUDE_CODE_USE_VERTEX) | ✓ haiku-4-5, ~3.7s, ~$0.03 | 22/22 personas load in `-p` mode (needs `name:` frontmatter) |
| goose | `gcp_vertex_ai` + ADC (`~/.config/gcloud/application_default_credentials.json` → bragai/key.json) + `GCP_PROJECT_ID` + `GCP_LOCATION=global` | ✓ `goose run` ok | works best with Claude 4 models; configure once with `goose configure` (interactive) or the env vars above |
| codex | OPENAI_API_KEY in env is **invalid for api.openai.com** (401) | ✗ blocked | needs `codex login` (browser) or a valid `CODEX_API_KEY` |
| pi | `pi auth check` shows openai=ready but the key 401s at api.openai.com; anthropic/google/vertex not_ready | ✗ blocked | needs `pi /login` (subscription/device flow) or a valid provider key |

**The shared OPENAI_API_KEY in this environment does not
authenticate against api.openai.com from either codex or pi.**
It may target another endpoint/account; both failures are
credential problems, not CLI problems.

## Decision recorded 2026-12-21

`evaluation/` content **moves into the host repos on first
emit**, not before. `uf-codex`, `uf-pi`, `uf-goose` get created
at that point; the emitter output (not these hand-made trees)
becomes their content, with these spikes as the reference for
expected shape/coverage.

## 2026-12-21 late update — goose discovery smoke

`goose run` against `.agents/agents/` in the emitted tree lists
the persona files (divisor-*, gaze-*, worker,
model-matrix-classifier, ...). goose reads the project agents
directory as expected. CC smoke remains the only verified
machine-checked discovery; pi/codex remain auth-blocked.

## 2026-12-21 final update — pi linked to EnMaaS; profile audit

**pi ↔ EnMaaS (working)**: `~/.pi/agent/models.json` now defines an
`enmaas` provider (baseUrl https://api.enmaas.devshift.net/v1,
api `openai-completions`, `apiKey: "$ENMAAS_KEY"` — no literal
secret) with the four catalog models from the opencode profiles
(glm-5-3, Muse-Spark-816B, Inkling-2-Small, gemini-4-carbon).
Verified: `--list-models` shows all four; a smoke call
(`pi -p --model enmaas/rits/zai-org/glm-5-3 "Reply with exactly:
ok"`) returned ok. Project skills discovery works but only
with `--approve` (all 40 project skills listed: 18 shared +
22 persona skills); without it, project-local files are
ignored by default — that is pi's project-trust model, not a
bug.

**OpenAI-key audit (both profiles):**
- non-enmaas profile (`~/.config/opencode/opencode.jsonc`):
  only `enmaas` provider (baseURL api.enmaas.devshift.net,
  apiKey `{env:ENMAAS_KEY}`) + local `ollama`. No
  api.openai.com provider anywhere.
- enmaas profile (`~/.config/opencode-enmaas/opencode/
  opencode.json`): `enmaas`, `openai`, `anthropic` — all three
  point at the EnMaaS endpoint with `{env:ENMAAS_KEY}`.
  "OpenAI" there is the EnMaaS endpoint wearing the OpenAI
  name; there is no api.openai.com key in either profile.
- Both opencode configs store only `{env:VAR}` references —
  no literal keys in the JSON. Plaintext secrets exist in
  `~/.bashrc` instead (ENMAAS_KEY, GITLAB_TOKEN).
- The shell `OPENAI_API_KEY` is **not valid for
  api.openai.com** (401 from both codex and pi against the
  real endpoint) and is not referenced by either profile.
  Whatever it authenticates, it is not usable as an OpenAI
  key from pi/codex.
- codex remains blocked: needs `codex login` or a genuine
  `CODEX_API_KEY`; pi is now fully usable via EnMaaS (or its
  /login for direct OpenAI/ChatGPT subscriptions).

## 2026-12-21 last update — all four hosts have working EnMaaS/Vertex paths

Repos cloned: ~/GITREPOS/pi (fb97853d, v1.10.0) and
~/GITREPOS/goose (d7dcf76).

- pi: EnMaaS via ~/.pi/agent/models.json ("enmaas" provider,
  openai-completions, $ENMAAS_KEY). Smoke: ok.
- goose: EnMaaS via OpenAI provider — OPENAI_API_KEY=$ENMAAS_KEY,
  OPENAI_HOST=https://api.enmaas.devshift.net (root; provider
  appends /v1/chat/completions). Smoke: ok. Persisted non-secret
  bits in ~/.config/opencode-enmaas/goose/config.yaml
  (active_provider: openai, model rits/zai-org/glm-5-3). Key is NOT
  in config.yaml; supply via env (OPENAI_API_KEY=$ENMAAS_KEY) or
  store the EnMaaS key in the keychain via `goose configure`.
- codex: EnMaaS works via CODEX_HOME-isolated config at
  evaluation/host-matrix/codex/codex-home.example.toml —
  model_providers.enmaas with wire_api="responses" (wire_api
  "chat" is rejected in 0.179). Copy to any CODEX_HOME and run:
  `CODEX_HOME=<dir> CODEX_API_KEY=$ENMAAS_KEY codex exec ...`.
  Project-local .codex/config.toml was silently ignored;
  CODEX_HOME works. Codex's runtime state (sqlite, sessions) is
  not committed. Smoke: ok (glm-5-3, ~15k tokens,
  model-metadata fallback warning expected).
- claude-code: unchanged (Vertex WIF).
