"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { loadSession, retrySession } from "@/lib/auth";
import { useSession } from "@/lib/use-session";
import type { AuthGateProps } from "@/types/auth-components";

export const AuthGate = ({ children }: AuthGateProps) => {
  const session = useSession();
  const router = useRouter();

  useEffect(() => {
    if (session.status === "unknown") void loadSession(api.me);
    if (session.status === "signed-out") router.replace("/login");
  }, [session.status, router]);

  if (session.status === "signed-in") return <>{children}</>;
  if (session.status === "unknown") return <p className="p-8 text-sm text-muted-foreground">Loading…</p>;
  if (session.status === "unreachable") {
    return (
      <div className="space-y-3 p-8 text-sm">
        <p>Couldn&apos;t reach the server. Check your connection and try again.</p>
        <Button variant="outline" size="sm" onClick={retrySession}>
          <RotateCw data-icon="inline-start" />
          Try again
        </Button>
      </div>
    );
  }
  return null;
};
