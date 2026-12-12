"use client";

import { useSyncExternalStore } from "react";
import { getToken, subscribeToken } from "./auth";

export function useToken(): string | null {
  return useSyncExternalStore(subscribeToken, getToken, () => null);
}
