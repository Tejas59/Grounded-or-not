"use client";

import { ChevronDown, Files } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { DocumentSummary } from "@/lib/types";

/** Human label for a chat's scope. Empty selection = all documents. */
export function scopeLabel(selected: string[], documents: DocumentSummary[]): string {
  if (selected.length === 0) return "All documents";
  if (selected.length === 1) return documents.find((d) => d.id === selected[0])?.title ?? "1 document";
  return `${selected.length} documents`;
}

/** Picks which ready documents a new chat searches. Existing chats show their scope read-only. */
export function ScopePicker({
  documents,
  selected,
  onChange,
  readOnly,
}: {
  documents: DocumentSummary[];
  selected: string[];
  onChange: (ids: string[]) => void;
  readOnly?: boolean;
}) {
  const label = scopeLabel(selected, documents);

  if (readOnly) {
    return (
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Files className="size-3.5" /> Searching: {label}
      </p>
    );
  }

  const ready = documents.filter((d) => d.status === "READY" || d.activeVersionNumber !== null);
  const toggle = (id: string, on: boolean) =>
    onChange(on ? [...selected, id] : selected.filter((s) => s !== id));

  return (
    <Popover>
      <PopoverTrigger render={<Button variant="outline" size="sm" />}>
        <Files data-icon="inline-start" />
        Searching: {label}
        <ChevronDown data-icon="inline-end" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 space-y-1 p-2">
        <label className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-muted">
          <Checkbox checked={selected.length === 0} onCheckedChange={(on) => on && onChange([])} />
          All documents
        </label>
        <div className="my-1 border-t" />
        {ready.length === 0 && <p className="px-2 py-1.5 text-sm text-muted-foreground">No ready documents yet.</p>}
        {ready.map((d) => (
          <label key={d.id} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-muted">
            <Checkbox checked={selected.includes(d.id)} onCheckedChange={(on) => toggle(d.id, on)} />
            <span className="truncate">{d.title}</span>
          </label>
        ))}
      </PopoverContent>
    </Popover>
  );
}
