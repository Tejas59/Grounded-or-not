"use client";

import { FileText } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { CitationChipProps, SourceHeadingProps, CitedTextProps } from "@/types/chat-components";

export const CitationChip = ({ n, citation }: CitationChipProps) => {
  return (
    <Popover>
      <PopoverTrigger
        aria-label={`Source ${n}: ${citation.documentTitle}, page ${citation.pageNumber}`}
        className="mx-0.5 inline-flex h-4 min-w-4 -translate-y-1 items-center justify-center rounded bg-muted px-1 align-baseline text-[10px] font-semibold text-muted-foreground hover:bg-primary hover:text-primary-foreground"
      >
        {n}
      </PopoverTrigger>
      <PopoverContent className="w-80 space-y-2">
        <SourceHeading citation={citation} />
        <blockquote className="border-l-2 pl-3 text-sm text-muted-foreground">{citation.excerpt}</blockquote>
      </PopoverContent>
    </Popover>
  );
};

export const SourceHeading = ({ citation }: SourceHeadingProps) => {
  return (
    <p className="flex items-center gap-1.5 text-sm font-medium">
      <FileText className="size-4 shrink-0 text-muted-foreground" />
      <span className="truncate">{citation.documentTitle}</span>
      <span className="shrink-0 font-normal text-muted-foreground">
        · page {citation.pageNumber} · v{citation.versionNumber}
      </span>
    </p>
  );
};

export const CitedText = ({ text, citations }: CitedTextProps) => {
  const parts = text.split(/(\[\d+\])/g);
  return (
    <p className="text-sm leading-relaxed whitespace-pre-wrap">
      {parts.map((part, i) => {
        const m = /^\[(\d+)\]$/.exec(part);
        const citation = m ? citations[Number(m[1]) - 1] : undefined;
        return citation ? <CitationChip key={i} n={Number(m![1])} citation={citation} /> : part;
      })}
    </p>
  );
};
