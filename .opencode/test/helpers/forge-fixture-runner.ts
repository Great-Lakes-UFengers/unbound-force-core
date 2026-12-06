/**
 * Fixture-backed CliRunner for replaying recorded CLI
 * transcripts (design D3). A transcript is one recorded CLI
 * invocation: the argv (after the binary name), and either a
 * stdout payload file, inline stdout, or a failing combination
 * of stderr file and exit code.
 *
 * Transcripts match in order: the first unconsumed transcript
 * whose argv equals the requested argv is consumed. This
 * supports repeated argv with different outcomes — the
 * cancel-then-retry sequence retries the same endpoint twice.
 *
 * The runner never touches the network: replay is fully offline
 * (Principle IV).
 */

import { readFileSync } from "node:fs"
import { join } from "node:path"

import type { CliRunner } from "../../lib/forge-adapter-types.js"
import { CliRunnerError } from "../../lib/forge-adapter-types.js"

export interface Transcript {
  readonly argv: readonly string[]
  readonly stdoutFile?: string
  readonly stdout?: string
  readonly stderrFile?: string
  readonly exitCode?: number
}

/** Load and sanitize transcripts; throws on unknown argv (fail closed). */
export function fixtureRunner(fixtureDir: string, cli: string): CliRunner {
  const transcripts = JSON.parse(readFileSync(join(fixtureDir, "transcripts.json"), "utf-8")) as readonly Transcript[]
  const consumed = new Set<number>()

  return (args: string[]): string => {
    const index = transcripts.findIndex(
      (transcript, position) =>
        !consumed.has(position) &&
        transcript.argv.length === args.length &&
        transcript.argv.every((arg, i) => arg === args[i]),
    )
    if (index < 0) {
      throw new Error(`no recorded ${cli} transcript for argv: ${JSON.stringify(args)}`)
    }
    consumed.add(index)
    const transcript = transcripts[index]

    if (transcript.exitCode !== undefined && transcript.exitCode !== 0) {
      const stderr = transcript.stderrFile
        ? readFileSync(join(fixtureDir, transcript.stderrFile), "utf-8")
        : ""
      throw new CliRunnerError(`${cli} fixture failure (exit ${transcript.exitCode})`, {
        stderr,
        exitCode: transcript.exitCode,
      })
    }
    if (transcript.stdoutFile !== undefined) {
      return readFileSync(join(fixtureDir, transcript.stdoutFile), "utf-8").trim()
    }
    return transcript.stdout ?? ""
  }
}
