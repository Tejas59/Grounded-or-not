"use client";

import { useRef, useState, type DragEvent } from "react";
import { CircleX, Info, LoaderCircle, Upload } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { api, ApiError } from "@/lib/api";
import type { DocumentSummary } from "@/lib/types";
import { cn } from "@/lib/utils";

// Mirrors the API's MAX_UPLOAD_MB so oversized files fail fast, before uploading.
const MAX_MB = 15;

interface UploadNotice {
  kind: "error" | "info";
  text: string;
}

function validate(file: File): string | null {
  const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
  if (!isPdf) return `${file.name}: only PDF files are supported.`;
  if (file.size > MAX_MB * 1024 * 1024) return `${file.name}: larger than ${MAX_MB} MB.`;
  return null;
}

export function UploadDropzone({
  existingIds,
  onUploaded,
}: {
  existingIds: Set<string>;
  onUploaded: (doc: DocumentSummary) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState<string | null>(null);
  const [notices, setNotices] = useState<UploadNotice[]>([]);

  async function upload(files: File[]) {
    const next: UploadNotice[] = [];
    for (const file of files) {
      const problem = validate(file);
      if (problem) {
        next.push({ kind: "error", text: problem });
        continue;
      }
      setUploading(file.name);
      try {
        const doc = await api.uploadDocument(file);
        if (existingIds.has(doc.id)) {
          next.push({ kind: "info", text: `${file.name} is already in your library as "${doc.title}".` });
        }
        onUploaded(doc);
      } catch (err) {
        next.push({
          kind: "error",
          text: `${file.name}: ${err instanceof ApiError ? err.message : "upload failed"}`,
        });
      }
    }
    setUploading(null);
    setNotices(next);
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setDragging(false);
    if (!uploading) void upload(Array.from(e.dataTransfer.files));
  }

  return (
    <div className="space-y-2">
      <Card
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          "border-2 border-dashed shadow-none ring-0 transition-colors",
          dragging ? "border-primary bg-muted" : "border-border",
        )}
      >
        <CardContent className="flex flex-col items-center gap-3 py-6 text-center">
          <div className="flex size-10 items-center justify-center rounded-full bg-muted">
            {uploading ? (
              <LoaderCircle className="size-5 animate-spin text-muted-foreground" />
            ) : (
              <Upload className="size-5 text-muted-foreground" />
            )}
          </div>
          <p className="text-sm text-muted-foreground">
            {uploading ? `Uploading ${uploading}…` : "Drag PDFs here, or"}
          </p>
          <Button disabled={uploading !== null} onClick={() => input.current?.click()}>
            Choose PDFs
          </Button>
          <p className="text-xs text-muted-foreground">
            PDF only, up to {MAX_MB} MB each. Text PDFs; scanned pages aren&apos;t read yet.
          </p>
          <input
            ref={input}
            type="file"
            accept="application/pdf,.pdf"
            multiple
            hidden
            onChange={(e) => {
              const files = Array.from(e.target.files ?? []);
              e.target.value = ""; // allow choosing the same file again
              if (files.length) void upload(files);
            }}
          />
        </CardContent>
      </Card>

      <div className="space-y-2" aria-live="polite">
        {notices.map((n, i) => (
          <Alert key={i} variant={n.kind === "error" ? "destructive" : "default"}>
            {n.kind === "error" ? <CircleX /> : <Info />}
            <AlertDescription>{n.text}</AlertDescription>
          </Alert>
        ))}
      </div>
    </div>
  );
}
