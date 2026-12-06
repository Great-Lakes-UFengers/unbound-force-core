import { readFileSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

import type { ChangeRequest, CliRunner } from "../lib/forge-adapter-types.js"
import {
  createGitlabForgeAdapter,
  createGitlabTrackerAdapter,
  GITLAB_COVERAGE,
  resolveGitlabProject,
} from "../lib/gitlab-adapter.js"
import { fixtureRunner } from "./helpers/forge-fixture-runner.js"
import { normalizeGhPr } from "./helpers/gh-parity-normalizer.js"

/**
 * glab adapter suite, replaying sanitized recorded transcripts
 * from the nine-repository enterprise prototype (design D3;
 * gitlab-adapters FR-001 through FR-007). The host in every
 * fixture is sanitized to gitlab.example.com.
 */

const FIXTURES = fileURLToPath(new URL("fixtures/forge-adapters/gitlab/", import.meta.url))
const GITHUB_FIXTURES = fileURLToPath(new URL("fixtures/forge-adapters/github/", import.meta.url))
const ORIGIN = "git@gitlab.example.com:group/sub/repo.git"
const ENCODED = "group%2Fsub%2Frepo"

/** Fresh runner per adapter: transcripts consume in order. */
const runner = (): CliRunner => fixtureRunner(FIXTURES, "glab")
const adapter = () =>
  createGitlabForgeAdapter({ runner: runner(), cwd: "/repo", origin: ORIGIN, perPage: 2 })
const tracker = () =>
  createGitlabTrackerAdapter({ runner: runner(), cwd: "/repo", origin: ORIGIN, perPage: 2 })

// ── FR-002: project and host resolution ──────────────────────

describe("resolveGitlabProject", () => {
  it("resolves scp-like remotes with nested groups", () => {
    expect(resolveGitlabProject("git@gitlab.example.com:group/sub/repo.git")).toEqual({
      host: "gitlab.example.com",
      projectPath: "group/sub/repo",
      encodedProjectPath: "group%2Fsub%2Frepo",
    })
  })

  it("resolves https remotes with credentials and a port", () => {
    expect(resolveGitlabProject("https://oauth2:tok@gitlab.example.com:8443/group/repo.git")).toEqual({
      host: "gitlab.example.com",
      projectPath: "group/repo",
      encodedProjectPath: "group%2Frepo",
    })
  })

  it("resolves ssh:// remotes", () => {
    expect(resolveGitlabProject("ssh://git@gitlab.example.com/group/repo.git")).toEqual({
      host: "gitlab.example.com",
      projectPath: "group/repo",
      encodedProjectPath: "group%2Frepo",
    })
  })

  it("fails closed on remotes without a project path", () => {
    expect(() => resolveGitlabProject("https://gitlab.example.com")).toThrow(/Cannot resolve/)
  })

  it("fails closed on remotes without a group", () => {
    expect(() => resolveGitlabProject("git@gitlab.example.com:repo.git")).toThrow(/Cannot resolve/)
  })
})

// ── FR-001: forge reads against recorded transcripts ─────────

describe("gitlab forge adapter", () => {
  it("changeRequestGet normalizes the raw MR payload", () => {
    expect(adapter().changeRequestGet(7)).toEqual({
      id: 7,
      title: "Add config-driven pipeline runner",
      author: "swaite",
      state: "open",
      draft: false,
      sourceBranch: "feat/runner",
      targetBranch: "main",
      url: "https://gitlab.example.com/group/sub/repo/-/merge_requests/7",
    })
  })

  it("changeRequestDiff maps files and derives per-file counts from the patch", () => {
    const diff = adapter().changeRequestDiff(7)
    expect(diff.files.map((file) => file.path)).toEqual(["internal/runner/pipeline.go", "docs/runner.md"])
    const go = diff.files[0]
    expect(go.additions).toBe(6)
    expect(go.deletions).toBe(3)
    expect(go.patch).toContain("@@ -10,7")
  })

  it("reviewThreads merges pages, groups replies, and filters system notes (FR-003)", () => {
    const threads = adapter().reviewThreads(7)
    expect(threads).toHaveLength(3)

    const [first, second, third] = threads
    expect(first.id).toBe("d1")
    expect(first.author).toBe("jflowers")
    expect(first.file).toBe("internal/runner/pipeline.go")
    expect(first.line).toBe(14)
    expect(first.resolved).toBe(false)
    expect(first.replies).toEqual([
      { author: "swaite", body: "Agreed, capping in the next push.", createdAt: "2026-12-01T10:05:00.000Z" },
    ])

    expect(second.resolved).toBeNull()
    expect(third.resolved).toBe(true)
  })

  it("checks maps the newest pipeline's jobs to normalized checks", () => {
    const checks = adapter().checks(7)
    expect(checks).toEqual([
      { name: "lint", status: "completed", conclusion: "success", url: "https://gitlab.example.com/group/sub/repo/-/jobs/901" },
      { name: "test", status: "completed", conclusion: "failure", url: "https://gitlab.example.com/group/sub/repo/-/jobs/902" },
      { name: "docs", status: "completed", conclusion: "skipped", url: "https://gitlab.example.com/group/sub/repo/-/jobs/903" },
      { name: "integration", status: "in_progress", conclusion: null, url: "https://gitlab.example.com/group/sub/repo/-/jobs/904" },
    ])
  })

  it("failedRunLogs returns the trace of the failed job", () => {
    const logs = adapter().failedRunLogs(7)
    expect(logs).toHaveLength(1)
    expect(logs[0].jobName).toBe("test")
    expect(logs[0].logs).toContain("connection refused")
  })

  it("changeRequestNote posts and returns the note outcome", () => {
    const outcome = adapter().changeRequestNote(7, "Council review complete")
    expect(outcome.ok).toBe(true)
    expect(outcome.url).toContain("/notes/9901")
  })

  it("rebase and merge report their steps", () => {
    expect(adapter().changeRequestRebase(7).steps).toEqual(["rebased !7"])
    expect(adapter().changeRequestMerge(7).steps).toEqual(["merged !7"])
  })

  it("jobRetry cancels-then-retries a pending job on 403 and reports the sequence (FR-004)", () => {
    const outcome = adapter().jobRetry(902)
    expect(outcome.ok).toBe(true)
    expect(outcome.steps).toEqual([
      "retry job 902: 403 on pending job",
      "cancel job 902: ok",
      "retry job 902: ok after cancel",
    ])
  })

  it("jobRetry rethrows non-pending failures, classified forge-neutrally", () => {
    const api = adapter()
    expect(() => api.jobRetry(901)).toThrow(/glab CLI failed/)
  })
})

// ── FR-001, FR-005: tracker reads and mutations ──────────────

describe("gitlab tracker adapter", () => {
  it("issueGet normalizes the raw issue payload", () => {
    expect(tracker().issueGet("42")).toEqual({
      id: 42,
      key: "42",
      title: "Runner flakes on reconnect",
      state: "open",
      labels: ["bug"],
      url: "https://gitlab.example.com/group/sub/repo/-/issues/42",
    })
  })

  it("issueNotes merges pages and filters system notes (FR-003)", () => {
    const notes = tracker().issueNotes("42")
    expect(notes).toEqual([
      { author: "reporter", body: "Seen twice on the runner fleet today.", createdAt: "2026-12-02T09:00:00.000Z" },
      { author: "swaite", body: "Suspect the fleet misconfiguration from last week.", createdAt: "2026-12-02T09:30:00.000Z" },
      { author: "swaite", body: "Confirmed: stale runner config was the cause.", createdAt: "2026-12-03T14:00:00.000Z" },
    ])
  })

  it("issueAddLabels mutates through the encoded project path", () => {
    const outcome = tracker().issueAddLabels("42", ["triage", "backend"])
    expect(outcome.ok).toBe(true)
    expect(outcome.steps).toEqual(["added labels to #42: triage, backend"])
  })

  it("issueCreateChild references the parent", () => {
    const outcome = tracker().issueCreateChild("42", "Investigate runner fleet config drift", "Drift observed across the fleet.")
    expect(outcome.ok).toBe(true)
    expect(outcome.url).toContain("/issues/43")
  })

  it("closingKey renders the GitLab form", () => {
    expect(tracker().closingKey({ key: "42" })).toBe("Closes #42")
  })
})

// ── FR-001: coverage checklist (design D2) ───────────────────

describe("GITLAB_COVERAGE", () => {
  it("covers the RFC #1325 verb table completely", () => {
    const VERB_TABLE = [
      "issue_get",
      "issue_notes",
      "issue_add_labels",
      "issue_create_child",
      "mr_get",
      "mr_diff",
      "mr_note",
      "pipeline_latest",
      "job_trace",
      "mr_rebase",
      "mr_merge",
      "job_retry",
    ]
    expect(GITLAB_COVERAGE.map((entry) => entry.verb).sort()).toEqual([...VERB_TABLE].sort())
    for (const entry of GITLAB_COVERAGE) {
      expect(entry.status, entry.verb).toBe("implemented")
    }
  })
})

// ── FR-007: sanitized fixtures with github parity ────────────

describe("github parity (FR-007)", () => {
  it("semantically identical transcripts normalize to equal ChangeRequests", () => {
    const gitlabMr = adapter().changeRequestGet(7)
    const ghPr = normalizeGhPr(JSON.parse(readFileSync(join(GITHUB_FIXTURES, "pr-view.json"), "utf-8")) as object)

    const { url: _gitlabUrl, ...gitlabSemantics } = gitlabMr
    const { url: _ghUrl, ...ghSemantics } = ghPr
    // URLs are host-specific; every semantic field must match.
    expect(gitlabSemantics).toEqual(ghSemantics)
    expect(gitlabMr.url).not.toBe("")
    expect(ghPr.url).not.toBe("")
  })

  it("normalizes the sanitized host, not the enterprise host", () => {
    const payload = readFileSync(join(FIXTURES, "mr-get.json"), "utf-8")
    expect(payload).not.toMatch(/redhat|cee\.redhat/i)
    const normalized: ChangeRequest = adapter().changeRequestGet(7)
    expect(normalized.url).toContain("gitlab.example.com")
  })
})
