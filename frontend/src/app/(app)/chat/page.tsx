"use client";

import { useCallback, useEffect, useState } from "react";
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
import { api, errorMessage } from "@/lib/api";
import { useDocuments } from "@/lib/use-documents";
import type { ChatError, ChatMessage, ChatSession, PendingQuestion } from "@/types/chat";

const SUGGESTIONS = [
  "Summarize the key points of my documents",
  "What are the most important numbers or limits mentioned?",
  "What should I do if something goes wrong?",
];

const ChatContent = () => {
  const router = useRouter();
  const activeId = useSearchParams().get("session");
  const { documents } = useDocuments();

  const [sessions, setSessions] = useState<ChatSession[] | null>(null);
  const [messagesById, setMessagesById] = useState<Record<string, ChatMessage[]>>({});
  const [failedId, setFailedId] = useState<string | null>(null);
  const [scope, setScope] = useState<string[]>([]);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState<PendingQuestion | null>(null);
  const [error, setError] = useState<ChatError | null>(null);

  const loadSessions = useCallback(() => api.listSessions().then(setSessions, () => setSessions((s) => s ?? [])), []);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  const isCached = activeId !== null && activeId in messagesById;
  const loadFailed = activeId !== null && failedId === activeId;

  useEffect(() => {
    if (!activeId || isCached || loadFailed) return;
    api.listMessages(activeId).then(
      (messages) => setMessagesById((prev) => ({ ...prev, [activeId]: messages })),
      () => setFailedId(activeId),
    );
  }, [activeId, isCached, loadFailed]);

  const messages = activeId ? (messagesById[activeId] ?? null) : [];
  const pendingHere = pending?.sessionId === activeId ? pending.question : null;
  const errorHere = error?.sessionId === activeId ? error : null;
  const activeSession = sessions?.find((s) => s.id === activeId) ?? null;
  const readyDocs = documents?.filter((d) => d.activeVersionNumber !== null) ?? null;
  const noDocuments = readyDocs !== null && readyDocs.length === 0 && !activeId;

  const handleOpenSession = (id: string | null) => {
    setDraft("");
    setFailedId(null);
    router.replace(id ? `/chat?session=${id}` : "/chat");
  };

  const handleSend = async (question: string) => {
    let sessionId = activeId;
    setError(null);
    setDraft("");
    setPending({ sessionId, question });
    try {
      if (!sessionId) {
        const session = await api.createSession(scope);
        sessionId = session.id;
        setMessagesById((prev) => ({ ...prev, [session.id]: [] }));
        setSessions((prev) => [session, ...(prev ?? [])]);
        setPending({ sessionId, question });
        router.replace(`/chat?session=${session.id}`);
      }
      const id = sessionId;
      const { userMessage, assistantMessage } = await api.sendMessage(id, question);
      setMessagesById((prev) => ({ ...prev, [id]: [...(prev[id] ?? []), userMessage, assistantMessage] }));
      void loadSessions();
    } catch (err) {
      setError({ sessionId, text: errorMessage(err, "Something went wrong. Please try again."), retry: question });
      setDraft((d) => d || question);
    } finally {
      setPending(null);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm("Delete this chat? Its messages will be removed.")) return;
    try {
      await api.deleteSession(id);
      setSessions((prev) => prev?.filter((s) => s.id !== id) ?? null);
      if (id === activeId) handleOpenSession(null);
    } catch (err) {
      setError({ sessionId: activeId, text: errorMessage(err, "Could not delete the chat") });
    }
  };

  const renderBody = () => {
    if (noDocuments) {
      return (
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
      );
    }
    if (loadFailed) {
      return (
        <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
          <p className="font-medium">This chat could not be loaded</p>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setFailedId(null)}>
              <RotateCw data-icon="inline-start" />
              Try again
            </Button>
            <Button onClick={() => handleOpenSession(null)}>
              <MessageSquarePlus data-icon="inline-start" />
              New chat
            </Button>
          </div>
        </div>
      );
    }
    if (messages === null) {
      return (
        <div className="space-y-3">
          <Skeleton className="ml-auto h-9 w-1/3" />
          <Skeleton className="h-20 w-2/3" />
        </div>
      );
    }
    if (messages.length === 0 && pendingHere === null) {
      return (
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
      );
    }
    return <MessageList messages={messages} pendingQuestion={pendingHere} />;
  };

  return (
    <section className="grid h-[calc(100dvh-7.5rem)] min-h-96 gap-4 md:grid-cols-[15rem_1fr]">
      <ChatSidebar
        sessions={sessions}
        activeId={activeId}
        onSelect={handleOpenSession}
        onNew={() => handleOpenSession(null)}
        onDelete={(id) => void handleDelete(id)}
      />

      <Card className="flex min-h-0 flex-col gap-0 py-0">
        <header className="flex items-center gap-2 border-b px-4 py-2.5">
          <h1 className="min-w-0 flex-1 truncate font-heading font-semibold">{activeSession?.title ?? "New chat"}</h1>
          <Button variant="ghost" size="sm" className="md:hidden" onClick={() => handleOpenSession(null)}>
            <MessageSquarePlus data-icon="inline-start" />
            New
          </Button>
          {readyDocs && (
            <ScopePicker
              documents={readyDocs}
              selected={activeSession ? activeSession.documentIds : scope}
              onChange={setScope}
              readOnly={activeId !== null || pending !== null}
            />
          )}
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">{renderBody()}</div>

        <footer className="space-y-2 border-t p-3">
          {errorHere && (
            <Alert variant="destructive">
              <CircleX />
              <AlertDescription>{errorHere.text}</AlertDescription>
              {errorHere.retry && (
                <AlertAction>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={pending !== null}
                    onClick={() => void handleSend(errorHere.retry!)}
                  >
                    <RotateCw data-icon="inline-start" />
                    Retry
                  </Button>
                </AlertAction>
              )}
            </Alert>
          )}
          <Composer
            value={draft}
            onChange={setDraft}
            onSubmit={(q) => void handleSend(q)}
            disabled={pending !== null || noDocuments || loadFailed}
          />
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
