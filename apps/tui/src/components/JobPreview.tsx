import type { Job } from "@aussie-job-seeker/core";
import { formatJobPreview } from "../lib/format.js";
import { COLORS } from "../lib/constants.js";

interface JobPreviewProps {
  job: Job | null;
  status?: string | null;
}

export function JobPreview({ job, status }: JobPreviewProps) {
  if (!job) {
    return (
      <box
        width="50%"
        border
        borderColor={COLORS.muted}
        flexGrow={1}
        justifyContent="center"
        alignItems="center"
      >
        <text fg={COLORS.muted}>No job selected</text>
      </box>
    );
  }

  const lines = formatJobPreview(job, status);

  return (
    <box
      width="50%"
      border
      borderColor={COLORS.primary}
      flexGrow={1}
      flexDirection="column"
      style={{
        rootOptions: { backgroundColor: COLORS.bgHighlight },
      }}
    >
      <scrollbox flexGrow={1} style={{
        rootOptions: { backgroundColor: COLORS.bgHighlight },
        wrapperOptions: { backgroundColor: COLORS.bgHighlight },
        viewportOptions: { backgroundColor: COLORS.bgHighlight },
        contentOptions: { backgroundColor: COLORS.bgHighlight },
        scrollbarOptions: {
          showArrows: true,
          trackOptions: {
            foregroundColor: COLORS.primary,
            backgroundColor: COLORS.bg,
          },
        },
      }}>
        <box flexDirection="column" paddingX={1}>
          {lines.map((line, i) => (
            <text key={i} fg={COLORS.fg}>
              {line || " "}
            </text>
          ))}
        </box>
      </scrollbox>
    </box>
  );
}
