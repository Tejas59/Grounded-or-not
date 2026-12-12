"use client";

import { MessageSquarePlus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { ChatSession } from "@/lib/types";
import { cn } from "@/lib/utils";

export const ChatSidebar = ({
  sessions,
  activeId,
  onSelect,
  onNew,
  onDelete,
}: {
  sessions: ChatSession[] | null;
  activeId: string | null;
  onSelect: (id: string) => void;
  onNew: () => void;
  onDelete: (id: string) => void;
}) => {
  return (
    <aside className="hidden min-h-0 flex-col gap-2 md:flex">
      <Button variant="outline" onClick={onNew} className="justify-start">
        <MessageSquarePlus data-icon="inline-start" />
        New chat
      </Button>
      <nav className="min-h-0 flex-1 space-y-0.5 overflow-y-auto" aria-label="Chats">
        {sessions === null &&
          [0, 1, 2].map((i) => <Skeleton key={i} className="mx-2 my-2 h-4" />)}
        {sessions?.length === 0 && <p className="px-2 py-2 text-xs text-muted-foreground">No chats yet.</p>}
        {sessions?.map((s) => (
          <div
            key={s.id}
            className={cn(
              "group flex items-center rounded-md text-sm hover:bg-muted",
              s.id === activeId && "bg-muted font-medium",
            )}
          >
            <button
              type="button"
              onClick={() => onSelect(s.id)}
              className="min-w-0 flex-1 truncate px-2 py-1.5 text-left"
              title={s.title}
            >
              {s.title}
            </button>
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label={`Delete chat ${s.title}`}
              onClick={() => onDelete(s.id)}
              className="mr-1 opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
            >
              <Trash2 />
            </Button>
          </div>
        ))}
      </nav>
    </aside>
  );
};
