/**
 * Utility for spawning commands in a new tmux pane.
 * When running inside tmux, this allows generation to run in a separate
 * visible pane so the user can see real-time logs.
 */

/**
 * Check whether the current process is running inside tmux.
 */
export function isInsideTmux(): boolean {
  return !!(process.env.TMUX || Bun.env.TMUX);
}

/**
 * Spawn a command in a new tmux window.
 * The window closes automatically when the command finishes.
 *
 * Returns true if the spawn was attempted (we're inside tmux), false otherwise.
 */
export function spawnInTmuxPane(command: string): boolean {
  if (!isInsideTmux()) return false;

  Bun.spawn(
    ["tmux", "new-window", command],
    {
      stdout: "ignore",
      stderr: "ignore",
      stdin: "ignore",
    },
  );

  return true;
}

/**
 * Build the CLI command string to generate CV + Cover Letter for a job.
 * Wraps in a shell that stays open after the command finishes so the user
 * can review the logs.
 *
 * IMPORTANT: Inherits the parent's NODE_ENV so the CLI uses the same
 * database as the TUI (dev vs prod sqlite files).
 */
export function buildGenerateCommand(projectRoot: string, jobId: number): string {
  const nodeEnv = process.env.NODE_ENV || Bun.env.NODE_ENV || "development";
  return `cd "${projectRoot}" && NODE_ENV=${nodeEnv} bun run apps/cli/src/index.ts generate ${jobId} --verbose; exec $SHELL`;
}
