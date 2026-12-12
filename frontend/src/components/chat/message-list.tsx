"use client";

import { useEffect, useRef } from "react";
import { Info } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import type { ChatMessage } from "@/types/chat";
import { cn } from "@/lib/utils";
import { CitationChip, CitedText } from "./citation-chip";
import type { MessageListProps } from "@/types/chat-components";

const UserBubble = ({ content }: { content: string }) => {
  return (
    <div className="flex justify-end">
      <p className="max-w-[80%] rounded-2xl rounded-br-sm bg-primary px-4 py-2 text-sm whitespace-pre-wrap text-primary-foreground">
        {content}
      </p>
    </div>
  );
};

const AssistantMessage = ({ message }: { message: ChatMessage }) => {
  if (message.insufficientEvidence || message.redacted) {
    return (
      <div className="flex max-w-[85%] gap-2 rounded-2xl rounded-bl-sm border border-dashed px-4 py-3 text-sm text-muted-foreground">
        <Info className="mt-0.5 size-4 shrink-0" />
        <p className="whitespace-pre-wrap">{message.content}</p>
      </div>
    );
  }
  return (
    <div className="max-w-[85%] space-y-3 rounded-2xl rounded-bl-sm border bg-card px-4 py-3">
      <CitedText text={message.content} citations={message.citations} />
      {message.citations.length > 0 && (
        <div className="space-y-1 border-t pt-2">
          <p className="text-xs font-medium text-muted-foreground">Sources</p>
          <ul className="space-y-0.5">
            {message.citations.map((c, i) => (
              <li key={c.chunkId} className="flex items-center gap-1 text-xs text-muted-foreground">
                <CitationChip n={i + 1} citation={c} />
                <span className="truncate">{c.documentTitle}</span>
                <span className="shrink-0">· page {c.pageNumber}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};

export const MessageList = ({ messages, pendingQuestion }: MessageListProps) => {
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, pendingQuestion]);

  return (
    <div className="space-y-4">
      {messages.map((m) =>
        m.role === "user" ? <UserBubble key={m.id} content={m.content} /> : <AssistantMessage key={m.id} message={m} />,
      )}
      {pendingQuestion !== null && (
        <>
          <UserBubble content={pendingQuestion} />
          <div className={cn("max-w-[85%] space-y-2 rounded-2xl rounded-bl-sm border bg-card px-4 py-3")} aria-live="polite">
            <p className="text-xs text-muted-foreground">Searching your documents…</p>
            <Skeleton className="h-3 w-64" />
            <Skeleton className="h-3 w-48" />
          </div>
        </>
      )}
      <div ref={end} />
    </div>
  );
};
