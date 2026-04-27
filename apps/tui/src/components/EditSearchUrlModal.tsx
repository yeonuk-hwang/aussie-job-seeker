import { useState } from "react";
import { useKeyboard } from "@opentui/react";
import { COLORS } from "../lib/constants.js";

interface EditSearchUrlModalProps {
  initialUrl: string;
  initialTitle: string;
  onSave: (url: string, title: string) => void;
  onClose: () => void;
}

export function EditSearchUrlModal({ initialUrl, initialTitle, onSave, onClose }: EditSearchUrlModalProps) {
  const [url, setUrl] = useState(initialUrl);
  const [title, setTitle] = useState(initialTitle);
  const [focusedField, setFocusedField] = useState<"url" | "title">("url");

  const handleSubmit = () => {
    if (url.trim()) {
      onSave(url.trim(), title.trim());
    }
  };

  useKeyboard((key) => {
    if (key.name === "escape" || (key.ctrl && key.name === "c")) {
      onClose();
      return;
    }
    if (key.name === "return" || key.name === "enter") {
      handleSubmit();
      return;
    }
    if (key.name === "tab") {
      setFocusedField((f) => (f === "url" ? "title" : "url"));
      return;
    }
  });

  return (
    <box
      flexDirection="column"
      width={70}
      height={12}
      border
      borderColor={COLORS.warning}
      backgroundColor={COLORS.bg}
      padding={1}
    >
      <text fg={COLORS.warning}>
        <strong>Edit Search URL</strong>
      </text>
      <box height={1} />
      <box flexDirection="row" gap={1}>
        <text fg={COLORS.fg} width={8}>URL:</text>
        <input
          value={url}
          onChange={setUrl}
          placeholder="https://..."
          width={50}
          focused={focusedField === "url"}
          backgroundColor={COLORS.bgHighlight}
          textColor={COLORS.fg}
          cursorColor={COLORS.primary}
        />
      </box>
      <box height={1} />
      <box flexDirection="row" gap={1}>
        <text fg={COLORS.fg} width={8}>Title:</text>
        <input
          value={title}
          onChange={setTitle}
          placeholder="Optional title..."
          width={50}
          focused={focusedField === "title"}
          backgroundColor={COLORS.bgHighlight}
          textColor={COLORS.fg}
          cursorColor={COLORS.primary}
        />
      </box>
      <box height={1} />
      <text fg={COLORS.muted}>
        Tab: switch field  Enter: save  Esc: cancel
      </text>
    </box>
  );
}
