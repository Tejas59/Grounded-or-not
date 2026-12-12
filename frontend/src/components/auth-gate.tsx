"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { loadSession } from "@/lib/auth";
import { useSession } from "@/lib/use-session";
import type { AuthGateProps } from "@/types/auth-components";

export const AuthGate = ({ children }: AuthGateProps) => {
  const session = useSession();
  const router = useRouter();

  useEffect(() => {
    if (session.status === "unknown") void loadSession(api.me);
    if (session.status === "signed-out") router.replace("/login");
  }, [session.status, router]);

  if (session.status !== "signed-in") {
    return session.status === "unknown" ? <p className="p-8 text-sm text-muted-foreground">Loading…</p> : null;
  }
  return <>{children}</>;
};
