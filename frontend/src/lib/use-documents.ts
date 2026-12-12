"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api, errorMessage } from "./api";
import type { DocumentListResult, DocumentSummary } from "@/types/documents";

const POLL_MS = 2000;

const fetchDocuments = async (): Promise<DocumentListResult> => {
  try {
    return { documents: await api.listDocuments(), error: null };
  } catch (err) {
    return { documents: null, error: errorMessage(err, "Could not load documents") };
  }
};

export const useDocuments = () => {
  const [documents, setDocuments] = useState<DocumentSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const latestRequest = useRef(0);

  const refresh = useCallback(() => {
    const requestId = ++latestRequest.current;
    return fetchDocuments().then((result) => {
      if (requestId !== latestRequest.current) return;
      if (result.documents) setDocuments(result.documents);
      setError(result.error);
    });
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const processing = documents?.some((d) => d.status === "PROCESSING" || d.pendingVersionNumber !== null) ?? false;

  useEffect(() => {
    if (!processing) return;
    const id = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, POLL_MS);
    return () => clearInterval(id);
  }, [processing, refresh]);

  const upsertLocal = useCallback(
    (doc: DocumentSummary) => {
      setDocuments((prev) => [doc, ...(prev ?? []).filter((d) => d.id !== doc.id)]);
      void refresh();
    },
    [refresh],
  );

  const removeLocal = useCallback(
    (id: string) => {
      setDocuments((prev) => (prev ?? []).filter((d) => d.id !== id));
      void refresh();
    },
    [refresh],
  );

  return { documents, error, refresh, upsertLocal, removeLocal };
};
