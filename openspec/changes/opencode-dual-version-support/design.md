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

## Context

UF's runtime surface today is OpenCode 1.x: the four plugins
(`invoke-agent`, `review-dispatch`, `uf-finale`, `uf-workflow`)
implement the V1 plugin contract against `@opencode-ai/plugin@1.19.0`,
and the scaffold stamps the V1 `plugin` key. OpenCode 2.0 ships a new
plugin API (`@opencode/plugin`, `Plugin.define({ id, setup })`,
domain-organized hooks/transforms) — V1 plugin implementations do not
load. File-based definitions (`.opencode/agents|commands|skills`) and
supported V1 configuration still work in V2; plugins are the hard
break. This design makes the plugins dual-runtime, makes the scaffold
and doctor version-aware, and keeps the change additive.

Constitution alignment inherited from the proposal:
I (artifact-based collaboration) — PASS; II (composability) — PASS;
III (observable quality) — PASS; IV (testability) — PASS. No
principle is weakened; none is load-bearing for the runtime choice.

## Goals / Non-Goals

### Goals
- One plugin package per tool that loads and behaves identically on
  OpenCode 1.x (≥ 1.18.29) and OpenCode 2.x.
- `uf init` detects the runtime version and stamps a compatible
  registration shape + SDK dependency; unknown versions degrade to
  V1-with-warning, never hard-fail.
- `uf doctor` reports the version and validates scaffold against
  per-version expectations with actionable remediation.
- The scaffold plugin mirror stays byte-identical across the port.

### Non-Goals
- Porting the server/TUI plugin surfaces beyond the existing tools
  and hooks (no new features, no GUI/RPC parts).
- Publishing plugins to npm (scaffold keeps installing them locally).
- Migrating existing scaffolded V1 projects (V1 stays supported).
- Server API or client migration (no external consumer exists today).

## Decisions

1. **Dual default-export entrypoint (not two packages, not a shim).**
   One `index.ts` exports the V1 object (`server()`) alongside the V2
   `Plugin.define({ id, setup })` default. Per the V1→V2 interop
   rule this works on OpenCode ≥ 1.18.29; older V1 releases are out
   of the support window and documented as such. Rejected: separate
   packages (doubles install/scaffold surface, drift risk) and a
   compatibility shim that translates V1 hook calls into V2
   (untestable indirection, hides behavioral drift).

2. **Shared core, thin adapters.** Each plugin's logic (dispatch
   planning, verdict mapping, checkpointing, bead writes, git ops)
   moves into runtime-agnostic modules under `.opencode/plugins/
   <name>/lib/`. V1 and V2 layers only map SDK shapes: V1
   `tool({ args })`/`hooks` object ↔ V2 `ctx.tool.transform`/
   `ctx.tool.hook` and structured `{ content }` results. This is
   what makes "same behavior on both runtimes" reviewable instead of
   aspirational.

3. **V1 behavior is frozen.** The V1 entrypoint path is not
   refactored beyond the extraction in (2); golden outputs and the
   existing vitest suite (5000+ lines) stay green unchanged, proving
   parity by construction.

4. **Detection is soft.** `opencode --version` → parse with a
   tolerant regex (accepts `opencode 1.x.y`, `2.y.z`, and common
   prefixes); failure yields `version: unknown` → V1 scaffold path +
   warning, and doctor flags it. V1 remains the safe default because
   every pre-existing UF install is V1.

5. **Registration matrix, not shape guessing.** Scaffold writes
   `plugin` (V1) or `plugins` (V2); managed entries are the same
   relative paths in both. `--force` re-init migrates a stale managed
   V1 `plugin` array into V2 `plugins` on a V2 system (user entries
   preserved verbatim and in order); on a V1 system a V2 `plugins` key
   is left untouched with a skip note. Idempotency contract: running
   twice on the same system yields zero diff and is asserted in tests.

6. **Mirror stays mechanically enforced.** The existing
   byte-identity test for `.opencode/plugins/*` ↔
   `internal/scaffold/assets/opencode/plugins/*` extends to the `lib/`
   trees; no manual sync step. (The dewey learning
   `dual-copy-sync-20261010` documents the standing rule.)

7. **Doctor gains a version section, not a mode flag.** Output adds
   `opencode: <version|unknown|missing>` plus per-version
   expectations (registration key, SDK pin). V1-era checks stay
   warnings where they are warnings today; V2-mismatch findings are
   warnings with doctor hints naming `uf init --force` — doctor never
   mutates, only reports, consistent with UF's advisory posture.

8. **Tests are per-runtime with shared fixtures.** The V1 suite runs
   as-is; the V2 path is exercised through the same fixtures via
   adapters injecting V2 SDK stubs (no live opencode server), keeping
   Testability (IV) green without external services. Scaffold/doctor
   tests inject version strings; no real PATH lookups.

9. **Dependencies are additive and pinned.** `.opencode/package.json`
   (both copies) gains `@opencode/plugin` pinned (latest V2 SDK
   satisfying the dual contract) alongside `@opencode-ai/plugin@1.19.0`
   — both declared only when dual is selected/unknown; V1-only
   detection may drop the V2 SDK, V2-only drops the V1 SDK... but
   unknown keeps both. All stay pinned; overrides unchanged.

10. **Docs state one support window.** README/QUICKSTART/AGENTS.md
    name "OpenCode 1.x ≥ 1.18.29 and OpenCode 2.x" as the supported
    range, link the V1→V2 migration guide, and say explicitly that
    file-based configs carry over while plugins need the dual
    packages — matching what the change actually verifies.

## Risks / Trade-offs

- **Port surface is large** (uf-workflow ≈ 9.1k lines): mitigated by
  (2) and (3) — most of the file moves to `lib/` untouched; only SDK
  seams change. Residual risk: subtle V2 hook-semantics differences
  (e.g. `context` vs `prompt` hook timing) — mitigated by parity
  fixtures plus a canary project on V2 before release notes claim
  dual support.
- **`@opencode/plugin` SDK is newer and moving**: pin exact versions;
  CI matrix job does a weekly canary against the latest V2 release to
  catch SDK drift early (non-blocking warning job).
- **Dual-entrypoint V1 support depends on OpenCode ≥ 1.18.29**: older
  V1 installs get a documented floor; UF does not add a third loader.
- **Doctor false positives on exotic version strings** (custom
  builds): mitigated by the "unparseable" bucket being a warning,
  not a failure.
- **Scaffold migration of stale `plugin` arrays** could surprise a
  user who hand-edited entries: mitigated by preserving user entries
  byte-for-byte and only rewriting managed entries; the plan output
  lists both; `--force` semantics unchanged (explicit opt-in).
- **Trade-off accepted**: unknown-version scaffolds carry both SDKs
  (~small install weight) so the mistake mode is a warning, never a
  broken `.opencode/`.
