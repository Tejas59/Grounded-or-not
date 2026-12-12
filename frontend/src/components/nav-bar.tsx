"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { setToken } from "@/lib/auth";

const links = [
  { href: "/documents", label: "Documents" },
  { href: "/chat", label: "Chat" },
];

export function NavBar() {
  const pathname = usePathname();
  const router = useRouter();

  return (
    <header className="border-b border-zinc-200 bg-white">
      <nav className="mx-auto flex h-14 max-w-5xl items-center gap-6 px-4">
        <span className="font-semibold">ViralLens</span>
        {links.map((l) => (
          <Link
            key={l.href}
            href={l.href}
            className={
              pathname.startsWith(l.href)
                ? "text-sm font-medium text-zinc-900"
                : "text-sm text-zinc-500 hover:text-zinc-900"
            }
          >
            {l.label}
          </Link>
        ))}
        <button
          type="button"
          onClick={() => {
            setToken(null);
            router.replace("/login");
          }}
          className="ml-auto text-sm text-zinc-500 hover:text-zinc-900"
        >
          Sign out
        </button>
      </nav>
    </header>
  );
}
