/**
 * FORK-LOCAL SCAFFOLD — pending the upstream step-2 change,
 * which owns the shared forge-neutral failure table. Replace,
 * do not extend, when that change lands (design D1, fork-local
 * exception).
 *
 * Forge-neutral classification for the adapter CLIs (gh, glab,
 * jira). This is a thin generalization of the existing
 * `.opencode/lib/gh-error.ts` decision table (issue #1023):
 * the same semantics — stderr text outranks exit codes; gh's
 * documented exit code 4 is the gh-only auth fallback — with
 * per-CLI signal keys mapped onto shared codes:
 *
 *   gh_not_found   → cli_not_found
 *   gh_auth_failed → auth_failed
 *   timeout, rate_limited, api_error carry over unchanged
 *
 * Like gh-error.ts, this module is a pure function over a
 * signals record: no spawning, no filesystem (Principle IV).
 */

import type { GhErrorClassification, GhFailureSignals } from "./gh-error.js"
import { classifyGhFailure } from "./gh-error.js"

/** Machine-parseable failure code, shared by every adapter. */
export type ForgeErrorCode = "cli_not_found" | "timeout" | "rate_limited" | "auth_failed" | "api_error"

/** The CLI whose failure signals are being classified. */
export type ForgeCli = "gh" | "glab" | "jira"

/** Classification of one adapter CLI failure. */
export interface ForgeErrorClassification {
  readonly code: ForgeErrorCode
  readonly retryable: boolean
}

/** gh code → shared code. */
const GH_CODE_MAP: Readonly<Record<string, ForgeErrorCode>> = {
  gh_not_found: "cli_not_found",
  gh_auth_failed: "auth_failed",
  timeout: "timeout",
  rate_limited: "rate_limited",
  api_error: "api_error",
}

/** Auth-failure stderr keys per CLI, first match wins. */
const AUTH_KEYS: Readonly<Record<ForgeCli, readonly string[]>> = {
  gh: ["gh auth login", "not logged in"],
  glab: ["glab auth login", "not authenticated", "credentials"],
  jira: ["jira login", "not logged in", "no credentials", "unauthorized"],
}

/** Rate-limit stderr keys per CLI. */
const RATE_KEYS: Readonly<Record<ForgeCli, readonly string[]>> = {
  gh: ["rate limit"],
  glab: ["rate limit", "429"],
  jira: ["rate limit"],
}

function textIncludesAny(text: string, keys: readonly string[]): boolean {
  return keys.some((key) => text.includes(key))
}

/**
 * Classify an adapter CLI failure into the shared code and
 * retryability. Never throws.
 *
 * Semantics, first match wins:
 * 1. spawn `ENOENT` → `cli_not_found` (not retryable)
 * 2. spawn `ETIMEDOUT`, `SIGTERM`, timeout text → `timeout`
 *    (retryable)
 * 3. rate-limit text per CLI → `rate_limited` (retryable)
 * 4. auth text per CLI → `auth_failed` (not retryable)
 * 5. gh exit code 4 → `auth_failed` (gh-only fallback)
 * 6. anything else → `api_error`
 *
 * @param cli The CLI that failed.
 * @param signals Raw failure signals; absent fields do not match.
 */
export function classifyForgeFailure(cli: ForgeCli, signals: GhFailureSignals): ForgeErrorClassification {
  if (cli === "gh") {
    const gh: GhErrorClassification = classifyGhFailure(signals)
    return { code: GH_CODE_MAP[gh.code] ?? "api_error", retryable: gh.retryable }
  }

  const text = `${signals.message ?? ""}\n${signals.stderr ?? ""}`.toLowerCase()

  if (signals.spawnCode === "ENOENT") {
    return { code: "cli_not_found", retryable: false }
  }
  if (
    signals.spawnCode === "ETIMEDOUT" ||
    signals.signal === "SIGTERM" ||
    text.includes("timed out") ||
    text.includes("timeout")
  ) {
    return { code: "timeout", retryable: true }
  }
  if (textIncludesAny(text, RATE_KEYS[cli])) {
    return { code: "rate_limited", retryable: true }
  }
  if (textIncludesAny(text, AUTH_KEYS[cli])) {
    return { code: "auth_failed", retryable: false }
  }
  return { code: "api_error", retryable: false }
}

/**
 * Build the Error for a failed adapter CLI invocation, annotated
 * with the structured `forgeCode` and `retryable` properties —
 * the same annotation contract `ghFailureError` established for
 * gh (issue #1023), forge-neutral.
 *
 * @param cli The CLI that failed.
 * @param stderr The CLI's stderr text.
 * @param exitCode The CLI's exit code, when captured.
 * @returns An Error carrying `forgeCode` and `retryable`.
 */
export function forgeFailureError(
  cli: ForgeCli,
  stderr: string,
  exitCode: number | undefined,
): Error & { forgeCode: ForgeErrorCode; retryable: boolean } {
  const { code, retryable } = classifyForgeFailure(cli, { stderr, exitCode })
  const detail = stderr.trim()
  const message =
    code === "timeout"
      ? `${cli} CLI timed out: ${detail}`
      : code === "rate_limited"
        ? `${cli} rate limited: ${detail}`
        : code === "auth_failed"
          ? `${cli} CLI is not authenticated${exitCode === undefined ? "" : ` (exit ${exitCode})`}: ${detail}`
          : `${cli} CLI failed${exitCode === undefined ? "" : ` (exit ${exitCode})`}: ${detail}`
  return Object.assign(new Error(message), { forgeCode: code, retryable })
}
