import { setSignedOut } from "./auth";
import type { AuthResponse, User } from "@/types/auth";
import type { DocumentSummary } from "@/types/documents";
import type { ChatMessage, ChatSession, SendMessageResponse } from "@/types/chat";

const API_BASE = "/api";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export const errorMessage = (err: unknown, fallback: string): string =>
  err instanceof ApiError ? err.message : fallback;

const request = async <T>(path: string, init: RequestInit = {}): Promise<T> => {
  const headers = new Headers(init.headers);
  if (init.body && !(init.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(`${API_BASE}${path}`, { ...init, headers, credentials: "same-origin" });

  if (res.status === 401 && !path.startsWith("/auth/login")) setSignedOut();
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new ApiError(res.status, body.error ?? res.statusText);
  }
  return res.status === 204 ? (undefined as T) : res.json();
};

export const api = {
  signup: (email: string, password: string) =>
    request<AuthResponse>("/auth/signup", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
  login: (email: string, password: string) =>
    request<AuthResponse>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
  logout: () => request<void>("/auth/logout", { method: "POST" }),
  me: async (): Promise<User | null> => (await request<{ user: User | null }>("/auth/me")).user,

  listDocuments: () => request<DocumentSummary[]>("/documents"),
  uploadDocument: (file: File) => {
    const form = new FormData();
    form.append("file", file);
    return request<DocumentSummary>("/documents", { method: "POST", body: form });
  },
  uploadNewVersion: (documentId: string, file: File) => {
    const form = new FormData();
    form.append("file", file);
    return request<DocumentSummary>(`/documents/${documentId}/versions`, {
      method: "POST",
      body: form,
    });
  },
  deleteDocument: (documentId: string) =>
    request<{ status: "DELETING" } | undefined>(`/documents/${documentId}`, { method: "DELETE" }),

  listSessions: () => request<ChatSession[]>("/chat/sessions"),
  deleteSession: (sessionId: string) =>
    request<void>(`/chat/sessions/${sessionId}`, { method: "DELETE" }),
  createSession: (documentIds: string[]) =>
    request<ChatSession>("/chat/sessions", {
      method: "POST",
      body: JSON.stringify({ documentIds }),
    }),
  listMessages: (sessionId: string) =>
    request<ChatMessage[]>(`/chat/sessions/${sessionId}/messages`),
  sendMessage: (sessionId: string, content: string) =>
    request<SendMessageResponse>(`/chat/sessions/${sessionId}/messages`, {
      method: "POST",
      body: JSON.stringify({ content }),
    }),
};
