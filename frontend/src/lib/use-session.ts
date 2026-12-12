"use client";

import { useSyncExternalStore } from "react";
import { getServerSession, getSession, subscribeSession } from "./auth";
import type { Session } from "@/types/auth";

export const useSession = (): Session => useSyncExternalStore(subscribeSession, getSession, getServerSession);
