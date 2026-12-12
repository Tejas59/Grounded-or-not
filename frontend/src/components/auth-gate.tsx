"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useToken } from "@/lib/use-token";
import type { AuthGateProps } from "@/types/auth-components";

export const AuthGate = ({ children }: AuthGateProps) => {
  const token = useToken();
  const router = useRouter();

  useEffect(() => {
    if (token === null) router.replace("/login");
  }, [token, router]);

  if (token === undefined) return <p className="p-8 text-sm text-muted-foreground">Loading…</p>;
  if (token === null) return null;
  return <>{children}</>;
};
