"use client";

import { useState } from "react";
import { CircleX, RotateCw } from "lucide-react";
import {
  DocumentList,
  DocumentListSkeleton,
} from "@/components/documents/document-list";
import { UploadDropzone } from "@/components/documents/upload-dropzone";
import { AuthGate } from "@/components/auth-gate";
import { Alert, AlertAction, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { api, ApiError } from "@/lib/api";
import { useDocuments } from "@/lib/use-documents";
import type { DocumentSummary } from "@/types/documents";

const DocumentsContent = () => {
  const { documents, error, refresh, upsertLocal, removeLocal } = useDocuments();
  const [deletingIds, setDeletingIds] = useState<Set<string>>(new Set());
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const existingIds = new Set((documents ?? []).map((d) => d.id));

  const handleDelete = async (doc: DocumentSummary) => {
    const confirmed = window.confirm(
      `Delete "${doc.title}"? It will be removed from search, and chat answers that cited it will be removed too.`,
    );
    if (!confirmed) return;
    setDeleteError(null);
    setDeletingIds((prev) => new Set(prev).add(doc.id));
    try {
      await api.deleteDocument(doc.id);
      removeLocal(doc.id);
    } catch (err) {
      setDeleteError(err instanceof ApiError ? err.message : "Could not delete the document");
    } finally {
      setDeletingIds((prev) => {
        const next = new Set(prev);
        next.delete(doc.id);
        return next;
      });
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

      {deleteError && (
        <Alert variant="destructive">
          <CircleX />
          <AlertDescription>{deleteError}</AlertDescription>
        </Alert>
      )}

      {documents === null ? (
        !error && <DocumentListSkeleton />
      ) : (
        <DocumentList documents={documents} deletingIds={deletingIds} onDelete={(doc) => void handleDelete(doc)} />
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