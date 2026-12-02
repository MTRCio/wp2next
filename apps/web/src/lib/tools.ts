// The AI tools the docs and command fields switch between (docs/CONVENTIONS.md → Tool-specific
// commands: labels and order are fixed). The Claude desktop app (its Code tab) comes first: it is
// the recommended default for site owners. "claude-code" is the Claude Code CLI in a terminal.

export const TOOLS = [
  { id: "claude-desktop", label: "Claude desktop" },
  { id: "claude-code", label: "Claude Code (terminal)" },
  { id: "codex", label: "Codex" },
  { id: "cursor", label: "Cursor" },
] as const;

export type ToolId = (typeof TOOLS)[number]["id"];
export type Tool = (typeof TOOLS)[number];

/** The tool suggested to readers who haven't picked one. */
export const DEFAULT_TOOL: ToolId = "claude-desktop";

export const isToolId = (value: unknown): value is ToolId => TOOLS.some((t) => t.id === value);
export const toolLabel = (id: ToolId) => TOOLS.find((t) => t.id === id)?.label ?? id;

/**
 * Stored choices from earlier versions of the site, mapped to today's ids. "claude-code" keeps
 * its id (it still means the terminal CLI that the old "Claude Code" choice showed commands for),
 * so a returning reader's pick is kept as it was. Spelling variants are accepted defensively;
 * anything else unknown is dropped and the reader is simply asked again.
 */
const LEGACY_TOOL_IDS: Record<string, ToolId> = {
  "claude-cli": "claude-code",
  "claude-terminal": "claude-code",
  "claude-app": "claude-desktop",
  "claude-desktop-app": "claude-desktop",
};

/** A stored value → a current tool id, or null when it can't be mapped. */
export function migrateToolId(value: unknown): ToolId | null {
  if (isToolId(value)) return value;
  if (typeof value === "string" && value in LEGACY_TOOL_IDS) return LEGACY_TOOL_IDS[value];
  return null;
}

/**
 * The bold labels a docs `<!-- tools -->` block may use, in their fixed order, mapped to ids.
 * "Claude Code" (the label before the desktop app was added) still means the terminal CLI.
 */
export const TOOL_BLOCK_LABELS: Record<string, string> = {
  "Claude desktop": "claude-desktop",
  "Claude Code (terminal)": "claude-code",
  "Claude Code": "claude-code",
  Codex: "codex",
  Cursor: "cursor",
  "Other agents": "other",
};
