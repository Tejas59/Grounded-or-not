"use client";

import { use, useEffect, type ReactNode } from "react";
import { browser } from "react-dom";
import { useRouter } from "next/navigation";
import { useToken } from "@/lib/use-token";

/**
 * Renders children only for signed-in users. The token lives in localStorage,
 * so this must render in the browser only: wrap it in <Suspense>.
 */
export function AuthGate({ children }: { children: ReactNode }) {
  use(browser("The auth token is stored in localStorage."));
  const token = useToken();
  const router = useRouter();

  useEffect(() => {
    if (!token) router.replace("/login");
  }, [token, router]);

  if (!token) return null;
  return <>{children}</>;
}
