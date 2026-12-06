import { describe, expect, it } from "vitest"

import { classifyGhFailure, type GhFailureSignals } from "../lib/gh-error.js"
import { classifyForgeFailure, forgeFailureError, type ForgeCli } from "../lib/forge-error.js"

/**
 * Signal-mapping parity rows for the forge-neutral table
 * (gitlab-adapters FR-006, jira-tracker FR-004). gh rows are
 * additionally asserted against `classifyGhFailure` so the
 * scaffold's gh mapping preserves the issue #1023 decision
 * table unchanged.
 */
interface Row {
  readonly name: string
  readonly cli: ForgeCli
  readonly signals: GhFailureSignals
  readonly code: string
  readonly retryable: boolean
}

const ROWS: readonly Row[] = [
  // gh: the mapping must equal classifyGhFailure with codes renamed.
  { name: "gh missing binary", cli: "gh", signals: { spawnCode: "ENOENT" }, code: "cli_not_found", retryable: false },
  { name: "gh spawn timeout", cli: "gh", signals: { spawnCode: "ETIMEDOUT" }, code: "timeout", retryable: true },
  { name: "gh rate limit", cli: "gh", signals: { stderr: "HTTP 403: API rate limit exceeded" }, code: "rate_limited", retryable: true },
  { name: "gh auth login", cli: "gh", signals: { stderr: "please run:  gh auth login" }, code: "auth_failed", retryable: false },
  { name: "gh exit 4 fallback", cli: "gh", signals: { stderr: "", exitCode: 4 }, code: "auth_failed", retryable: false },
  { name: "gh api error", cli: "gh", signals: { stderr: "HTTP 422: Validation Failed", exitCode: 1 }, code: "api_error", retryable: false },
  // glab: exit 1 carries the condition in stderr text.
  { name: "glab missing binary", cli: "glab", signals: { spawnCode: "ENOENT" }, code: "cli_not_found", retryable: false },
  { name: "glab timeout", cli: "glab", signals: { stderr: "request timed out", exitCode: 1 }, code: "timeout", retryable: true },
  { name: "glab rate limit text", cli: "glab", signals: { stderr: "429 Too Many Requests", exitCode: 1 }, code: "rate_limited", retryable: true },
  { name: "glab auth login", cli: "glab", signals: { stderr: "run glab auth login to authenticate" }, code: "auth_failed", retryable: false },
  { name: "glab not authenticated", cli: "glab", signals: { stderr: "You are not authenticated", exitCode: 1 }, code: "auth_failed", retryable: false },
  { name: "glab api error", cli: "glab", signals: { stderr: "404 Not Found", exitCode: 1 }, code: "api_error", retryable: false },
  // jira.
  { name: "jira missing binary", cli: "jira", signals: { spawnCode: "ENOENT" }, code: "cli_not_found", retryable: false },
  { name: "jira not logged in", cli: "jira", signals: { stderr: "You are not logged in. Run 'jira login' to authenticate.", exitCode: 1 }, code: "auth_failed", retryable: false },
  { name: "jira rate limit", cli: "jira", signals: { stderr: "rate limit exceeded", exitCode: 1 }, code: "rate_limited", retryable: true },
  { name: "jira api error", cli: "jira", signals: { stderr: "issue does not exist", exitCode: 1 }, code: "api_error", retryable: false },
  { name: "no signals at all", cli: "glab", signals: {}, code: "api_error", retryable: false },
]

describe("classifyForgeFailure", () => {
  it.each(ROWS)("classifies $name", ({ cli, signals, code, retryable }) => {
    expect(classifyForgeFailure(cli, signals)).toEqual({ code, retryable })
  })

  it("preserves the gh decision table (issue #1023) under renamed codes", () => {
    const GH_CODE_MAP: Record<string, string> = {
      gh_not_found: "cli_not_found",
      gh_auth_failed: "auth_failed",
      timeout: "timeout",
      rate_limited: "rate_limited",
      api_error: "api_error",
    }
    for (const row of ROWS.filter((row) => row.cli === "gh")) {
      const gh = classifyGhFailure(row.signals)
      expect(classifyForgeFailure("gh", row.signals)).toEqual({
        code: GH_CODE_MAP[gh.code] ?? "api_error",
        retryable: gh.retryable,
      })
    }
  })
})

describe("forgeFailureError", () => {
  it("annotates auth failures with code, retryability, and the stderr detail", () => {
    const error = forgeFailureError("jira", "You are not logged in. Run 'jira login' to authenticate.", 1)
    expect(error.forgeCode).toBe("auth_failed")
    expect(error.retryable).toBe(false)
    expect(error.message).toContain("not authenticated")
    expect(error.message).toContain("jira login")
  })

  it("annotates api errors with the exit code", () => {
    const error = forgeFailureError("glab", "404 Not Found", 1)
    expect(error.forgeCode).toBe("api_error")
    expect(error.retryable).toBe(false)
    expect(error.message).toContain("exit 1")
  })
})
