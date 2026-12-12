"use client";

import Link from "next/link";
import { useRef } from "react";
import { FilePlus2, FileText, MessageSquare, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { DocumentSummary } from "@/types/documents";
import { StatusBadge } from "./status-badge";
import type { DocumentListProps, NewVersionButtonProps } from "@/types/document-components";

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

const details = (doc: DocumentSummary): string => {
  const parts: string[] = [];
  if (doc.activeVersionNumber !== null) parts.push(`v${doc.activeVersionNumber}`);
  if (doc.pageCount !== null) parts.push(`${doc.pageCount} ${doc.pageCount === 1 ? "page" : "pages"}`);
  if (doc.pendingVersionNumber !== null && doc.activeVersionNumber !== null) {
    parts.push(`v${doc.pendingVersionNumber} processing`);
  }
  parts.push(`updated ${dateFormat.format(new Date(doc.updatedAt))}`);
  return parts.join(" · ");
};

const NewVersionButton = ({ doc, disabled, onSelect }: NewVersionButtonProps) => {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={`Upload a new version of ${doc.title}`}
        title={disabled ? "A new version is processing" : "Upload new version"}
        disabled={disabled}
        onClick={() => input.current?.click()}
      >
        <FilePlus2 />
      </Button>
      <input
        ref={input}
        type="file"
        accept="application/pdf,.pdf"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) onSelect(file);
        }}
      />
    </>
  );
};

export const DocumentList = ({ documents, busyIds, onDelete, onNewVersion }: DocumentListProps) => {
  if (documents.length === 0) {
    return (
      <Card>
        <CardContent className="py-8 text-center text-sm text-muted-foreground">
          No documents yet. Upload a PDF to start asking questions about it.
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="py-0">
      <ul className="divide-y">
        {documents.map((doc) => (
          <li key={doc.id} className="flex items-start gap-3 px-4 py-3">
            <FileText className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center gap-2">
                <p className="truncate font-medium" title={doc.title}>
                  {doc.title}
                </p>
                <StatusBadge status={doc.status} />
              </div>
              <p className="text-xs text-muted-foreground">{details(doc)}</p>
              {doc.status === "PROCESSING" && (
                <p className="text-xs text-muted-foreground">
                  Reading, chunking and indexing. This usually takes a few seconds.
                </p>
              )}
              {doc.error && <p className="text-sm text-destructive">{doc.error}</p>}
            </div>
            {doc.status === "READY" && (
              <Button variant="outline" size="sm" nativeButton={false} render={<Link href="/chat" />}>
                <MessageSquare data-icon="inline-start" />
                Ask questions
              </Button>
            )}
            <NewVersionButton
              doc={doc}
              disabled={busyIds.has(doc.id) || doc.pendingVersionNumber !== null}
              onSelect={(file) => onNewVersion(doc, file)}
            />
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Delete ${doc.title}`}
              title="Delete document"
              disabled={busyIds.has(doc.id)}
              onClick={() => onDelete(doc)}
            >
              <Trash2 />
            </Button>
          </li>
        ))}
      </ul>
    </Card>
  );
};

export const DocumentListSkeleton = () => {
  return (
    <Card className="py-0">
      <ul className="divide-y">
        {[0, 1, 2].map((i) => (
          <li key={i} className="flex items-center gap-3 px-4 py-4">
            <Skeleton className="size-5 rounded" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-1/3" />
              <Skeleton className="h-3 w-1/2" />
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
};
