package hostemit

import (
	"bytes"
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func fixtureRoot(t *testing.T) string {
	t.Helper()
	root := t.TempDir()
	write := func(rel, content string) {
		p := filepath.Join(root, rel)
		if err := os.MkdirAll(filepath.Dir(p), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(p, []byte(content), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	write(".opencode/agents/divisor-guard.md", `---
description: "Intent drift detector."
mode: subagent
temperature: 0.1
permission:
  edit: deny
  bash:
    "*": deny
  webfetch: deny
---
# Role: Guard

Read-only reviewer body.
`)
	write(".opencode/agents/cobalt-crush-dev.md", `---
description: >-
  Adaptive implementation
  engine.
mode: subagent
temperature: 0.4
---
# Role: Dev

Implementation body.
`)
	write(".opencode/skills/pre-flight/SKILL.md", "---\nname: pre-flight\ndescription: x\n---\nbody\n")
	return root
}

func TestRun_EmitsAgentsSkillsAndManifests(t *testing.T) {
	root := fixtureRoot(t)
	out := filepath.Join(t.TempDir(), "emit")
	var stdout, stderr bytes.Buffer
	if err := Run(Options{Target: "claude-code", Root: root, Out: out, Stdout: &stdout, Stderr: &stderr}); err != nil {
		t.Fatalf("Run: %v", err)
	}
	guard, err := os.ReadFile(filepath.Join(out, ".claude/agents/divisor-guard.md"))
	if err != nil {
		t.Fatal(err)
	}
	for _, want := range []string{"name: divisor-guard", "disallowedTools:", "Bash", "permissionMode: plan"} {
		if !strings.Contains(string(guard), want) {
			t.Errorf("guard missing %q\n%s", want, guard)
		}
	}
	worker, err := os.ReadFile(filepath.Join(out, ".claude/agents/cobalt-crush-dev.md"))
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(string(worker), "disallowedTools:") || strings.Contains(string(worker), "permissionMode:") {
		t.Errorf("worker should carry no restrictions:\n%s", worker)
	}
	if !strings.Contains(string(worker), "description: \"Adaptive implementation engine.\"") {
		t.Errorf("folded description not normalized:\n%s", worker)
	}
	if _, err := os.Stat(filepath.Join(out, ".claude/skills/pre-flight/SKILL.md")); err != nil {
		t.Errorf("skill not copied: %v", err)
	}
	for _, rel := range []string{".claude-plugin/plugin.json", ".claude-plugin/marketplace.json"} {
		raw, err := os.ReadFile(filepath.Join(out, rel))
		if err != nil {
			t.Errorf("manifest %s: %v", rel, err)
			continue
		}
		var v map[string]any
		if err := json.Unmarshal(raw, &v); err != nil {
			t.Errorf("manifest %s invalid json: %v", rel, err)
		}
	}
}

func TestRun_CheckPassesAfterEmit(t *testing.T) {
	root := fixtureRoot(t)
	out := filepath.Join(t.TempDir(), "emit")
	if err := Run(Options{Target: "claude-code", Root: root, Out: out}); err != nil {
		t.Fatal(err)
	}
	var stdout bytes.Buffer
	if err := Run(Options{Target: "claude-code", Root: root, Out: out, Check: true, Stdout: &stdout}); err != nil {
		t.Fatalf("check after emit: %v", err)
	}
}

func TestRun_CheckDetectsDrift(t *testing.T) {
	root := fixtureRoot(t)
	out := filepath.Join(t.TempDir(), "emit")
	if err := Run(Options{Target: "claude-code", Root: root, Out: out}); err != nil {
		t.Fatal(err)
	}
	path := filepath.Join(out, ".claude/agents/divisor-guard.md")
	if err := os.WriteFile(path, []byte("tampered\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	var stderr bytes.Buffer
	err := Run(Options{Target: "claude-code", Root: root, Out: out, Check: true, Stderr: &stderr})
	var de *DriftError
	if !errors.As(err, &de) {
		t.Fatalf("want DriftError, got %v", err)
	}
	if !strings.Contains(stderr.String(), "DRIFT .claude/agents/divisor-guard.md") {
		t.Errorf("drift not reported on stderr:\n%s", stderr.String())
	}
}

func TestRun_RejectsUnsupportedTarget(t *testing.T) {
	root := fixtureRoot(t)
	if err := Run(Options{Target: "goose", Root: root, Out: t.TempDir()}); err == nil {
		t.Fatal("expected error for unsupported target")
	}
}

func TestCCDenyTools_Mapping(t *testing.T) {
	cases := []struct {
		name     string
		fm       string
		want     []string
		readOnly bool
	}{
		{
			name:     "edit deny only",
			fm:       "description: x\npermission:\n  edit: deny\n",
			want:     []string{"Edit", "NotebookEdit", "Write"},
			readOnly: true,
		},
		{
			name:     "bash star deny",
			fm:       "description: x\npermission:\n  bash:\n    \"*\": deny\n",
			want:     []string{"Bash"},
			readOnly: true,
		},
		{
			name:     "task deny",
			fm:       "description: x\npermission:\n  task: deny\n",
			want:     []string{"Task"},
			readOnly: false,
		},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			p, _, err := parsePersona([]byte("---\n" + tc.fm + "---\nbody\n"))
			if err != nil {
				t.Fatal(err)
			}
			got, ro := ccDenyTools(p)
			if strings.Join(got, ",") != strings.Join(tc.want, ",") {
				t.Errorf("disallowed: got %v want %v", got, tc.want)
			}
			if ro != tc.readOnly {
				t.Errorf("readOnly: got %v want %v", ro, tc.readOnly)
			}
		})
	}
}
