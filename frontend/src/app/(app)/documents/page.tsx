"use client";

import { CircleX, RotateCw } from "lucide-react";
import {
  DocumentList,
  DocumentListSkeleton,
} from "@/components/documents/document-list";
import { UploadDropzone } from "@/components/documents/upload-dropzone";
import { AuthGate } from "@/components/auth-gate";
import { Alert, AlertAction, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useDocuments } from "@/lib/use-documents";

const DocumentsContent = () => {
  const { documents, error, refresh, upsertLocal } = useDocuments();
  const existingIds = new Set((documents ?? []).map((d) => d.id));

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

      {documents === null ? (
        !error && <DocumentListSkeleton />
      ) : (
        <DocumentList documents={documents} />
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