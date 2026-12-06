/**
 * glab adapter: the GitLab implementations of the ForgeAdapter
 * and TrackerAdapter surfaces (RFC #1325 verb table). Implements
 * the fork-local scaffold interfaces in
 * `./forge-adapter-types.ts` pending the upstream step-2 change
 * (design D1, fork-local exception).
 *
 * Hard-won API knowledge from the #1326 prototype lives here in
 * TypeScript instead of skill prose (design D2):
 * - project paths are URL-encoded (`group%2Fsub%2Frepo`) in
 *   every API path
 * - self-hosted hosts are configured once via
 *   `glab auth login --hostname <host>`; this adapter never
 *   invents host configuration
 * - notes paginate (`per_page` + `page`) and discussions group
 *   threads; all pages are merged before normalization
 *   (gitlab-adapters FR-003)
 * - `jobs/<id>/retry` returns 403 for pending jobs; the remedy
 *   is cancel-then-retry (gitlab-adapters FR-004)
 *
 * All CLI access goes through the injected CliRunner — no shell
 * interpolation, arguments passed as discrete array elements.
 * Untrusted forge content crossing this boundary keeps its
 * untrusted-content treatment upstream (Principle V).
 */

import { execFileSync } from "node:child_process"

import { forgeFailureError } from "./forge-error.js"
import { CliRunnerError } from "./forge-adapter-types.js"
import type {
  ChangeRequest,
  ChangeRequestDiff,
  ChangeRequestDiffFile,
  Check,
  CliRunner,
  CoverageEntry,
  FailedRunLogs,
  ForgeAdapter,
  Issue,
  IssueComment,
  MutationOutcome,
  ReviewThread,
  ThreadReply,
  TrackerAdapter,
  TrackerRef,
} from "./forge-adapter-types.js"

/**
 * Default glab runner using execFileSync (no shell
 * interpolation). Rethrows as CliRunnerError with normalized
 * signals (stderr text, exit code, spawn code) so the
 * forge-neutral classifier sees every signal.
 */
export const defaultGlabRunner: CliRunner = (args: string[], cwd: string): string => {
  try {
    return execFileSync("glab", args, { cwd, encoding: "utf-8", stdio: ["pipe", "pipe", "pipe"] }).trim()
  } catch (error) {
    throw toCliRunnerError(error, "glab")
  }
}

/** Normalize an execFileSync failure into a CliRunnerError. */
function toCliRunnerError(error: unknown, cli: string): CliRunnerError {
  const err = error as { stderr?: Buffer | string; status?: number; code?: number | string; message?: string }
  const stderr = typeof err.stderr === "string" ? err.stderr : err.stderr?.toString("utf-8") ?? ""
  const exitCode = typeof err.status === "number" ? err.status : undefined
  const spawnCode = typeof err.code === "string" ? err.code : undefined
  return new CliRunnerError(`${cli} failed: ${err.message ?? String(error)}`, { stderr, exitCode, spawnCode })
}

/** Resolved GitLab project: host plus raw and encoded paths. */
export interface GitlabProject {
  readonly host: string
  readonly projectPath: string
  readonly encodedProjectPath: string
}

/**
 * Resolve the GitLab project from an origin remote URL
 * (gitlab-adapters FR-002). Accepts scp-like
 * (`git@host:group/sub/repo.git`), ssh://, and https:// forms.
 * Nested groups are preserved. Fails closed on unresolvable
 * remotes with an actionable message.
 *
 * @param originUrl The `origin` remote URL.
 * @returns The host and the project path, URL-encoded with %2F.
 * @throws Error when the URL carries no project path.
 */
export function resolveGitlabProject(originUrl: string): GitlabProject {
  const trimmed = originUrl.trim()

  if (/^[a-z]+:\/\//i.test(trimmed)) {
    const withoutScheme = trimmed.replace(/^[a-z]+:\/\//i, "")
    const slash = withoutScheme.indexOf("/")
    if (slash < 0) {
      return unresolvable(trimmed)
    }
    const host = withoutScheme.slice(0, slash).replace(/^[^@]*@/, "").replace(/:\d+$/, "")
    return buildProject(host, withoutScheme.slice(slash + 1))
  }

  // scp-like: git@host:group/sub/repo.git
  const colon = trimmed.indexOf(":")
  if (colon > 0) {
    const host = trimmed.slice(0, colon).replace(/^[^@]*@/, "")
    return buildProject(host, trimmed.slice(colon + 1))
  }

  return unresolvable(trimmed)
}

function buildProject(host: string, path: string): GitlabProject {
  const cleaned = path.replace(/^\/+/, "").replace(/\.git$/, "")
  const segments = cleaned.split("/")
  if (segments.length < 2 || segments.some((segment) => segment.length === 0)) {
    return unresolvable(`${host}/${path}`)
  }
  return {
    host,
    projectPath: cleaned,
    encodedProjectPath: segments.map(encodeURIComponent).join("%2F"),
  }
}

function unresolvable(originUrl: string): never {
  throw new Error(
    `Cannot resolve a GitLab project from origin remote "${originUrl}". ` +
      "Expected forms: git@gitlab.example.com:group/sub/repo.git, " +
      "ssh://git@gitlab.example.com/group/sub/repo.git, or " +
      "https://gitlab.example.com/group/sub/repo.git",
  )
}

/** Adapter dependencies, all injected (Principle IV). */
export interface GitlabAdapterOptions {
  readonly runner?: CliRunner
  readonly cwd: string
  /** The `origin` remote URL; resolved once and cached. */
  readonly origin: string
  /** Page size for paginated reads; GitLab caps at 100. */
  readonly perPage?: number
}

/** Shared glab-api plumbing for both adapters. */
class GitlabApi {
  private readonly project: GitlabProject
  private readonly perPage: number

  constructor(
    private readonly runner: CliRunner,
    private readonly cwd: string,
    origin: string,
    perPage = 100,
  ) {
    this.project = resolveGitlabProject(origin)
    this.perPage = perPage
  }

  /** Run `glab api <path>` and parse JSON. */
  api(path: string): unknown {
    return this.parse(this.run(["api", path]))
  }

  /** Run a mutating `glab api` call with discrete form fields. */
  apiForm(method: "POST" | "PUT", path: string, fields: readonly string[] = []): unknown {
    const args = ["api", "-X", method, path, ...fields.flatMap((field) => ["-f", field])]
    const stdout = this.run(args)
    return stdout === "" ? {} : this.parse(stdout)
  }

  /** Run `glab api <path>` returning raw text (job traces are not JSON). */
  apiText(path: string): string {
    return this.run(["api", path])
  }

  /** Paginate a list endpoint, merging every page (FR-003). */
  apiAll<T>(path: string): T[] {
    const merged: T[] = []
    let page = 1
    for (;;) {
      const separator = path.includes("?") ? "&" : "?"
      const rows = this.api(`${path}${separator}per_page=${this.perPage}&page=${page}`) as T[]
      if (!Array.isArray(rows)) {
        throw new Error(`glab api ${path} page ${page} did not return an array`)
      }
      merged.push(...rows)
      if (rows.length < this.perPage) {
        return merged
      }
      page += 1
    }
  }

  private run(args: string[]): string {
    try {
      return this.runner(args, this.cwd)
    } catch (error) {
      throw this.failure(error)
    }
  }

  private parse(stdout: string): unknown {
    try {
      return JSON.parse(stdout) as unknown
    } catch {
      throw new Error(`glab api returned non-JSON output: ${stdout.slice(0, 200)}`)
    }
  }

  private readonly failure = (error: unknown): Error => {
    if (error instanceof CliRunnerError) {
      return forgeFailureError("glab", error.stderr, error.exitCode)
    }
    return error instanceof Error ? error : new Error(String(error))
  }

  get encodedProjectPath(): string {
    return this.project.encodedProjectPath
  }
}

// ── Raw GitLab JSON shapes (untrusted description data) ──────

interface GitlabUser {
  readonly username?: string
}

interface GitlabNote {
  readonly body?: string
  readonly created_at?: string
  readonly author?: GitlabUser
  readonly system?: boolean
  readonly resolved?: boolean
  readonly position?: { readonly new_path?: string; readonly new_line?: number } | null
}

interface GitlabDiscussion {
  readonly id?: string
  readonly notes?: readonly GitlabNote[]
}

interface GitlabMr {
  readonly iid?: number
  readonly title?: string
  readonly author?: GitlabUser
  readonly state?: string
  readonly draft?: boolean
  readonly work_in_progress?: boolean
  readonly source_branch?: string
  readonly target_branch?: string
  readonly web_url?: string
}

interface GitlabMrChange {
  readonly new_path?: string
  readonly diff?: string
}

interface GitlabPipeline {
  readonly id?: number
}

interface GitlabJob {
  readonly id?: number
  readonly name?: string
  readonly status?: string
  readonly web_url?: string
}

interface GitlabIssue {
  readonly iid?: number
  readonly title?: string
  readonly state?: string
  readonly labels?: readonly string[]
  readonly web_url?: string
}

// ── Normalizers: raw GitLab JSON → normalized objects ────────

function usernameOf(user: GitlabUser | undefined): string {
  return user?.username ?? "unknown"
}

function normalizeChangeRequest(mr: GitlabMr): ChangeRequest {
  const rawState = mr.state ?? ""
  return {
    id: mr.iid ?? 0,
    title: mr.title ?? "",
    author: usernameOf(mr.author),
    state: rawState === "merged" ? "merged" : rawState === "closed" ? "closed" : "open",
    draft: Boolean(mr.draft ?? mr.work_in_progress),
    sourceBranch: mr.source_branch ?? "",
    targetBranch: mr.target_branch ?? "",
    url: mr.web_url ?? "",
  }
}

/** Count +/- lines of a unified diff (per-file stats are not in the MR changes payload). */
function countPatch(patch: string): { additions: number; deletions: number } {
  let additions = 0
  let deletions = 0
  for (const line of patch.split("\n")) {
    if (line.startsWith("+") && !line.startsWith("+++")) {
      additions += 1
    } else if (line.startsWith("-") && !line.startsWith("---")) {
      deletions += 1
    }
  }
  return { additions, deletions }
}

function normalizeDiff(changes: readonly GitlabMrChange[]): ChangeRequestDiff {
  const files: ChangeRequestDiffFile[] = changes
    .filter((change) => typeof change.new_path === "string")
    .map((change) => {
      const patch = change.diff ?? ""
      const { additions, deletions } = countPatch(patch)
      return { path: change.new_path as string, additions, deletions, patch }
    })
  return { files }
}

function normalizeThreads(discussions: readonly GitlabDiscussion[]): readonly ReviewThread[] {
  const threads: ReviewThread[] = []
  for (const discussion of discussions) {
    const notes = (discussion.notes ?? []).filter((note) => note.system !== true)
    if (notes.length === 0) {
      continue
    }
    const [root, ...replies] = notes
    const position = root.position ?? null
    const threadReplies: ThreadReply[] = replies.map((reply) => ({
      author: usernameOf(reply.author),
      body: reply.body ?? "",
      createdAt: reply.created_at ?? "",
    }))
    threads.push({
      id: discussion.id ?? "",
      author: usernameOf(root.author),
      file: position?.new_path ?? null,
      line: position?.new_line ?? null,
      body: root.body ?? "",
      resolved: root.resolved === undefined ? null : root.resolved,
      replies: threadReplies,
    })
  }
  return threads
}

/** GitLab job status → normalized check status + conclusion. */
const JOB_STATUS_MAP: Readonly<Record<string, { status: Check["status"]; conclusion: Check["conclusion"] }>> = {
  success: { status: "completed", conclusion: "success" },
  failed: { status: "completed", conclusion: "failure" },
  skipped: { status: "completed", conclusion: "skipped" },
  canceled: { status: "completed", conclusion: "canceled" },
  cancelled: { status: "completed", conclusion: "canceled" },
  running: { status: "in_progress", conclusion: null },
  pending: { status: "queued", conclusion: null },
  created: { status: "queued", conclusion: null },
  waiting_for_resource: { status: "queued", conclusion: null },
  preparing: { status: "queued", conclusion: null },
  manual: { status: "queued", conclusion: null },
}

function normalizeChecks(jobs: readonly GitlabJob[]): readonly Check[] {
  return jobs
    .filter((job) => typeof job.name === "string")
    .map((job) => {
      const mapped = JOB_STATUS_MAP[job.status ?? ""] ?? { status: "queued" as const, conclusion: null }
      return { name: job.name as string, status: mapped.status, conclusion: mapped.conclusion, url: job.web_url ?? "" }
    })
}

function normalizeIssue(issue: GitlabIssue): Issue {
  return {
    id: issue.iid ?? 0,
    key: String(issue.iid ?? 0),
    title: issue.title ?? "",
    state: issue.state === "closed" ? "closed" : "open",
    labels: issue.labels ?? [],
    url: issue.web_url ?? "",
  }
}

function normalizeIssueNotes(notes: readonly GitlabNote[]): readonly IssueComment[] {
  return notes
    .filter((note) => note.system !== true)
    .map((note) => ({
      author: usernameOf(note.author),
      body: note.body ?? "",
      createdAt: note.created_at ?? "",
    }))
}

// ── Forge adapter ────────────────────────────────────────────

/** Build the glab ForgeAdapter (gitlab-adapters FR-001, FR-003, FR-004). */
export function createGitlabForgeAdapter(options: GitlabAdapterOptions): ForgeAdapter {
  const api = new GitlabApi(options.runner ?? defaultGlabRunner, options.cwd, options.origin, options.perPage ?? 100)
  const mrBase = () => `projects/${api.encodedProjectPath}/merge_requests`

  /** Latest pipeline jobs for the MR (pipeline_latest row of the verb table). */
  const mrJobs = (iid: number): readonly GitlabJob[] => {
    const pipelines = api.api(`${mrBase()}/${iid}/pipelines`) as readonly GitlabPipeline[]
    if (!Array.isArray(pipelines) || pipelines.length === 0) {
      return []
    }
    const newest = pipelines.reduce((best, current) => ((current.id ?? 0) > (best.id ?? 0) ? current : best))
    const jobs = api.api(`projects/${api.encodedProjectPath}/pipelines/${newest.id}/jobs`) as readonly GitlabJob[]
    return Array.isArray(jobs) ? jobs : []
  }

  return {
    changeRequestGet(iid: number): ChangeRequest {
      return normalizeChangeRequest(api.api(`${mrBase()}/${iid}`) as GitlabMr)
    },

    changeRequestDiff(iid: number): ChangeRequestDiff {
      const payload = api.api(`${mrBase()}/${iid}/changes`) as { changes?: readonly GitlabMrChange[] }
      return normalizeDiff(payload.changes ?? [])
    },

    reviewThreads(iid: number): readonly ReviewThread[] {
      const discussions = api.apiAll<GitlabDiscussion>(`${mrBase()}/${iid}/discussions`)
      return normalizeThreads(discussions)
    },

    checks(iid: number): readonly Check[] {
      return normalizeChecks(mrJobs(iid))
    },

    failedRunLogs(iid: number): readonly FailedRunLogs[] {
      const failed = mrJobs(iid).filter((job) => job.status === "failed" || job.status === "canceled")
      return failed
        .filter((job) => typeof job.id === "number")
        .map((job) => ({
          jobName: job.name ?? "",
          url: job.web_url ?? "",
          logs: api.apiText(`projects/${api.encodedProjectPath}/jobs/${job.id}/trace`),
        }))
    },

    changeRequestNote(iid: number, body: string): MutationOutcome {
      const note = api.apiForm("POST", `${mrBase()}/${iid}/notes`, [`body=${body}`]) as { web_url?: string }
      return { ok: true, url: note.web_url ?? null, steps: [`posted note to !${iid}`] }
    },

    changeRequestRebase(iid: number): MutationOutcome {
      api.apiForm("PUT", `${mrBase()}/${iid}/rebase`)
      return { ok: true, url: null, steps: [`rebased !${iid}`] }
    },

    changeRequestMerge(iid: number): MutationOutcome {
      api.apiForm("PUT", `${mrBase()}/${iid}/merge`)
      return { ok: true, url: null, steps: [`merged !${iid}`] }
    },

    jobRetry(jobId: number): MutationOutcome {
      return retryJob(api, jobId)
    },
  }
}

/**
 * jobRetry with the 403-on-pending behavior (FR-004): GitLab
 * rejects retry of a pending job with 403; the remedy from the
 * #1326 prototype is cancel-then-retry. The sequence is reported
 * in the outcome steps.
 */
function retryJob(api: GitlabApi, jobId: number): MutationOutcome {
  const jobsPath = () => `projects/${api.encodedProjectPath}/jobs/${jobId}`
  const steps: string[] = []
  try {
    api.apiForm("POST", `${jobsPath()}/retry`)
    steps.push(`retry job ${jobId}: ok`)
    return { ok: true, url: null, steps }
  } catch (error) {
    const message = error instanceof Error ? error.message.toLowerCase() : ""
    const pending403 = message.includes("403") && (message.includes("pending") || message.includes("playable"))
    if (!pending403) {
      throw error
    }
    steps.push(`retry job ${jobId}: 403 on pending job`)
    api.apiForm("POST", `${jobsPath()}/cancel`)
    steps.push(`cancel job ${jobId}: ok`)
    api.apiForm("POST", `${jobsPath()}/retry`)
    steps.push(`retry job ${jobId}: ok after cancel`)
    return { ok: true, url: null, steps }
  }
}

// ── Tracker adapter ──────────────────────────────────────────

/** Build the glab TrackerAdapter (gitlab-adapters FR-001, FR-005). */
export function createGitlabTrackerAdapter(options: GitlabAdapterOptions): TrackerAdapter {
  const api = new GitlabApi(options.runner ?? defaultGlabRunner, options.cwd, options.origin, options.perPage ?? 100)
  const issueBase = () => `projects/${api.encodedProjectPath}/issues`

  return {
    issueGet(key: string): Issue {
      return normalizeIssue(api.api(`${issueBase()}/${key}`) as GitlabIssue)
    },

    issueNotes(key: string): readonly IssueComment[] {
      const notes = api.apiAll<GitlabNote>(`${issueBase()}/${key}/notes`)
      return normalizeIssueNotes(notes)
    },

    issueAddLabels(key: string, labels: readonly string[]): MutationOutcome {
      const issue = api.apiForm("PUT", `${issueBase()}/${key}?add_labels=${labels.join(",")}`) as GitlabIssue
      return { ok: true, url: issue.web_url ?? null, steps: [`added labels to #${key}: ${labels.join(", ")}`] }
    },

    issueCreateChild(parent: string, title: string, body: string): MutationOutcome {
      const issue = api.apiForm("POST", `${issueBase()}`, [
        `title=${title}`,
        `description=${body}\n\nParent: #${parent}`,
      ]) as GitlabIssue
      return {
        ok: true,
        url: issue.web_url ?? null,
        steps: [`created child issue for #${parent}`],
      }
    },

    closingKey(ref: TrackerRef): string {
      return `Closes #${ref.key}`
    },
  }
}

// ── Coverage checklist (design D2) ───────────────────────────

/**
 * The RFC #1325 verb table as the glab coverage checklist
 * (gitlab-adapters FR-001). Every verb is implemented or
 * explicitly listed as unimplemented with the limitation named.
 */
export const GITLAB_COVERAGE: readonly CoverageEntry[] = [
  { verb: "issue_get", axis: "tracker", status: "implemented" },
  { verb: "issue_notes", axis: "tracker", status: "implemented" },
  { verb: "issue_add_labels", axis: "tracker", status: "implemented" },
  { verb: "issue_create_child", axis: "tracker", status: "implemented" },
  { verb: "mr_get", axis: "forge", status: "implemented" },
  { verb: "mr_diff", axis: "forge", status: "implemented" },
  { verb: "mr_note", axis: "forge", status: "implemented" },
  { verb: "pipeline_latest", axis: "forge", status: "implemented" },
  { verb: "job_trace", axis: "forge", status: "implemented" },
  { verb: "mr_rebase", axis: "forge", status: "implemented" },
  { verb: "mr_merge", axis: "forge", status: "implemented" },
  { verb: "job_retry", axis: "forge", status: "implemented" },
]
