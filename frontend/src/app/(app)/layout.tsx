import { Suspense } from "react";
import { AuthGate } from "@/components/auth-gate";
import { NavBar } from "@/components/nav-bar";

const AppLayout = ({ children }: LayoutProps<"/">) => {
  return (
    <Suspense fallback={<p className="p-8 text-sm text-muted-foreground">Loading…</p>}>
      <AuthGate>
        <NavBar />
        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">
          {children}
        </main>
      </AuthGate>
    </Suspense>
  );
};

export default AppLayout;
