"use client";

import type { FormEvent, KeyboardEvent } from "react";
import { ArrowUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

const MAX = 2000;

export const Composer = ({
  value,
  onChange,
  onSubmit,
  disabled,
}: {
  value: string;
  onChange: (v: string) => void;
  onSubmit: (text: string) => void;
  disabled: boolean;
}) => {
  const text = value.trim();
  const canSend = !disabled && text.length > 0 && value.length <= MAX;

  function submit(e?: FormEvent) {
    e?.preventDefault();
    if (canSend) onSubmit(text);
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submit();
    }
  }

  return (
    <form onSubmit={submit} className="relative">
      <Textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={onKeyDown}
        placeholder="Ask a question about your documents…"
        aria-label="Your question"
        rows={2}
        className="max-h-48 min-h-14 resize-none pr-12"
      />
      <Button type="submit" size="icon-sm" disabled={!canSend} aria-label="Send" className="absolute right-2 bottom-2">
        <ArrowUp />
      </Button>
      {value.length > MAX * 0.9 && (
        <p className={`mt-1 text-right text-xs ${value.length > MAX ? "text-destructive" : "text-muted-foreground"}`}>
          {value.length}/{MAX}
        </p>
      )}
    </form>
  );
};
