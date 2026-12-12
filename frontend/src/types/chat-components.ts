import type { ChatMessage, ChatSession, Citation } from "./chat";
import type { DocumentSummary } from "./documents";

export interface ChatSidebarProps {
  sessions: ChatSession[] | null;
  activeId: string | null;
  onSelect: (id: string) => void;
  onNew: () => void;
  onDelete: (id: string) => void;
}

export interface CitationChipProps {
  n: number;
  citation: Citation;
}

export interface SourceHeadingProps {
  citation: Citation;
}

export interface CitedTextProps {
  text: string;
  citations: Citation[];
}

export interface ComposerProps {
  value: string;
  onChange: (v: string) => void;
  onSubmit: (text: string) => void;
  disabled: boolean;
}

export interface UserBubbleProps {
  content: string;
}

export interface AssistantMessageProps {
  message: ChatMessage;
}

export interface MessageListProps {
  messages: ChatMessage[];
  pendingQuestion: string | null;
}

export interface ScopePickerProps {
  documents: DocumentSummary[];
  selected: string[];
  onChange: (ids: string[]) => void;
  readOnly?: boolean;
}
