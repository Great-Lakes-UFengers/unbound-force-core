/**
 * jira tracker: the Jira implementation of the TrackerAdapter
 * surface, implementing the fork-local scaffold interface in
 * `./forge-adapter-types.ts` pending the upstream step-2 change
 * (design D1, fork-local exception).
 *
 * CLI contract assumption: this adapter drives the `jira` CLI
 * (go-jira) with machine-readable output. The exact output
 * flags are pinned by the recorded fixtures in
 * `.opencode/test/fixtures/forge-adapters/jira/` — confirm the
 * flags against the installed CLI during dogfooding and adjust
 * the invocations, not the normalized shapes.
 *
 * Jira-inexpressible operations are listed as unimplemented in
 * the coverage checklist with the limitation named
 * (jira-tracker FR-001), and auth failures fail closed with an
 * actionable message naming the remediation (jira-tracker
 * FR-003).
 */

import { execFileSync } from "node:child_process"

import { forgeFailureError } from "./forge-error.js"
import { CliRunnerError } from "./forge-adapter-types.js"
import type {
  CliRunner,
  CoverageEntry,
  Issue,
  IssueComment,
  MutationOutcome,
  TrackerAdapter,
  TrackerRef,
} from "./forge-adapter-types.js"

/**
 * Default jira runner using execFileSync (no shell
 * interpolation). Rethrows as CliRunnerError with normalized
 * signals.
 */
export const defaultJiraRunner: CliRunner = (args: string[], cwd: string): string => {
  try {
    return execFileSync("jira", args, { cwd, encoding: "utf-8", stdio: ["pipe", "pipe", "pipe"] }).trim()
  } catch (error) {
    const err = error as { stderr?: Buffer | string; status?: number; code?: number | string; message?: string }
    const stderr = typeof err.stderr === "string" ? err.stderr : err.stderr?.toString("utf-8") ?? ""
    const exitCode = typeof err.status === "number" ? err.status : undefined
    const spawnCode = typeof err.code === "string" ? err.code : undefined
    throw new CliRunnerError(`jira failed: ${err.message ?? String(error)}`, { stderr, exitCode, spawnCode })
  }
}

/** Adapter dependencies, all injected (Principle IV). */
export interface JiraAdapterOptions {
  readonly runner?: CliRunner
  readonly cwd: string
}

/** Raw jira CLI JSON shapes (untrusted description data). */
interface JiraIssuePayload {
  readonly key?: string
  readonly id?: number | string
  readonly fields?: {
    readonly summary?: string
    readonly status?: { readonly name?: string; readonly statusCategory?: { readonly name?: string } }
    readonly labels?: readonly string[]
  }
  readonly browseUrl?: string
}

interface JiraCommentPayload {
  readonly author?: { readonly name?: string } | string
  readonly body?: string
  readonly created?: string
}

/** Status categories that read as closed. */
const CLOSED_STATUSES = new Set(["done", "closed", "resolved", "canceled", "cancelled"])

function normalizeIssue(payload: JiraIssuePayload): Issue {
  const fields = payload.fields ?? {}
  const statusName = (fields.status?.statusCategory?.name ?? fields.status?.name ?? "").toLowerCase()
  return {
    id: typeof payload.id === "number" ? payload.id : Number.parseInt(String(payload.id ?? "0"), 10) || 0,
    key: payload.key ?? "",
    title: fields.summary ?? "",
    state: CLOSED_STATUSES.has(statusName) ? "closed" : "open",
    labels: fields.labels ?? [],
    url: payload.browseUrl ?? "",
  }
}

function authorOf(comment: JiraCommentPayload): string {
  const author = comment.author
  if (typeof author === "string") {
    return author
  }
  return author?.name ?? "unknown"
}

function normalizeComments(payloads: readonly JiraCommentPayload[]): readonly IssueComment[] {
  return payloads.map((comment) => ({
    author: authorOf(comment),
    body: comment.body ?? "",
    createdAt: comment.created ?? "",
  }))
}

/** Build the jira TrackerAdapter (jira-tracker FR-001 through FR-004). */
export function createJiraTrackerAdapter(options: JiraAdapterOptions): TrackerAdapter {
  const runner = options.runner ?? defaultJiraRunner
  const cwd = options.cwd

  /** Run the jira CLI, classifying failures forge-neutrally. */
  const run = (args: string[]): string => {
    try {
      return runner(args, cwd)
    } catch (error) {
      if (error instanceof CliRunnerError) {
        throw forgeFailureError("jira", error.stderr, error.exitCode)
      }
      throw error
    }
  }

  const runJson = <T>(args: string[]): T => {
    const stdout = run(args)
    try {
      return JSON.parse(stdout) as T
    } catch {
      throw new Error(`jira CLI returned non-JSON output: ${stdout.slice(0, 200)}`)
    }
  }

  return {
    issueGet(key: string): Issue {
      return normalizeIssue(runJson<JiraIssuePayload>(["issue", "view", key, "--json"]))
    },

    issueNotes(key: string): readonly IssueComment[] {
      const comments = runJson<readonly JiraCommentPayload[]>(["issue", "comment", "list", key, "--json"])
      return normalizeComments(Array.isArray(comments) ? comments : [])
    },

    issueAddLabels(): MutationOutcome {
      // jira-tracker FR-001: operations Jira cannot express are
      // listed as unimplemented with the limitation named.
      throw new Error(
        "issueAddLabels is unimplemented on the jira tracker: the jira CLI exposes no labels-only " +
          "mutation, and the generic issue-edit contract belongs to the step-2 interfaces change. " +
          "See JIRA_COVERAGE in this module.",
      )
    },

    issueCreateChild(parent: string, title: string, body: string): MutationOutcome {
      const created = runJson<JiraIssuePayload>([
        "issue",
        "create",
        "--parent",
        parent,
        "--type",
        "Sub-task",
        "--summary",
        title,
        "--body",
        body,
      ])
      return {
        ok: true,
        url: created.browseUrl ?? null,
        steps: [`created sub-task under ${parent}`],
      }
    },

    closingKey(ref: TrackerRef): string {
      return `Resolves ${ref.key}`
    },
  }
}

/**
 * The tracker-side verb table as the jira coverage checklist
 * (jira-tracker FR-001): implemented or unimplemented with the
 * limitation named.
 */
export const JIRA_COVERAGE: readonly CoverageEntry[] = [
  { verb: "issue_get", axis: "tracker", status: "implemented" },
  { verb: "issue_notes", axis: "tracker", status: "implemented" },
  {
    verb: "issue_add_labels",
    axis: "tracker",
    status: "unimplemented",
    limitation: "the jira CLI exposes no labels-only mutation; needs the issue-edit contract from step 2",
  },
  { verb: "issue_create_child", axis: "tracker", status: "implemented" },
  { verb: "closing_key", axis: "tracker", status: "implemented" },
]
