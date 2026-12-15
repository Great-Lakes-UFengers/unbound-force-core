<!--
  [P] marks tasks that may run concurrently with each
  other at their position in the file; unmarked tasks
  run in file order.
  Do NOT add [P] to tasks touching the same files.
-->

## 1. Preconditions (fail closed)

- [ ] 1.1 Check upstream Phase 0 status: #798 (spike)
  and #799 (strategic spec) are CLOSED. If either is
  open, STOP and report — ALN-FR-002 precondition.
- [ ] 1.2 Re-read #797, #714, #801 states and the latest
  comments on #799; if the strategic spec has landed,
  note its decision record location; if it is still open,
  STOP and report
- [ ] 1.3 Confirm `opsx/opencode-dual-version-support`
  branch exists and contains commit 4114937f with
  `.openspec.yaml` at HEAD; STOP otherwise

## 2. Replay the stashed hardening

- [ ] 2.1 `git stash show -p` on the in-flight branch;
  confirm the four council iterations' artifact edits are
  intact (proposal.md, design.md, tasks.md, the three
  deltas)
- [ ] 2.2 Checkout `opsx/opencode-dual-version-support`;
  `git stash pop`; resolve any conflicts deliberately —
  NEVER `git checkout --` the artifact files
- [ ] 2.3 Verify `git status` shows only the six aligned
  artifact files modified; the Dewey learnings stay
  untracked per Commit scope rules

## 3. Align the artifacts

- [ ] 3.1 Edit `.openspec.yaml` on the in-flight branch:
  add `originating_issue: 714`; PR description then
  references #714, #801, #800, #797
- [ ] 3.2 Rewrite the in-flight change's proposal:
  re-scope from standalone spec to implementation
  vehicle for #714 Workstreams 2–4 + the #801 scaffold/
  doctor portion; keep the additive hardening listed
  as #799 inputs (ALN-FR-009), not divergent requirements
- [ ] 3.3 Align design.md decisions to ALN-FR-003/004:
  single dual-entry package; zod + `z.toJSONSchema()`;
  shared cores; agent-executor async prompt rewrite
  (session.prompt/wait/context; abort→interrupt;
  model ref `{id, providerID, variant}`; v2 usage
  extraction); `createBunYamlParser` pre-flight audit
- [ ] 3.4 Align tasks.md to the upstream shape: Phase 0
  pre-flight gates (#798/#799 check, bun audit,
  message-shape verification); Phase 1 plugin port per
  #714 Workstreams 1+4 (dual entry, agent-executor,
  per-runtime tests); Phase 2 scaffold version-gated
  dual-emission + mirror lockstep (#801); Phase 3 doctor
  `reviewPluginPackages` extension (#714/#801); DROP
  the in-place opencode.json `--force` migration from
  implementation scope (defer or drop per ALN-FR-006);
  keep load-resolution tests, seam round-trip test,
  activation unverified-unless-proven as
  additive-tagged tasks
- [ ] 3.5 Record the tier decision in the in-flight
  change's design.md: OpenSpec tactical vehicle;
  strategic authority = #799; escalate if #799
  lands incompatible

## 4. Pin governance and installer surface

- [ ] 4.1 Confirm the pin baseline:
  `@opencode-ai/plugin` stays `1.19.0` in both manifests;
  STOP if drift is found
- [ ] 4.2 Plan the `@opencode/plugin` exact pin: version
  resolved at implementation time from #798 findings;
  the introducing commit MUST carry both package.json
  copies, the provenance record, `reviewPluginPackages`
  fixtures, AGENTS.md Technology Stack lines, and the
  enumerating rollback clause (ALN-FR-005)
- [ ] 4.3 Add `internal/setup/setup.go` pin-respect
  guidance to the aligned tasks: honor mise/explicit
  opencode pins; never install unpinned on machines that
  pin; post-install guidance reports which major is
  installed (upstream Phase 2 scope per #801)
- [ ] 4.4 Delete/rewrite the 1.19.6 rationale anywhere it
  lingers (wording audit in the aligned artifacts)

## 5. Feed the hardening upstream

- [ ] 5.1 File comments on #799 enumerating ALN-FR-009's
  items: JSONC fail-closed rejection; atomic `.bak`
  snapshot ≤0600 + lstat; managed-set path-membership
  rule + near-miss tests; load-resolution tests per
  SDK shape; init→doctor round-trip seam test;
  activation probe unverified-unless-proven; the
  AGENTS.md grep-check acceptance criterion; the
  untrusted-data framing for registry verification
- [ ] 5.2 [P] File a brief pointer comment on #797
  naming the aligned change branch as the candidate
  implementation vehicle and noting the stashed
  four-iteration hardening exists on it
- [ ] 5.3 [P] File a brief pointer comment on #714
  (Phase 1 tracker) noting the aligned artifacts as a
  draft and the agent-executor rewrite scope; note
  #714's Workstream 2 lockstep is satisfied by ALN-FR-005
- [ ] 5.4 [P] Update #801 if it moves — the scaffold
  portion of the aligned change implements its done-when
  minus the migration semantics; comment-link only

## 6. Verify alignment

- [ ] 6.1 Constitution alignment verification: I–VI PASS
  with evidence from the aligned artifacts (mirror
  byte-identity runs, doctor fixtures, drift tests
  green, seam round-trip documented)
- [ ] 6.2 Diff the aligned artifacts against ALN-FR-001
  through ALN-FR-009 ids — every requirement satisfied
  or explicitly deferred with a recorded note
- [ ] 6.3 Verify `git status` contains only intended
  artifacts; no incidental files (learnings stay
  untracked)
- [ ] 6.4 Run `openspec validate` if available, else
  manual schema sanity pass on the aligned artifacts

## 7. Close out

- [ ] 7.1 Report: which artifacts changed on the in-flight
  branch; which hardening items upstreamed where; the
  gating status of #798/#799 at check time
- [ ] 7.2 Do NOT implement the port in this change;
  implementation runs on the aligned change via
  `/uf.unleash` once Phase 0 lands
