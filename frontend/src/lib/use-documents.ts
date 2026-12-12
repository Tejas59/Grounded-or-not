"use client";

import { useCallback, useEffect, useState } from "react";
import { api, ApiError } from "./api";
import type { DocumentSummary } from "./types";

const POLL_MS = 2000;

type Result = { documents: DocumentSummary[]; error: null } | { documents: null; error: string };

async function fetchDocuments(): Promise<Result> {
  try {
    return { documents: await api.listDocuments(), error: null };
  } catch (err) {
    return { documents: null, error: err instanceof ApiError ? err.message : "Could not load documents" };
  }
}

/**
 * The signed-in user's library. While any document is PROCESSING it re-fetches every
 * 2s (paused while the tab is hidden) so status flips to READY/FAILED on its own.
 */
export function useDocuments() {
  const [documents, setDocuments] = useState<DocumentSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const apply = useCallback((r: Result) => {
    if (r.documents) setDocuments(r.documents); // keep the last good list if a poll fails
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

  const processing = documents?.some((d) => d.status === "PROCESSING") ?? false;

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

  /** Shows an upload result immediately, before the next poll. */
  const upsertLocal = useCallback((doc: DocumentSummary) => {
    setDocuments((prev) => [doc, ...(prev ?? []).filter((d) => d.id !== doc.id)]);
  }, []);

  return { documents, error, refresh, upsertLocal };
}
