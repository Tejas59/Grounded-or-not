"use client";

import { use, useEffect } from "react";
import { browser } from "react-dom";
import { useRouter } from "next/navigation";
import { useToken } from "@/lib/use-token";
import type { AuthGateProps } from "@/types/auth-components";

export const AuthGate = ({ children }: AuthGateProps) => {
  use(browser("The auth token is stored in localStorage."));
  const token = useToken();
  const router = useRouter();

  useEffect(() => {
    if (!token) router.replace("/login");
  }, [token, router]);

  if (!token) return null;
  return <>{children}</>;
};
