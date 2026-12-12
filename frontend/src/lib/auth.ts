import type { Session, User } from "@/types/auth";

const UNKNOWN: Session = { status: "unknown" };
const SIGNED_OUT: Session = { status: "signed-out" };
const UNREACHABLE: Session = { status: "unreachable" };

let session: Session = UNKNOWN;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

const publish = (next: Session) => {
  session = next;
  listeners.forEach((l) => l());
};

export const getSession = (): Session => session;
export const getServerSession = (): Session => UNKNOWN;

export const subscribeSession = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const setSignedIn = (user: User) => publish({ status: "signed-in", user });
export const setSignedOut = () => publish(SIGNED_OUT);
export const retrySession = () => publish(UNKNOWN);

export const loadSession = (fetchMe: () => Promise<User | null>): Promise<void> => {
  loading ??= fetchMe()
    .then((user) => (user ? setSignedIn(user) : setSignedOut()))
    .catch(() => publish(UNREACHABLE))
    .finally(() => {
      loading = null;
    });
  return loading;
};
