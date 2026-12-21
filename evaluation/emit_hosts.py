#!/usr/bin/env python3
"""Host-matrix emission spike: render canonical personas to the four candidate hosts.

Draft quality, not production. Emits under evaluation/host-matrix/<host>/.
"""
import json, re, sys, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / ".opencode/agents"
OUT = ROOT / "evaluation/host-matrix"

def split_frontmatter(text):
    m = re.match(r"^---\n(.*?)\n---\n(.*)$", text, re.S)
    if not m:
        return {}, text
    fm_raw, body = m.groups()
    fm = {}
    for key in ("description", "mode", "temperature"):
        mm = re.search(rf"^{key}:\s*(.+)$", fm_raw, re.M)
        if mm:
            v = mm.group(1).strip().strip('"').strip("'")
            fm[key] = v
    perm = re.search(r"^permission:\n((?:  .*\n?)+)", fm_raw, re.M)
    fm["permission_raw"] = perm.group(0) if perm else ""
    return fm, body

def parse_permission(raw):
    deny = set()
    for tool in ("edit", "write", "patch", "bash", "webfetch", "question", "task"):
        if re.search(rf"^\s+{tool}:\s*deny", raw, re.M):
            deny.add(tool)
    bash_all_deny = bool(re.search(r"bash:\n\s+\"\*\":\s*deny", raw))
    return deny, bash_all_deny

def slugify(name):
    return name.lower().replace("_", "-")

def effort(temp):
    try:
        t = float(temp)
    except (TypeError, ValueError):
        return "medium"
    return "low" if t <= 0.2 else "medium" if t <= 0.6 else "high"

def cc_disallowed(deny, bash_all_deny):
    m = {"edit": ["Edit", "Write", "NotebookEdit"], "write": ["Write"],
         "patch": ["Edit"], "bash": ["Bash"], "webfetch": ["WebFetch"], "task": ["Task"]}
    out = []
    for d in deny:
        out += m.get(d, [])
    if bash_all_deny:
        out += ["Bash"]
    seen, res = set(), []
    for x in out:
        if x not in seen:
            seen.add(x); res.append(x)
    return res

manifest = {}
for src in sorted(SRC.glob("*.md")):
    name = src.stem
    fm, body = split_frontmatter(src.read_text())
    deny, bash_all = parse_permission(fm.get("permission_raw", ""))
    desc = fm.get("description", f"Persona {name}")
    eff = effort(fm.get("temperature"))
    readonly = bool(deny & {"edit", "write", "patch"}) or bash_all

    # --- Claude Code ---
    d = OUT / "claude-code/.claude/agents"; d.mkdir(parents=True, exist_ok=True)
    dis = cc_disallowed(deny, bash_all)
    fm_lines = [f"name: {name}", f"description: {json.dumps(desc, ensure_ascii=False)}"]
    if dis:
        fm_lines.append("disallowedTools: " + ", ".join(sorted(dis)))
    if readonly:
        fm_lines.append("permissionMode: plan")
    (d / src.name).write_text("---\n" + "\n".join(fm_lines) + "\n---\n" + body)

    # --- Codex ---
    d = OUT / "codex/.codex/agents"; d.mkdir(parents=True, exist_ok=True)
    toml_desc = desc.replace("\\", "\\\\").replace('"', '\\"')
    body_toml = body.replace("\\", "\\\\").replace('"""', '\\"\\"\\"')
    (d / f"{name}.toml").write_text(
        f'name = "{name}"\n'
        f'description = "{toml_desc}"\n'
        f'model_reasoning_effort = "{eff}"\n'
        f'developer_instructions = """{body_toml}"""\n')

    # --- Pi (personas as skills; orchestration must become an extension) ---
    d = OUT / "pi/skills" / slugify(name); d.mkdir(parents=True, exist_ok=True)
    (d / "SKILL.md").write_text(
        f"---\nname: {slugify(name)}\ndescription: {json.dumps(desc, ensure_ascii=False)}\n---\n" + body)

    # --- Goose (custom agents) ---
    d = OUT / "goose/.agents/agents"; d.mkdir(parents=True, exist_ok=True)
    (d / src.name).write_text(f"---\nname: {name}\ndescription: {json.dumps(desc, ensure_ascii=False)}\n---\n" + body)

    manifest[name] = {
        "description": desc,
        "temperature": fm.get("temperature"),
        "mode": fm.get("mode"),
        "deny": sorted(deny),
        "bash_all_deny": bash_all,
        "readonly_posture": readonly,
        "codex_reasoning_effort": eff,
        "cc_disallowedTools": cc_disallowed(deny, bash_all),
        "notes": (
            ["bash pattern allowlist (dewey gate) cannot map to per-agent tools on any host; "
             "enforce via host-specific gate mechanism (pi tool_call, CC hooks, goose extension scoping)"]
            if "dewey" in fm.get("permission_raw", "") else []
        ),
    }

OUT.mkdir(parents=True, exist_ok=True)
(OUT / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
print(f"emitted {len(manifest)} personas to {OUT}")
