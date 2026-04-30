/**
 * Spawn a child process with stdin detached from the terminal.
 * This prevents the child from altering the parent's TTY settings
 * (e.g. raw mode, echo), which breaks OpenTUI keyboard input.
 */
export async function spawnQuiet(
  cmd: string[],
  options?: { cwd?: string; env?: Record<string, string | undefined> },
): Promise<{ exitCode: number; stdout: string; stderr: string }> {
  const proc = Bun.spawn(cmd, {
    stdout: "pipe",
    stderr: "pipe",
    stdin: "ignore", // do NOT inherit stdin — critical for TTY isolation
    ...options,
  });

  const [stdout, stderr] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
  ]);

  const exitCode = await proc.exited;
  return { exitCode, stdout, stderr };
}
