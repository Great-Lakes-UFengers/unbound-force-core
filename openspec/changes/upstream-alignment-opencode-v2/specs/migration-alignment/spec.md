## ADDED Requirements

Requirement numbering: migration-alignment capability.
Allocated range: ALN-FR-001..ALN-FR-099.
Reserved range: ALN-FR-100..ALN-FR-199 (future changes of
this capability).
Sibling artifacts: openspec/changes/
opencode-dual-version-support (the change this alignment
covers); upstream trackers #714, #797, #798, #799, #800,
#801, #962.

### Requirement: Upstream linkage recorded
**ID: ALN-FR-001**

The aligned change MUST declare its upstream linkage:
`originating_issue: 714` in `.openspec.yaml` of
`opencode-dual-version-support`, and its PR description MUST
link #714, #801, #800, and #797. No change may merge while
claiming to implement dual v1+v2 support without that
linkage.

#### Scenario: PR body links the trackers
- **GIVEN** the aligned change is implemented
- **WHEN** `/uf.finale` drafts the PR body
- **THEN** the body carries `Closes #714` (and references
  #801, #800, #797)

### Requirement: Implementation sequencing follows upstream
**ID: ALN-FR-002**

Implementation of the port MUST NOT begin before upstream
Phase 0 lands: the #798 spike (v2 compatibility surface
audit) and the #799 Speckit strategic spec (the artifact of
record) are the recorded preconditions. If this change is
still open when #799 lands, its artifacts MUST be reconciled
against the strategic spec before implementation resumes.

#### Scenario: Spike has not landed
- **GIVEN** #798 is open at implementation time
- **WHEN** the aligned change is asked to implement
- **THEN** it stops and reports the blocking precondition;
  no plugin code is written

### Requirement: Port semantics match #714
**ID: ALN-FR-003**

The plugin port MUST follow #714's architecture: one dual-entry
package per plugin exporting both the V2 `Plugin.define` shape
and the V1 `server()` shape; zod as the single source of truth
for tool args emitting v2 JSON Schema via
`z.toJSONSchema()`; tool cores in shared runtime-agnostic
modules with two thin adapters; the agent-executor rewritten
for v2 async prompt semantics (`session.prompt` admits an
inbox item; wait on `session.wait`; read with
`session.context`; `abort` maps to `interrupt`; model refs
become `{id, providerID, variant}`; usage/cost read from v2
assistant messages directly). The alignment MUST NOT
re-derive these decisions.

#### Scenario: Thin adapters, shared core
- **GIVEN** the dual-port for any of the four plugins
- **WHEN** the adapter files are inspected
- **THEN** they map SDK shapes only; all decision logic
  lives in shared `lib/` modules

### Requirement: V2 message-shape and bun risks verified first
**ID: ALN-FR-004**

Before implementation of the port, the #798 risk list MUST be
closed for this change: `createBunYamlParser` in
`.opencode/lib/reviewer-manifest.ts` verified or replaced
for the v2 runtime; provenance/usage extraction verified
against v2 assistant message shapes; CLAUDE.md fallback
reliance confirmed absent. The aligned tasks MUST carry these
as pre-flight gates, not acceptance criteria of the port
itself.

#### Scenario: Bun YAML parser unverified
- **GIVEN** the port work begins
- **WHEN** `reviewer-manifest.ts` has not been audited
- **THEN** the port MUST NOT merge; the audit is a blocking
  pre-flight step, and its verdict (keep bun-specific parser
  vs replace) is recorded in the aligned change

### Requirement: Pin governance lockstep
**ID: ALN-FR-005**

`@opencode-ai/plugin` MUST stay pinned at `1.19.0` (verified,
per #797/#714). `@opencode/plugin` MUST be added at an
exact pin resolved at work start (after #798 lands), never
bump-pinned opportunistically, with the full lockstep set in
the introducing commit: both `.opencode/package.json` copies,
the provenance record at
`internal/scaffold/testdata/plugin-package-provenance.json`
(an in-tree, committed, machine-readable JSON file keyed by
package name), the `reviewPluginPackages` doctor
fixtures, the AGENTS.md Technology Stack lines, and an
artifact-enumerating rollback clause. The introducing commit
MUST also record the resolved `dist.integrity` and registry
signature in that same provenance record's
`@opencode/plugin` entry; the recorded `dist.integrity`
MUST be verified equal to
`npm view @opencode/plugin@<pin> dist.integrity` at pin
time AND in CI (the record is a verification input, not
an audit-only value); the `ci_scheduled.yml`
plugin transitive OSV scan (throwaway lock) is the
compensating gate for the floating transitive tree; any
`overrides` entry for the new SDK subtree is recorded
explicitly or accepted explicitly in the same provenance
record, naming approver and reason. The mechanical core of
this lockstep (both manifests carry the pin, AGENTS.md
Technology Stack names it, `reviewPluginPackages` fixtures
updated, provenance record carries dist.integrity +
registry signature, `ci_scheduled.yml` retains the OSV
scan) is encoded in `scripts/check-v2-preflight` check
(g) and MUST be verified through it, not by agent prose.
No task may ship the
new pin without the lockstep set. Enforcement is
self-executing: the implementing agent MUST stop and
report when any lockstep artifact is missing.

#### Scenario: Pin bump without lockstep is rejected
- **GIVEN** the implementing change touches the V2 SDK pin
- **WHEN** any of the lockstep artifacts is missing
- **THEN** the implementing agent stops and reports;
  the pin does not land

### Requirement: Scaffold alignment with #801 scope
**ID: ALN-FR-006**

The scaffold portion of the aligned change MUST implement
#801's version-gated dual-emission (runtime detection already
exists; output gated on it; drift tests enforce both shapes)
and MUST restrict in-place `opencode.json` migration as
follows: no automatic migration of existing downstream
installs ships in this change; the `--force` managed-entry
re-stamp MAY ship only behind `--force` after cutover, or be
carried as a follow-up change. The scaffold mirror MUST stay
byte-identical to the plugins it mirrors, with the documented
`devDependencies` D2a divergence only.

#### Scenario: Existing V1 install untouched
- **GIVEN** a downstream project scaffolded before this
  change
- **WHEN** the user upgrades and re-runs `uf init` without
  `--force`
- **THEN** no registration key is rewritten

### Requirement: Doctor alignment with #714/#801 scope
**ID: ALN-FR-007**

The doctor portion MUST implement #714/#801's
`reviewPluginPackages` extension (learn the `@opencode/plugin`
pin; fixtures updated incl. the broken-lock case) and MAY
keep the additive version-awareness surface (version report,
below-floor warning, supported-window footer, SDK-pin fail)
as clearly-marked additional scope feeding the #799 spec;
additives MUST NOT block the upstream minimum. If the
version-awareness surface is deferred, the deferral MUST
carry a compensating requirement: a release-notes /
docs note naming the v1/v2 plugin load failure mode, or a
classified error from `reviewPluginPackages` naming the
mismatch — otherwise the deferral is void.

#### Scenario: Doctor passes upstream minimum
- **GIVEN** the aligned change ships
- **WHEN** `internal/doctor` checks run
- **THEN** `reviewPluginPackages` validates both SDK pins;
  the version-awareness section may be absent without
  failing the #801 done-when

### Requirement: CI leg is the shared gate
**ID: ALN-FR-008**

The v2 CI leg from #800 is the authoritative v2 signal for
this change: the plugin suite and e2e review-council smoke
run under OpenCode v2 in CI before any promotion of v2
binaries to downstream users. The weekly report-only canary
remains an additional drift-catch, never a substitute. The
local matrix axis mirrors #800's matrix. A waiver of this
gate is valid ONLY as a recorded human decision, checked by
a fixed predicate: the decision id MUST be present as a KEY
in the branch-scoped human-decision record
(`.uf/progress/<branch>/human-decisions.json`); the
record MUST parse as JSON (a parse failure yields FAIL);
the record MUST be a regular file (no symlink — lstat the
path; mode ≤0640; owner must match the current user); the
matching record's `answer` MUST contain the literal
marker `WAIVE #800` (case-insensitive) AND MUST NOT
contain any negation marker (`no`, `not`, `reject`,
`refus`, `deny`, `block`, `wait`) — an answer like
"Rejected: #800 must not be waived" contains the
substring but is NOT a waiver.
Free-form tokens and
incidental references are invalid;
`scripts/check-v2-preflight` check (b) MUST reject them.
Enforcement inherits ALN-FR-002's
stop-and-report behavior: task 1.4 fails closed unless
the #800 leg is merged and green (or a recorded human
decision id is supplied); this requirement has an
corresponding fail-closed task in tasks.md.

#### Scenario: #800 leg not green
- **GIVEN** the #800 CI leg has not been merged or is red
- **WHEN** the aligned change seeks merge
- **THEN** the gate is unmet and the change stops; v1-CI
  green is not sufficient for v2 promotion

### Requirement: Hardening decisions feed #799
**ID: ALN-FR-009**

The four council iterations of hardening embedded in
`opencode-dual-version-support` MUST be fed upstream to #799
(or recorded as its input), not forked as a divergent spec:
JSONC fail-closed rejection; atomic `.bak` snapshot ≤0600
with lstat discipline; managed-set path-membership rule with
near-miss pinning tests; load-resolution tests per emitted
SDK shape; the init→doctor write→read round-trip seam test;
the activation probe "unverified-unless-proven" decision; the
AGENTS.md grep-check acceptance criterion — three checks MUST
each pass at the aligned change's Phase 4 (Documentation)
checkpoint, not before the AGENTS.md edit lands:
`grep -F '1.18.29'
AGENTS.md`, `grep -E 'OpenCode 2|2\.x' AGENTS.md`, and
`grep -F '@opencode/plugin' AGENTS.md` (a conjunction on the
three required tokens, not an alternation); the untrusted-data
framing for registry verification steps. The alignment MUST
NOT re-encode these as silent deviations from the strategic
spec.

#### Scenario: Strategic spec lands with a different rule
- **GIVEN** #799 lands with a conflicting decision on any of
  the listed items
- **WHEN** the aligned change implements that area
- **THEN** the aligned change follows the #799 decision and
  the local artifacts are amended; no silent divergence

## MODIFIED Requirements

None.

## REMOVED Requirements

None.
