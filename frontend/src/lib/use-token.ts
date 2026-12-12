"use client";

import { useSyncExternalStore } from "react";
import { getToken, subscribeToken } from "./auth";

export function useToken(): string | null | undefined {
  return useSyncExternalStore(subscribeToken, getToken, () => undefined);
}
