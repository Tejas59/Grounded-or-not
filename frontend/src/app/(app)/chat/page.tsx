"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { CircleX, MessageSquarePlus, RotateCw, Upload } from "lucide-react";
import { AuthGate } from "@/components/auth-gate";
import { ChatSidebar } from "@/components/chat/chat-sidebar";
import { Composer } from "@/components/chat/composer";
import { MessageList } from "@/components/chat/message-list";
import { ScopePicker } from "@/components/chat/scope-picker";
import { Alert, AlertAction, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { api, ApiError } from "@/lib/api";
import type { ChatMessage, ChatSession } from "@/types/chat";
import { useDocuments } from "@/lib/use-documents";

const SUGGESTIONS = [
  "Summarize the key points of my documents",
  "What are the most important numbers or limits mentioned?",
  "What should I do if something goes wrong?",
];

const errorText = (err: unknown, fallback: string) => (err instanceof ApiError ? err.message : fallback);

const ChatContent = () => {
  const router = useRouter();
  const activeId = useSearchParams().get("session");
  const { documents } = useDocuments();

  const [sessions, setSessions] = useState<ChatSession[] | null>(null);
  const [loaded, setLoaded] = useState<{ sessionId: string; messages: ChatMessage[] } | null>(null);
  const [scope, setScope] = useState<string[]>([]);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<{ text: string; retry?: string } | null>(null);
  const justCreated = useRef<string | null>(null);

  const reloadSessions = useCallback(
    () => api.listSessions().then(setSessions, () => setSessions((s) => s ?? [])),
    [],
  );

  useEffect(() => {
    let active = true;
    api.listSessions().then(
      (s) => active && setSessions(s),
      () => active && setSessions([]),
    );
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!activeId || justCreated.current === activeId) return;
    let active = true;
    api.listMessages(activeId).then(
      (messages) => active && setLoaded({ sessionId: activeId, messages }),
      (err) => active && setError({ text: errorText(err, "Could not load this chat") }),
    );
    return () => {
      active = false;
    };
  }, [activeId]);

  const messages = activeId ? (loaded?.sessionId === activeId ? loaded.messages : null) : [];
  const activeSession = sessions?.find((s) => s.id === activeId) ?? null;
  const readyDocs = documents?.filter((d) => d.activeVersionNumber !== null) ?? null;

  function openSession(id: string | null) {
    setError(null);
    setDraft("");
    router.replace(id ? `/chat?session=${id}` : "/chat");
  }

  async function send(question: string) {
    setError(null);
    setPending(question);
    setDraft("");
    try {
      let id = activeId;
      if (!id) {
        const session = await api.createSession(scope);
        id = session.id;
        justCreated.current = id;
        setLoaded({ sessionId: id, messages: [] });
        setSessions((prev) => [session, ...(prev ?? [])]);
        router.replace(`/chat?session=${id}`);
      }
      const sessionId = id;
      const { userMessage, assistantMessage } = await api.sendMessage(sessionId, question);
      setLoaded((prev) => ({
        sessionId,
        messages: [...(prev?.sessionId === sessionId ? prev.messages : []), userMessage, assistantMessage],
      }));
      void reloadSessions();
    } catch (err) {
      setError({ text: errorText(err, "Something went wrong. Please try again."), retry: question });
      setDraft((d) => d || question);
    } finally {
      setPending(null);
    }
  }

  async function remove(id: string) {
    if (!window.confirm("Delete this chat? Its messages will be removed.")) return;
    try {
      await api.deleteSession(id);
      setSessions((prev) => prev?.filter((s) => s.id !== id) ?? null);
      if (id === activeId) openSession(null);
    } catch (err) {
      setError({ text: errorText(err, "Could not delete the chat") });
    }
  }

  const noDocuments = readyDocs !== null && readyDocs.length === 0 && !activeId;

  return (
    <section className="grid h-[calc(100dvh-7.5rem)] min-h-96 gap-4 md:grid-cols-[15rem_1fr]">
      <ChatSidebar
        sessions={sessions}
        activeId={activeId}
        onSelect={openSession}
        onNew={() => openSession(null)}
        onDelete={(id) => void remove(id)}
      />

      <Card className="flex min-h-0 flex-col gap-0 py-0">
        <header className="flex items-center gap-2 border-b px-4 py-2.5">
          <h1 className="min-w-0 flex-1 truncate font-heading font-semibold">{activeSession?.title ?? "New chat"}</h1>
          <Button variant="ghost" size="sm" className="md:hidden" onClick={() => openSession(null)}>
            <MessageSquarePlus data-icon="inline-start" />
            New
          </Button>
          {documents && (
            <ScopePicker
              documents={documents}
              selected={activeSession ? activeSession.documentIds : scope}
              onChange={setScope}
              readOnly={activeId !== null || pending !== null}
            />
          )}
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
          {noDocuments ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
              <p className="font-medium">Upload a document to start chatting</p>
              <p className="max-w-sm text-sm text-muted-foreground">
                Answers come only from your PDFs, with the page each fact came from.
              </p>
              <Button nativeButton={false} render={<Link href="/documents" />}>
                <Upload data-icon="inline-start" />
                Go to Documents
              </Button>
            </div>
          ) : messages === null ? (
            <div className="space-y-3">
              <Skeleton className="ml-auto h-9 w-1/3" />
              <Skeleton className="h-20 w-2/3" />
            </div>
          ) : messages.length === 0 && pending === null ? (
            <div className="flex h-full flex-col items-center justify-center gap-4 text-center">
              <div className="space-y-1">
                <p className="font-heading text-lg font-semibold">Ask about your documents</p>
                <p className="text-sm text-muted-foreground">
                  Every answer cites its source page. If the documents don&apos;t say, DocuChat tells you.
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2">
                {SUGGESTIONS.map((s) => (
                  <Button key={s} variant="outline" size="sm" onClick={() => setDraft(s)}>
                    {s}
                  </Button>
                ))}
              </div>
            </div>
          ) : (
            <MessageList messages={messages} pendingQuestion={pending} />
          )}
        </div>

        <footer className="space-y-2 border-t p-3">
          {error && (
            <Alert variant="destructive">
              <CircleX />
              <AlertDescription>{error.text}</AlertDescription>
              {error.retry && (
                <AlertAction>
                  <Button variant="outline" size="sm" disabled={pending !== null} onClick={() => void send(error.retry!)}>
                    <RotateCw data-icon="inline-start" />
                    Retry
                  </Button>
                </AlertAction>
              )}
            </Alert>
          )}
          <Composer value={draft} onChange={setDraft} onSubmit={(q) => void send(q)} disabled={pending !== null || noDocuments} />
        </footer>
      </Card>
    </section>
  );
};

const ChatPage = () => (
  <AuthGate>
    <ChatContent />
  </AuthGate>
);

export default ChatPage;
