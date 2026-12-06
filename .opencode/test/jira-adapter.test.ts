import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

import { createJiraTrackerAdapter, JIRA_COVERAGE } from "../lib/jira-adapter.js"
import { fixtureRunner } from "./helpers/forge-fixture-runner.js"

/**
 * jira tracker suite, replaying recorded jira CLI transcripts
 * (design D3; jira-tracker FR-001 through FR-004). The CLI
 * output flags are assumptions pinned by these fixtures —
 * confirm against the installed CLI during dogfooding.
 */

const FIXTURES = fileURLToPath(new URL("fixtures/forge-adapters/jira/", import.meta.url))
const tracker = () => createJiraTrackerAdapter({ runner: fixtureRunner(FIXTURES, "jira"), cwd: "/repo" })

describe("jira tracker adapter", () => {
  it("issueGet normalizes the raw jira payload (FR-001)", () => {
    expect(tracker().issueGet("RUN-1")).toEqual({
      id: 12345,
      key: "RUN-1",
      title: "Runner flakes on reconnect",
      state: "open",
      labels: ["flake"],
      url: "https://jira.example.com/browse/RUN-1",
    })
  })

  it("issueNotes normalizes comments (FR-001)", () => {
    const notes = tracker().issueNotes("RUN-1")
    expect(notes).toEqual([
      { author: "reporter", body: "Seen twice on the runner fleet today.", createdAt: "2026-12-02T09:00:00.000Z" },
      { author: "swaite", body: "Suspect the fleet misconfiguration from last week.", createdAt: "2026-12-02T09:30:00.000Z" },
    ])
  })

  it("issueCreateChild creates a sub-task under the parent (FR-001)", () => {
    const outcome = tracker().issueCreateChild("RUN-1", "Check runner fleet config", "Drift observed across the fleet.")
    expect(outcome.ok).toBe(true)
    expect(outcome.url).toBe("https://jira.example.com/browse/RUN-9")
    expect(outcome.steps).toEqual(["created sub-task under RUN-1"])
  })

  it("closingKey renders the Jira form (FR-002)", () => {
    expect(tracker().closingKey({ key: "RUN-1" })).toBe("Resolves RUN-1")
  })

  it("auth failures fail closed, actionable, and not retryable (FR-003)", () => {
    let caught: unknown
    try {
      tracker().issueGet("RUN-2")
    } catch (error) {
      caught = error
    }
    expect(caught).toBeDefined()
    const annotated = caught as { forgeCode?: string; retryable?: boolean; message: string }
    expect(annotated.message).toContain("not authenticated")
    expect(annotated.forgeCode).toBe("auth_failed")
    expect(annotated.retryable).toBe(false)
    // The message names the remediation (from the stderr detail).
    expect(annotated.message).toContain("jira login")
  })

  it("issueAddLabels is unimplemented with the limitation named (FR-001)", () => {
    expect(() => tracker().issueAddLabels("RUN-1", ["triage"])).toThrow(/labels-only/)
  })
})

describe("JIRA_COVERAGE", () => {
  it("lists every tracker verb, with unimplemented rows naming their limitation", () => {
    const byVerb = new Map(JIRA_COVERAGE.map((entry) => [entry.verb, entry]))
    expect(byVerb.get("issue_get")?.status).toBe("implemented")
    expect(byVerb.get("issue_notes")?.status).toBe("implemented")
    expect(byVerb.get("issue_create_child")?.status).toBe("implemented")
    expect(byVerb.get("closing_key")?.status).toBe("implemented")

    const labels = byVerb.get("issue_add_labels")
    expect(labels?.status).toBe("unimplemented")
    expect(labels?.limitation).toContain("labels-only")
  })
})
