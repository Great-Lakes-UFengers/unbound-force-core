package main

import (
	"io"

	"github.com/spf13/cobra"
	"github.com/unbound-force/unbound-force/internal/hostemit"
)

// hostParams holds testable parameters for the host command.
type hostParams struct {
	target string
	root   string
	out    string
	check  bool
	stdout io.Writer
	stderr io.Writer
}

// runHost executes host subcommands with testable parameters.
func runHost(p hostParams) error {
	return hostemit.Run(hostemit.Options{
		Target: p.target,
		Root:   p.root,
		Out:    p.out,
		Check:  p.check,
		Stdout: p.stdout,
		Stderr: p.stderr,
	})
}

// newHostCmd creates the host command group (host emission and
// drift checks for the per-host trees).
func newHostCmd() *cobra.Command {
	cmd := &cobra.Command{
		Use:   "host",
		Short: "Emit and verify host artifacts (personas, skills, manifests)",
	}

	var (
		target string
		root   string
		out    string
		check  bool
	)
	emit := &cobra.Command{
		Use:   "emit",
		Short: "Emit the host artifact tree from .opencode/ (or drift-check it)",
		Long: `Emit the host artifact tree from the canonical .opencode/
directory for a target host. With --check, compare the emitted
tree against an existing output directory without writing and
exit non-zero on drift.`,
		Example:      "  uf host emit --target claude-code\n  uf host emit --target claude-code --out ../uf-claude-code --check",
		SilenceUsage: true,
		RunE: func(cmd *cobra.Command, args []string) error {
			return runHost(hostParams{
				target: target,
				root:   root,
				out:    out,
				check:  check,
				stdout: cmd.OutOrStdout(),
				stderr: cmd.ErrOrStderr(),
			})
		},
	}
	emit.Flags().StringVar(&target, "target", "claude-code", "host to emit for")
	emit.Flags().StringVar(&root, "root", "", "repository root containing .opencode/ (default: cwd)")
	emit.Flags().StringVar(&out, "out", "", "output directory (default: <root>/evaluation/emit/<target>)")
	emit.Flags().BoolVar(&check, "check", false, "compare without writing; exit non-zero on drift")
	cmd.AddCommand(emit)

	return cmd
}
