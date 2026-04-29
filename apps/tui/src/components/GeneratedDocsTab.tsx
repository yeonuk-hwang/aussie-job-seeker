import { useState, useCallback, forwardRef, useImperativeHandle, useMemo } from "react";
import { useGeneratedDocs } from "../context/GeneratedDocsContext.js";
import { COLORS } from "../lib/constants.js";
import type { GeneratedDocument } from "../types/generated.js";

export interface GeneratedDocsTabHandle {
  moveDown: () => void;
  moveUp: () => void;
  pageDown: (pageSize: number) => void;
  pageUp: (pageSize: number) => void;
  goToTop: () => void;
  goToBottom: () => void;
  openSelected: () => void;
  deleteSelected: () => void;
}

function formatDate(ts: number): string {
  const d = new Date(ts);
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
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
    const { documents, removeDocument, clearDocuments } = useGeneratedDocs();
    const [selectedIndex, setSelectedIndex] = useState(0);

    const clampIndex = useCallback(
      (idx: number) => Math.max(0, Math.min(documents.length - 1, idx)),
      [documents.length],
    );

    const selectedDoc = documents[selectedIndex] || null;

    useImperativeHandle(ref, () => ({
      moveDown: () => setSelectedIndex((i) => clampIndex(i + 1)),
      moveUp: () => setSelectedIndex((i) => clampIndex(i - 1)),
      pageDown: (pageSize: number) => setSelectedIndex((i) => clampIndex(i + pageSize)),
      pageUp: (pageSize: number) => setSelectedIndex((i) => clampIndex(i - pageSize)),
      goToTop: () => setSelectedIndex(0),
      goToBottom: () => setSelectedIndex(clampIndex(99999)),
      openSelected: () => {
        if (!selectedDoc) {
          onNotification("No document selected");
          return;
        }
        openPath(selectedDoc.outputDir);
        onNotification(`Opened ${selectedDoc.outputDir}`);
      },
      deleteSelected: () => {
        if (!selectedDoc) {
          onNotification("No document selected");
          return;
        }
        removeDocument(selectedDoc.id);
        setSelectedIndex((i) => clampIndex(i));
        onNotification("Removed from list");
      },
    }));

    const maxCompanyLen = useMemo(() => {
      return documents.reduce((max, d) => Math.max(max, d.companyName.length), 0);
    }, [documents]);

    if (documents.length === 0) {
      return (
        <box flexGrow={1} justifyContent="center" alignItems="center">
          <text fg={COLORS.muted}>No generated documents yet. Press 'c' on a job to generate CV & Cover Letter.</text>
        </box>
      );
    }

    return (
      <box flexDirection="row" flexGrow={1}>
        <box width="50%" flexDirection="column">
          <box paddingX={1} height={1}>
            <text fg={COLORS.primary} bold>
              Generated Documents: {documents.length}
            </text>
          </box>
          <box flexDirection="column" flexGrow={1}>
            {documents.map((doc, idx) => {
              const isSelected = idx === selectedIndex;
              const companyPadded = doc.companyName.padEnd(maxCompanyLen, " ");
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
                    {companyPadded}  {doc.jobTitle.padEnd(30, " ")}  {formatDate(doc.generatedAt)}
                  </text>
                </box>
              );
            })}
          </box>
        </box>

        {selectedDoc && (
          <box width="50%" flexDirection="column" paddingX={1}>
            <box height={1} marginBottom={1}>
              <text fg={COLORS.primary} bold>
                {selectedDoc.jobTitle}
              </text>
            </box>
            <box height={1}>
              <text fg={COLORS.muted}>Company: </text>
              <text fg={COLORS.fg}>{selectedDoc.companyName}</text>
            </box>
            <box height={1}>
              <text fg={COLORS.muted}>Generated: </text>
              <text fg={COLORS.fg}>{formatDate(selectedDoc.generatedAt)}</text>
            </box>
            <box height={1} marginTop={1}>
              <text fg={COLORS.secondary} bold>CV</text>
            </box>
            <box height={1}>
              <text fg={COLORS.muted}>PDF: </text>
              <text fg={COLORS.fg}>{selectedDoc.cvPdfPath}</text>
            </box>
            <box height={1}>
              <text fg={COLORS.muted}>YAML: </text>
              <text fg={COLORS.fg}>{selectedDoc.cvYamlPath}</text>
            </box>
            <box height={1} marginTop={1}>
              <text fg={COLORS.secondary} bold>Cover Letter</text>
            </box>
            <box height={1}>
              <text fg={COLORS.muted}>PDF: </text>
              <text fg={COLORS.fg}>{selectedDoc.coverLetterPdfPath}</text>
            </box>
            <box height={1}>
              <text fg={COLORS.muted}>YAML: </text>
              <text fg={COLORS.fg}>{selectedDoc.coverLetterYamlPath}</text>
            </box>
            <box height={1} marginTop={1}>
              <text fg={COLORS.muted}>Output Dir: </text>
              <text fg={COLORS.success}>{selectedDoc.outputDir}</text>
            </box>
          </box>
        )}
      </box>
    );
  },
);
