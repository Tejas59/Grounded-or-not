import type { ReactNode } from "react";

export interface AuthFormProps {
  mode: "login" | "signup";
}

export interface AuthGateProps {
  children: ReactNode;
}
