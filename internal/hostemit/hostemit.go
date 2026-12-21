// Package hostemit emits Unbound Force's host artifacts (personas,
// skills, plugin manifests) from the canonical .opencode/ tree for a
// target host, and drift-checks emitted trees against it.
package hostemit

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"sort"
	"strings"

	"gopkg.in/yaml.v3"
)

// Options carries testable parameters for Run.
type Options struct {
	// Target selects the host to emit for. Only "claude-code" is
	// supported in the pilot.
	Target string
	// Root is the repository root holding .opencode/. Defaults to
	// the current directory.
	Root string
	// Out is the directory to write the emitted tree into (or to
	// drift-check against when Check is set).
	Out string
	// Check compares without writing and reports drift instead.
	Check bool
	// Stdout and Stderr receive the summary and drift report.
	Stdout io.Writer
	Stderr io.Writer
}

// DriftError reports files that are missing or differ in a checked
// emitted tree. Exit code mapping happens at the command layer.
type DriftError struct {
	Files []string
}

func (e *DriftError) Error() string {
	return fmt.Sprintf("emit drift: %d file(s) differ or missing (%s)", len(e.Files), strings.Join(e.Files, ", "))
}

// persona is the frontmatter subset hostemit reads.
type persona struct {
	Description string         `yaml:"description"`
	Mode        string         `yaml:"mode"`
	Temperature *float64       `yaml:"temperature"`
	Permission  map[string]any `yaml:"permission"`
}

// parsePersona splits a persona file into frontmatter and body.
func parsePersona(raw []byte) (persona, string, error) {
	text := string(raw)
	if !strings.HasPrefix(text, "---\n") {
		return persona{}, "", fmt.Errorf("persona missing frontmatter start marker")
	}
	rest := text[len("---\n"):]
	idx := strings.Index(rest, "\n---\n")
	if idx < 0 {
		return persona{}, "", fmt.Errorf("persona missing frontmatter end marker")
	}
	fm, body := rest[:idx], rest[idx+len("\n---\n"):]
	var p persona
	if err := yaml.Unmarshal([]byte(fm), &p); err != nil {
		return persona{}, "", fmt.Errorf("frontmatter: %w", err)
	}
	return p, body, nil
}

// ccDenyTools maps a persona's opencode permission deny set onto
// Claude Code tool names, and reports whether the persona carries a
// read-only posture.
func ccDenyTools(p persona) (disallowed []string, readOnly bool) {
	deny := map[string]bool{}
	bashAll := false
	for tool, v := range p.Permission {
		switch vv := v.(type) {
		case string:
			if strings.TrimSpace(vv) == "deny" {
				deny[tool] = true
			}
		case map[string]any:
			if tool == "bash" {
				if s, ok := vv["*"].(string); ok && strings.TrimSpace(s) == "deny" {
					bashAll = true
				}
			}
		}
	}
	mapping := map[string][]string{
		"edit":     {"Edit", "Write", "NotebookEdit"},
		"write":    {"Write"},
		"patch":    {"Edit"},
		"bash":     {"Bash"},
		"webfetch": {"WebFetch"},
		"question": {"AskUserQuestion"},
		"task":     {"Task"},
	}
	readOnly = deny["edit"] || deny["write"] || deny["patch"] || bashAll
	seen := map[string]bool{}
	add := func(t string) {
		if !seen[t] {
			seen[t] = true
			disallowed = append(disallowed, t)
		}
	}
	for tool := range deny {
		for _, t := range mapping[tool] {
			add(t)
		}
	}
	if bashAll {
		add("Bash")
	}
	sort.Strings(disallowed)
	return disallowed, readOnly
}

func renderCCAgent(name string, p persona, body string) []byte {
	desc := strings.Join(strings.Fields(p.Description), " ")
	dis, readOnly := ccDenyTools(p)
	var b bytes.Buffer
	b.WriteString("---\n")
	fmt.Fprintf(&b, "name: %s\n", name)
	fmt.Fprintf(&b, "description: %q\n", desc)
	if len(dis) > 0 {
		fmt.Fprintf(&b, "disallowedTools: %s\n", strings.Join(dis, ", "))
	}
	if readOnly {
		b.WriteString("permissionMode: plan\n")
	}
	b.WriteString("---\n")
	b.WriteString(body)
	return b.Bytes()
}

const ccPluginManifest = `{
  "name": "unbound-force",
  "version": "0.1.0-dev",
  "description": "Unbound Force agent personas, skills, and council tooling for Claude Code",
  "author": { "name": "Great-Lakes-UFengers" },
  "license": "Apache-2.0",
  "homepage": "https://github.com/Great-Lakes-UFengers/uf-claude-code"
}
`

const ccMarketplaceManifest = `{
  "name": "great-lakes-ufengers",
  "owner": { "name": "Great-Lakes-UFengers" },
  "plugins": [
    {
      "name": "unbound-force",
      "source": "./",
      "description": "Unbound Force personas, skills, and council tooling"
    }
  ]
}
`

// emittedFile is one file the target would receive.
type emittedFile struct {
	rel  string
	data []byte
}

func collectEmitted(root, target string) ([]emittedFile, error) {
	if target != "claude-code" {
		return nil, fmt.Errorf("unsupported target %q (supported: claude-code)", target)
	}
	var out []emittedFile

	agentDir := filepath.Join(root, ".opencode", "agents")
	entries, err := os.ReadDir(agentDir)
	if err != nil {
		return nil, fmt.Errorf("read agents: %w", err)
	}
	for _, e := range entries {
		if e.IsDir() || !strings.HasSuffix(e.Name(), ".md") {
			continue
		}
		name := strings.TrimSuffix(e.Name(), ".md")
		raw, err := os.ReadFile(filepath.Join(agentDir, e.Name()))
		if err != nil {
			return nil, fmt.Errorf("read persona %s: %w", e.Name(), err)
		}
		p, body, err := parsePersona(raw)
		if err != nil {
			return nil, fmt.Errorf("persona %s: %w", e.Name(), err)
		}
		out = append(out, emittedFile{
			rel:  filepath.Join(".claude", "agents", e.Name()),
			data: renderCCAgent(name, p, body),
		})
	}

	skillRoot := filepath.Join(root, ".opencode", "skills")
	skills, err := os.ReadDir(skillRoot)
	if err != nil {
		return nil, fmt.Errorf("read skills: %w", err)
	}
	for _, e := range skills {
		if !e.IsDir() {
			continue
		}
		skillFile := filepath.Join(skillRoot, e.Name(), "SKILL.md")
		data, err := os.ReadFile(skillFile)
		if err != nil {
			return nil, fmt.Errorf("read skill %s: %w", e.Name(), err)
		}
		out = append(out, emittedFile{
			rel:  filepath.Join(".claude", "skills", e.Name(), "SKILL.md"),
			data: data,
		})
	}

	out = append(out,
		emittedFile{rel: filepath.Join(".claude-plugin", "plugin.json"), data: []byte(ccPluginManifest)},
		emittedFile{rel: filepath.Join(".claude-plugin", "marketplace.json"), data: []byte(ccMarketplaceManifest)},
	)

	sort.Slice(out, func(i, j int) bool { return out[i].rel < out[j].rel })
	return out, nil
}

func validateJSON() error {
	var any json.RawMessage
	if err := json.Unmarshal([]byte(ccPluginManifest), &any); err != nil {
		return err
	}
	return json.Unmarshal([]byte(ccMarketplaceManifest), &any)
}

// Run executes the emit (or drift check) and prints a summary.
func Run(o Options) error {
	stdout, stderr := o.Stdout, o.Stderr
	if stdout == nil {
		stdout = io.Discard
	}
	if stderr == nil {
		stderr = io.Discard
	}
	root := o.Root
	if root == "" {
		v, err := os.Getwd()
		if err != nil {
			return fmt.Errorf("resolve root: %w", err)
		}
		root = v
	}
	outDir := o.Out
	if outDir == "" {
		outDir = filepath.Join(root, "evaluation", "emit", o.Target)
	}
	if err := validateJSON(); err != nil {
		return fmt.Errorf("embedded manifests invalid: %w", err)
	}
	files, err := collectEmitted(root, o.Target)
	if err != nil {
		return err
	}
	if o.Check {
		var drift []string
		for _, f := range files {
			got, err := os.ReadFile(filepath.Join(outDir, f.rel))
			if err != nil {
				drift = append(drift, f.rel+" (missing)")
				continue
			}
			if !bytes.Equal(got, f.data) {
				drift = append(drift, f.rel)
			}
		}
		if len(drift) > 0 {
			for _, d := range drift {
				fmt.Fprintf(stderr, "DRIFT %s\n", d)
			}
			return &DriftError{Files: drift}
		}
		fmt.Fprintf(stdout, "hostemit: %d files up to date in %s\n", len(files), outDir)
		return nil
	}
	for _, f := range files {
		dst := filepath.Join(outDir, f.rel)
		if err := os.MkdirAll(filepath.Dir(dst), 0o755); err != nil {
			return fmt.Errorf("mkdir %s: %w", filepath.Dir(dst), err)
		}
		if err := os.WriteFile(dst, f.data, 0o644); err != nil {
			return fmt.Errorf("write %s: %w", dst, err)
		}
	}
	fmt.Fprintf(stdout, "hostemit: emitted %d files to %s\n", len(files), outDir)
	return nil
}
