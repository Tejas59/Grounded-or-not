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
import { api, errorMessage } from "@/lib/api";
import { validatePdfFile } from "@/lib/pdf-file";
import { useDocuments } from "@/lib/use-documents";
import type { UploadNotice, VersionUpload } from "@/types/document-components";
import type { DocumentSummary } from "@/types/documents";

const versionNotice = (upload: VersionUpload, documents: DocumentSummary[]): UploadNotice | null => {
  const doc = documents.find((d) => d.id === upload.documentId);
  if (!doc) return null;
  const label = `v${upload.versionNumber} of "${upload.title}"`;
  if (doc.pendingVersionNumber === upload.versionNumber) {
    return { kind: "info", text: `Indexing ${label}. Answers keep using the current version until it is ready.` };
  }
  if (doc.activeVersionNumber === upload.versionNumber) {
    return { kind: "info", text: `${label} is ready. Answers now use this version.` };
  }
  return { kind: "error", text: doc.error ?? `${label} could not be indexed. Answers keep using the previous version.` };
};

const DocumentsContent = () => {
  const { documents, error, refresh, upsertLocal, removeLocal } = useDocuments();
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set());
  const [notice, setNotice] = useState<UploadNotice | null>(null);
  const [versionUpload, setVersionUpload] = useState<VersionUpload | null>(null);
  const existingIds = new Set((documents ?? []).map((d) => d.id));
  const shownNotice = notice ?? (versionUpload && documents ? versionNotice(versionUpload, documents) : null);

  const markBusy = (id: string, busy: boolean) =>
    setBusyIds((prev) => {
      const next = new Set(prev);
      if (busy) next.add(id);
      else next.delete(id);
      return next;
    });

  const handleNewVersion = async (doc: DocumentSummary, file: File) => {
    const problem = validatePdfFile(file);
    if (problem) {
      setVersionUpload(null);
      setNotice({ kind: "error", text: problem });
      return;
    }
    setNotice(null);
    setVersionUpload(null);
    markBusy(doc.id, true);
    try {
      const updated = await api.uploadNewVersion(doc.id, file);
      upsertLocal(updated);
      if (updated.pendingVersionNumber === null) {
        setNotice({ kind: "info", text: `${file.name} is identical to the current version of "${doc.title}".` });
      } else {
        setVersionUpload({ documentId: doc.id, title: doc.title, versionNumber: updated.pendingVersionNumber });
      }
    } catch (err) {
      setNotice({ kind: "error", text: `${file.name}: ${errorMessage(err, "upload failed")}` });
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
    setVersionUpload(null);
    markBusy(doc.id, true);
    try {
      await api.deleteDocument(doc.id);
      removeLocal(doc.id);
    } catch (err) {
      setNotice({ kind: "error", text: errorMessage(err, "Could not delete the document") });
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

      {shownNotice && (
        <Alert variant={shownNotice.kind === "error" ? "destructive" : "default"} aria-live="polite">
          {shownNotice.kind === "error" ? <CircleX /> : <Info />}
          <AlertDescription>{shownNotice.text}</AlertDescription>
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