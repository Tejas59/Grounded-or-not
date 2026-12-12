"use client";

import { useRef, useState, type DragEvent } from "react";
import { CircleX, Info, LoaderCircle, Upload } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { api, errorMessage } from "@/lib/api";
import { MAX_UPLOAD_MB as MAX_MB, validatePdfFile as validate } from "@/lib/pdf-file";
import { cn } from "@/lib/utils";
import type { UploadDropzoneProps, UploadNotice } from "@/types/document-components";

export const UploadDropzone = ({
  existingIds,
  onUploaded,
}: UploadDropzoneProps) => {
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState<string | null>(null);
  const [notices, setNotices] = useState<UploadNotice[]>([]);

  const handleFiles = async (files: File[]) => {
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
          text: `${file.name}: ${errorMessage(err, "upload failed")}`,
        });
      }
    }
    setUploading(null);
    setNotices(next);
  };

  const handleDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    if (!uploading) void handleFiles(Array.from(e.dataTransfer.files));
  };

  return (
    <div className="space-y-2">
      <Card
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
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
              e.target.value = "";
              if (files.length) void handleFiles(files);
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
};
