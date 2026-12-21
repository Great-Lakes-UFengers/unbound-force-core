// Illustrative spike only — NOT production.
// Shows where pi's tool_call gate would enforce the read-only
// posture that opencode encodes in persona frontmatter.
// pi has no built-in subagents; dispatch determinism stays code.
import type { ExtensionAPI } from "@earendil-works/pi";

const READONLY = new Set([
  "divisor-adversary", "divisor-architect", "divisor-curator",
  "divisor-determinism", "divisor-envoy", "divisor-gaze-testing",
  "divisor-guard", "divisor-herald", "divisor-linguist",
  "divisor-scribe", "divisor-sre", "divisor-testing",
]);

export default function (pi: ExtensionAPI) {
  pi.on("tool_call", async (event, ctx) => {
    const persona = process.env.UF_PERSONA ?? "";
    if (READONLY.has(persona) && ["edit", "write", "patch"].includes(event.toolName)) {
      return { block: true, reason: `${persona} is read-only` };
    }
    return undefined;
  });
}
