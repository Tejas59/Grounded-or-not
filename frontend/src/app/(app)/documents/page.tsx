"use client";

import { useState } from "react";
import { CircleX, Info, RotateCw } from "lucide-react";
import {
  DocumentList,
  DocumentListSkeleton,
} from "@/components/documents/document-list";
import { UploadDropzone } from "@/components/documents/upload-dropzone";
import { AuthGate } from "@/components/auth-gate";
import { Alert, AlertAction, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { api, ApiError } from "@/lib/api";
import { validatePdfFile } from "@/lib/pdf-file";
import { useDocuments } from "@/lib/use-documents";
import type { UploadNotice } from "@/types/document-components";
import type { DocumentSummary } from "@/types/documents";

const DocumentsContent = () => {
  const { documents, error, refresh, upsertLocal, removeLocal } = useDocuments();
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set());
  const [notice, setNotice] = useState<UploadNotice | null>(null);
  const existingIds = new Set((documents ?? []).map((d) => d.id));

  const markBusy = (id: string, busy: boolean) =>
    setBusyIds((prev) => {
      const next = new Set(prev);
      if (busy) next.add(id);
      else next.delete(id);
      return next;
    });

  const errorText = (err: unknown, fallback: string) => (err instanceof ApiError ? err.message : fallback);

  const handleNewVersion = async (doc: DocumentSummary, file: File) => {
    const problem = validatePdfFile(file);
    if (problem) {
      setNotice({ kind: "error", text: problem });
      return;
    }
    setNotice(null);
    markBusy(doc.id, true);
    try {
      const updated = await api.uploadNewVersion(doc.id, file);
      upsertLocal(updated);
      setNotice(
        updated.pendingVersionNumber === null
          ? { kind: "info", text: `${file.name} is identical to the current version of "${doc.title}".` }
          : {
              kind: "info",
              text: `Indexing v${updated.pendingVersionNumber} of "${doc.title}". Answers keep using the current version until it is ready.`,
            },
      );
    } catch (err) {
      setNotice({ kind: "error", text: `${file.name}: ${errorText(err, "upload failed")}` });
    } finally {
      markBusy(doc.id, false);
    }
  };

  const handleDelete = async (doc: DocumentSummary) => {
    const confirmed = window.confirm(
      `Delete "${doc.title}"? It will be removed from search, and chat answers that cited it will be removed too.`,
    );
    if (!confirmed) return;
    setNotice(null);
    markBusy(doc.id, true);
    try {
      await api.deleteDocument(doc.id);
      removeLocal(doc.id);
    } catch (err) {
      setNotice({ kind: "error", text: errorText(err, "Could not delete the document") });
    } finally {
      markBusy(doc.id, false);
    }
  };

  return (
    <section className="space-y-6">
      <div className="space-y-1">
        <h1 className="font-heading text-2xl font-semibold">Documents</h1>
        <p className="text-sm text-muted-foreground">
          Your private library. Only you can search these files, and answers
          cite the page they came from.
        </p>
      </div>

      <UploadDropzone existingIds={existingIds} onUploaded={upsertLocal} />

      {error && (
        <Alert variant="destructive">
          <CircleX />
          <AlertDescription>{error}</AlertDescription>
          <AlertAction>
            <Button variant="outline" size="sm" onClick={() => void refresh()}>
              <RotateCw data-icon="inline-start" />
              Retry
            </Button>
          </AlertAction>
        </Alert>
      )}

      {notice && (
        <Alert variant={notice.kind === "error" ? "destructive" : "default"} aria-live="polite">
          {notice.kind === "error" ? <CircleX /> : <Info />}
          <AlertDescription>{notice.text}</AlertDescription>
        </Alert>
      )}

      {documents === null ? (
        !error && <DocumentListSkeleton />
      ) : (
        <DocumentList
          documents={documents}
          busyIds={busyIds}
          onDelete={(doc) => void handleDelete(doc)}
          onNewVersion={(doc, file) => void handleNewVersion(doc, file)}
        />
      )}
    </section>
  );
};

const DocumentsPage = () => (
  <AuthGate>
    <DocumentsContent />
  </AuthGate>
);

export default DocumentsPage;