"use client";

import { useSyncExternalStore } from "react";
import { getServerSession, getSession, subscribeSession } from "./auth";
import type { Session } from "@/types/auth";

export function useSession(): Session {
  return useSyncExternalStore(subscribeSession, getSession, getServerSession);
}
