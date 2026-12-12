"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { FileText, LogOut, MessageSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { setSignedOut } from "@/lib/auth";
import { cn } from "@/lib/utils";

const links = [
  { href: "/documents", label: "Documents", icon: FileText },
  { href: "/chat", label: "Chat", icon: MessageSquare },
];

export const NavBar = () => {
  const pathname = usePathname();
  const router = useRouter();

  const handleSignOut = async () => {
    await api.logout().catch(() => undefined);
    setSignedOut();
    router.replace("/login");
  };

  return (
    <header className="border-b bg-background">
      <nav className="mx-auto flex h-14 max-w-5xl items-center gap-2 px-4">
        <span className="mr-4 font-heading font-semibold">DocuChat</span>
        {links.map(({ href, label, icon: Icon }) => (
          <Button
            key={href}
            variant="ghost"
            size="sm"
            nativeButton={false}
            render={<Link href={href} />}
            className={cn(pathname.startsWith(href) ? "bg-muted text-foreground" : "text-muted-foreground")}
          >
            <Icon data-icon="inline-start" />
            {label}
          </Button>
        ))}
        <Button
          variant="ghost"
          size="sm"
          className="ml-auto text-muted-foreground"
          onClick={() => void handleSignOut()}
        >
          <LogOut data-icon="inline-start" />
          Sign out
        </Button>
      </nav>
    </header>
  );
};
