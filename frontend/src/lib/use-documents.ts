"use client";

import { useCallback, useEffect, useState } from "react";
import { api, ApiError } from "./api";
import type { DocumentListResult, DocumentSummary } from "@/types/documents";

const POLL_MS = 2000;

async function fetchDocuments(): Promise<DocumentListResult> {
  try {
    return { documents: await api.listDocuments(), error: null };
  } catch (err) {
    return { documents: null, error: err instanceof ApiError ? err.message : "Could not load documents" };
  }
}

export function useDocuments() {
  const [documents, setDocuments] = useState<DocumentSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const apply = useCallback((r: DocumentListResult) => {
    if (r.documents) setDocuments(r.documents);
    setError(r.error);
  }, []);

  const refresh = useCallback(() => fetchDocuments().then(apply), [apply]);

  useEffect(() => {
    let active = true;
    void fetchDocuments().then((r) => active && apply(r));
    return () => {
      active = false;
    };
  }, [apply]);

  const processing = documents?.some((d) => d.status === "PROCESSING" || d.pendingVersionNumber !== null) ?? false;

  useEffect(() => {
    if (!processing) return;
    let active = true;
    const id = setInterval(() => {
      if (document.visibilityState === "visible") void fetchDocuments().then((r) => active && apply(r));
    }, POLL_MS);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, [processing, apply]);

  const upsertLocal = useCallback((doc: DocumentSummary) => {
    setDocuments((prev) => [doc, ...(prev ?? []).filter((d) => d.id !== doc.id)]);
  }, []);

  const removeLocal = useCallback((id: string) => {
    setDocuments((prev) => (prev ?? []).filter((d) => d.id !== id));
  }, []);

  return { documents, error, refresh, upsertLocal, removeLocal };
}
