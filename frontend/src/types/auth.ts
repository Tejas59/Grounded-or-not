export interface User {
  id: string;
  email: string;
}

export interface AuthResponse {
  user: User;
}

export type Session =
  | { status: "unknown" }
  | { status: "signed-out" }
  | { status: "unreachable" }
  | { status: "signed-in"; user: User };
