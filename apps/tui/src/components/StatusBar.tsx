import { COLORS } from "../lib/constants.js";

interface StatusBarProps {
  message?: string;
}

export function StatusBar({ message }: StatusBarProps) {
  return (
    <box
      flexDirection="row"
      height={1}
      backgroundColor={COLORS.bgHighlight}
      paddingX={1}
    >
      <text fg={COLORS.muted}>
        {message || "gt/gT/1/2/3:tab j/k:nav /:search Space:preview Enter:url x:exclude e:excluded ?:help q:quit"}
      </text>
    </box>
  );
}
