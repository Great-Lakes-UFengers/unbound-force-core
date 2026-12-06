/**
 * FORK-LOCAL SCAFFOLD — pending the upstream step-2 change
 * (RFC #1325 review steps 1-2: ForgeAdapter/TrackerAdapter
 * interfaces, GitHub re-base, shared error table). Replace, do
 * not extend, when that change lands (design D1, fork-local
 * exception).
 *
 * Normalized object shapes and the two adapter interfaces the
 * gitlab and jira adapters implement. Raw forge/tracker JSON
 * never crosses an adapter boundary (gitlab-adapters FR-001);
 * every operation returns these normalized objects so
 * semantically identical inputs normalize identically across
 * forges (gitlab-adapters FR-007).
 *
 * This module is deliberately free of process spawning and
 * filesystem access: the adapters take an injected CliRunner
 * (Principle IV — testable in isolation via recorded fixtures).
 */

/** The injected CLI seam: runs a command, returns stdout. */
export type CliRunner = (args: string[], cwd: string) => string

/** Error thrown by a CliRunner when the invocation fails. */
export class CliRunnerError extends Error {
  readonly stderr: string
  readonly exitCode: number | undefined
  readonly spawnCode: string | undefined

  constructor(message: string, signals: { stderr?: string; exitCode?: number; spawnCode?: string }) {
    super(message)
    this.name = "CliRunnerError"
    this.stderr = signals.stderr ?? ""
    this.exitCode = signals.exitCode
    this.spawnCode = signals.spawnCode
  }
}

/** Normalized change request (pull request / merge request). */
export interface ChangeRequest {
  readonly id: number
  readonly title: string
  readonly author: string
  readonly state: "open" | "closed" | "merged"
  readonly draft: boolean
  readonly sourceBranch: string
  readonly targetBranch: string
  readonly url: string
}

/** One file of a change-request diff. */
export interface ChangeRequestDiffFile {
  readonly path: string
  readonly additions: number
  readonly deletions: number
  readonly patch: string
}

/** Normalized diff of a change request. */
export interface ChangeRequestDiff {
  readonly files: readonly ChangeRequestDiffFile[]
}

/** One reply inside a review thread. */
export interface ThreadReply {
  readonly author: string
  readonly body: string
  readonly createdAt: string
}

/** A grouped review thread (comment plus its replies). */
export interface ReviewThread {
  readonly id: string
  readonly author: string
  readonly file: string | null
  readonly line: number | null
  readonly body: string
  readonly resolved: boolean | null
  readonly replies: readonly ThreadReply[]
}

/** Normalized CI check (GitHub check run / GitLab pipeline job). */
export interface Check {
  readonly name: string
  readonly status: "queued" | "in_progress" | "completed"
  readonly conclusion: "success" | "failure" | "skipped" | "canceled" | null
  readonly url: string
}

/** Logs of one failed CI job. */
export interface FailedRunLogs {
  readonly jobName: string
  readonly url: string
  readonly logs: string
}

/** Normalized issue. */
export interface Issue {
  readonly id: number
  readonly key: string
  readonly title: string
  readonly state: "open" | "closed"
  readonly labels: readonly string[]
  readonly url: string
}

/** Normalized issue comment. */
export interface IssueComment {
  readonly author: string
  readonly body: string
  readonly createdAt: string
}

/** Outcome of a side-effect-explicit mutation. */
export interface MutationOutcome {
  readonly ok: boolean
  readonly url: string | null
  /** Steps taken, in order (e.g. cancel-then-retry sequences). */
  readonly steps: readonly string[]
}

/** Reference to a forge/tracker object, for closing keys. */
export interface TrackerRef {
  readonly key: string
}

/**
 * Forge axis (VCS operations). The RFC #1325 verb table's
 * mr_* / pipeline / job rows are the coverage checklist.
 */
export interface ForgeAdapter {
  changeRequestGet(iid: number): ChangeRequest
  changeRequestDiff(iid: number): ChangeRequestDiff
  reviewThreads(iid: number): readonly ReviewThread[]
  checks(iid: number): readonly Check[]
  failedRunLogs(iid: number): readonly FailedRunLogs[]
  changeRequestNote(iid: number, body: string): MutationOutcome
  changeRequestRebase(iid: number): MutationOutcome
  changeRequestMerge(iid: number): MutationOutcome
  jobRetry(jobId: number): MutationOutcome
}

/** Tracker axis (ticketing operations). */
export interface TrackerAdapter {
  issueGet(key: string): Issue
  issueNotes(key: string): readonly IssueComment[]
  issueAddLabels(key: string, labels: readonly string[]): MutationOutcome
  issueCreateChild(parent: string, title: string, body: string): MutationOutcome
  closingKey(ref: TrackerRef): string
}

/** One row of the coverage checklist derived from the verb table. */
export interface CoverageEntry {
  readonly verb: string
  readonly axis: "forge" | "tracker"
  readonly status: "implemented" | "unimplemented"
  /** For unimplemented rows: the limitation, named. */
  readonly limitation?: string
}
