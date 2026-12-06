/**
 * Test-only reference normalization of `gh pr view --json`
 * output into the ChangeRequest shape (design D1, fork-local
 * exception; gitlab-adapters FR-007 parity harness).
 *
 * This is NOT a github adapter — the upstream step-2 change
 * owns that implementation. It pins the contract the landed
 * github adapter must meet: when it normalizes the github
 * transcripts in this fixture directory, the parity assertions
 * in gitlab-adapter.test.ts must pass unchanged.
 */

import type { ChangeRequest } from "../../lib/forge-adapter-types.js"

/** Raw `gh pr view --json` payload (untrusted description data). */
interface GhPrPayload {
  readonly number?: number
  readonly title?: string
  readonly author?: { readonly login?: string }
  readonly state?: string
  readonly isDraft?: boolean
  readonly headRefName?: string
  readonly baseRefName?: string
  readonly url?: string
}

/** Normalize a gh pr view payload to the shared ChangeRequest shape. */
export function normalizeGhPr(payload: GhPrPayload): ChangeRequest {
  const rawState = payload.state?.toLowerCase() ?? ""
  return {
    id: payload.number ?? 0,
    title: payload.title ?? "",
    author: payload.author?.login ?? "unknown",
    state: rawState === "merged" ? "merged" : rawState === "closed" ? "closed" : "open",
    draft: Boolean(payload.isDraft),
    sourceBranch: payload.headRefName ?? "",
    targetBranch: payload.baseRefName ?? "",
    url: payload.url ?? "",
  }
}
