"use client";

import { useSyncExternalStore } from "react";
import { getToken, subscribeToken } from "./auth";

/** Current JWT (null when signed out). Only meaningful in the browser. */
export function useToken(): string | null {
  return useSyncExternalStore(subscribeToken, getToken, () => null);
}
