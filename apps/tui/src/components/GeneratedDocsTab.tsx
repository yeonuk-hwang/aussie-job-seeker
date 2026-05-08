import { useState, useCallback, forwardRef, useImperativeHandle, useEffect } from "react";
import { useCore } from "../context/CoreContext.js";
import { COLORS } from "../lib/constants.js";
import { formatStatus } from "../lib/format.js";
import { spawnInTmuxPane, buildGenerateCommand } from "../lib/tmux.js";
import type { Job, GeneratedDoc } from "@aussie-job-seeker/core";

export interface GeneratedDocsTabHandle {
  getSelectedDoc: () => { doc: GeneratedDoc | null; job: Job | null };
  openUrl: () => void;
  openOutputDir: () => void;
  applyJob: () => Promise<void>;
  regenerate: () => void;
  loadDocs: () => Promise<void>;
  moveDown: () => void;
  moveUp: () => void;
  pageDown: (pageSize: number) => void;
  pageUp: (pageSize: number) => void;
  goToTop: () => void;
  goToBottom: () => void;
}

function formatDate(ts: number | Date): string {
  const d = ts instanceof Date ? ts : new Date(ts);
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function statusColor(status: string | null | undefined): string {
  switch (status) {
    case "generating":
      return COLORS.warning;
    case "completed":
      return COLORS.success;
    case "failed":
      return COLORS.error;
    default:
      return COLORS.muted;
  }
}

function statusLabel(status: string | null | undefined): string {
  switch (status) {
    case "generating":
      return "GEN";
    case "completed":
      return "OK";
    case "failed":
      return "ERR";
    default:
      return "?";
  }
}

function openPath(path: string) {
  const { spawn } = require("child_process");
  const cmd =
    process.platform === "darwin"
      ? "open"
      : process.platform === "win32"
        ? "start"
        : "xdg-open";
  spawn(cmd, [path], { detached: true, stdio: "ignore" }).unref();
}

export const GeneratedDocsTab = forwardRef<GeneratedDocsTabHandle, { onNotification: (msg: string) => void }>(
  function GeneratedDocsTab({ onNotification }, ref) {
    console.log("[GeneratedDocsTab] render start");
    const core = useCore();
    console.log("[GeneratedDocsTab] core:", core ? "present" : "null");
    const [docs, setDocs] = useState<GeneratedDoc[]>([]);
    const [selectedIndex, setSelectedIndex] = useState(0);
    const [selectedJob, setSelectedJob] = useState<Job | null>(null);

    const loadDocs = useCallback(async () => {
      if (!core) {
        console.error("[GeneratedDocsTab] core is null");
        return;
      }
      try {
        const all = await core.generatedDocs.listAll();
        console.log("[GeneratedDocsTab] loaded", all.length, "docs");
        setDocs(all);
      } catch (err) {
        console.error("[GeneratedDocsTab] loadDocs failed:", err);
        setDocs([]);
      }
    }, [core]);

    // Load on mount
    useEffect(() => {
      loadDocs();
    }, [loadDocs]);

    // Auto-refresh while any docs are in "generating" status (e.g. tmux-pane generation)
    useEffect(() => {
      const hasGenerating = docs.some((d) => d.status === "generating");
      if (!hasGenerating) return;

      const interval = setInterval(() => {
        loadDocs();
      }, 2000);

      return () => clearInterval(interval);
    }, [docs, loadDocs]);

    const clampIndex = useCallback(
      (idx: number) => Math.max(0, Math.min(docs.length - 1, idx)),
      [docs.length],
    );

    const selectedDoc = docs[selectedIndex] || null;

    // Fetch the actual Job from DB whenever selection changes
    useEffect(() => {
      if (!selectedDoc?.job_id || !core) {
        setSelectedJob(null);
        return;
      }
      core.jobs.getById(selectedDoc.job_id).then((job) => {
        setSelectedJob(job);
      });
    }, [selectedDoc?.job_id, core]);

    useImperativeHandle(ref, () => ({
      getSelectedDoc: () => ({ doc: selectedDoc, job: selectedJob }),
      openUrl: () => {
        if (selectedJob?.url) {
          openPath(selectedJob.url);
          onNotification(`Opened ${selectedJob.position}`);
        } else {
          onNotification("No URL available");
        }
      },
      openOutputDir: () => {
        if (selectedDoc?.output_dir) {
          openPath(selectedDoc.output_dir);
          onNotification(`Opened ${selectedDoc.output_dir}`);
        } else {
          onNotification("No output directory");
        }
      },
      applyJob: async () => {
        if (!selectedJob?.id || !core) {
          onNotification("No job selected");
          return;
        }
        try {
          const current = await core.jobApplications.getCurrentStatus(selectedJob.id);
          if (!current) {
            await core.jobApplications.transitionStatus(selectedJob.id, "applied");
            onNotification(`Applied to ${selectedJob.position}`);
          } else {
            onNotification(`Already applied: ${current}`);
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          onNotification(`Apply failed: ${msg}`);
        }
      },
      regenerate: () => {
        if (!selectedJob?.id || !core) {
          onNotification("No job selected");
          return;
        }

        // Prefer tmux pane for visible logs, fall back to inline.
        const cwd = process.cwd();
        const command = buildGenerateCommand(cwd, selectedJob.id);

        if (spawnInTmuxPane(command)) {
          onNotification(`Regenerating in tmux pane: ${selectedJob.position}`);

          // Poll DB for completion
          const pollInterval = setInterval(async () => {
            try {
              const doc = await core.generatedDocs.getByJobId(selectedJob.id);
              if (doc && doc.status !== "generating") {
                clearInterval(pollInterval);
                await loadDocs();
                if (doc.status === "completed") {
                  onNotification(`Regenerated: ${selectedJob.position}`);
                } else {
                  onNotification(`Regenerate failed: ${doc.error_message || "Unknown error"}`);
                }
              }
            } catch {
              // Retry on next poll
            }
          }, 2000);

          setTimeout(() => {
            clearInterval(pollInterval);
            loadDocs();
          }, 600000);

          return;
        }

        // Fallback: inline regeneration
        onNotification(`Regenerating for ${selectedJob.position}…`);
        core.cv
          .generateBoth(selectedJob.id)
          .then(async (result) => {
            await core.generatedDocs.complete(
              selectedDoc?.id!,
              result.cv.pdfPath,
              result.cv.yamlPath,
              result.coverLetter.pdfPath,
              result.coverLetter.typPath,
            );
            await loadDocs();
            onNotification(`Regenerated: ${selectedJob.position}`);
          })
          .catch(async (err) => {
            const msg = err instanceof Error ? err.message : String(err);
            if (selectedDoc?.id) {
              await core.generatedDocs.fail(selectedDoc.id, msg);
            }
            await loadDocs();
            onNotification(`Regenerate failed: ${msg}`);
          });
      },
      loadDocs,
      moveDown: () => setSelectedIndex((i) => clampIndex(i + 1)),
      moveUp: () => setSelectedIndex((i) => clampIndex(i - 1)),
      pageDown: (pageSize: number) => setSelectedIndex((i) => clampIndex(i + pageSize)),
      pageUp: (pageSize: number) => setSelectedIndex((i) => clampIndex(i - pageSize)),
      goToTop: () => setSelectedIndex(0),
      goToBottom: () => setSelectedIndex(clampIndex(99999)),
    }));

    if (docs.length === 0) {
      return (
        <box flexGrow={1} justifyContent="center" alignItems="center">
          <text fg={COLORS.muted}>No generated documents yet. Press 'c' on a job to generate CV & Cover Letter.</text>
        </box>
      );
    }

    return (
      <box flexDirection="row" flexGrow={1}>
        {/* Left: doc list */}
        <box width="50%" flexDirection="column">
          <box paddingX={1} height={1}>
            <text fg={COLORS.primary} bold>
              Generated Documents: {docs.length}
            </text>
          </box>
          <box flexDirection="column" flexGrow={1}>
            {docs.map((doc, idx) => {
              const isSelected = idx === selectedIndex;
              const stColor = statusColor(doc.status);
              const stLabel = statusLabel(doc.status);
              return (
                <box
                  key={doc.id}
                  height={1}
                  paddingX={1}
                  backgroundColor={isSelected ? COLORS.selection : undefined}
                >
                  <text
                    fg={isSelected ? COLORS.selectionFg : COLORS.fg}
                    bold={isSelected}
                  >
                    <text fg={stColor} bold>[{stLabel}]</text>
                    {" "}
                    {String(doc.job_id).padStart(4, " ")}
                    {"  "}
                    {(selectedJob?.company_name || "Unknown").padEnd(18, " ")}
                    {"  "}
                    {(selectedJob?.position || "Unknown").padEnd(30, " ").substring(0, 30)}
                    {"  "}
                    {formatDate(doc.generated_at)}
                  </text>
                </box>
              );
            })}
          </box>
        </box>

        {/* Right: preview pane */}
        <box width="50%" flexDirection="column" paddingX={1}>
          {selectedDoc && (
            <>
              <box height={1} marginBottom={1}>
                <text fg={COLORS.primary} bold>
                  {selectedJob?.position || "Unknown"}
                </text>
              </box>
              <box height={1}>
                <text fg={COLORS.muted}>Company: </text>
                <text fg={COLORS.fg}>{selectedJob?.company_name || "Unknown"}</text>
              </box>
              <box height={1}>
                <text fg={COLORS.muted}>Status: </text>
                <text fg={statusColor(selectedDoc.status)} bold>
                  {(selectedDoc.status || "unknown").toUpperCase()}
                </text>
              </box>
              {selectedDoc.error_message && (
                <box height={1}>
                  <text fg={COLORS.muted}>Error: </text>
                  <text fg={COLORS.error}>{selectedDoc.error_message}</text>
                </box>
              )}
              <box height={1}>
                <text fg={COLORS.muted}>Generated: </text>
                <text fg={COLORS.fg}>{formatDate(selectedDoc.generated_at)}</text>
              </box>
              {selectedJob && (
                <box height={1}>
                  <text fg={COLORS.muted}>Apply Status: </text>
                  <text fg={COLORS.fg}>{formatStatus(selectedJob)}</text>
                </box>
              )}
              <box height={1} marginTop={1}>
                <text fg={COLORS.secondary} bold>CV</text>
              </box>
              <box height={1}>
                <text fg={COLORS.muted}>PDF: </text>
                <text fg={COLORS.fg}>{selectedDoc.cv_pdf_path || "—"}</text>
              </box>
              <box height={1} marginTop={1}>
                <text fg={COLORS.secondary} bold>Cover Letter</text>
              </box>
              <box height={1}>
                <text fg={COLORS.muted}>PDF: </text>
                <text fg={COLORS.fg}>{selectedDoc.cover_letter_pdf_path || "—"}</text>
              </box>
              <box height={1} marginTop={1}>
                <text fg={COLORS.muted}>Output Dir: </text>
                <text fg={COLORS.success}>{selectedDoc.output_dir}</text>
              </box>
            </>
          )}
        </box>
      </box>
    );
  },
);
