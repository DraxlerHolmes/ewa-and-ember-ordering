"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Flame, LogOut, ReceiptText, ShieldCheck, User } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { Profile } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface NavbarProps {
  profile: Profile | null;
}

export function Navbar({ profile }: NavbarProps) {
  const pathname = usePathname();
  const router = useRouter();

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/");
    router.refresh();
  }

  return (
    <header className="sticky top-0 z-40 border-b border-[#1f5135]/15 bg-[#fff6e9]/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="group flex items-center gap-3 focus:outline-none"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#1f5135] text-[#fff6e9] shadow-xs transition-transform group-hover:scale-105">
            <Flame className="h-5 w-5 text-[#e8732a]" />
          </span>
          <div className="leading-tight">
            <span className="block font-serif text-lg font-bold tracking-tight text-[#1f5135]">
              Ewa &amp; Ember
            </span>
            <span className="hidden sm:block text-[11px] font-medium uppercase tracking-[0.14em] text-[#4c5d52]">
              142 Rye Lane · Peckham
            </span>
          </div>
        </Link>

        <nav className="flex items-center gap-1 sm:gap-2">
          <Link
            href="/"
            className={cn(
              "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
              pathname === "/"
                ? "bg-[#1f5135]/10 text-[#1f5135]"
                : "text-[#4c5d52] hover:bg-[#1f5135]/5 hover:text-[#1f5135]"
            )}
          >
            Order Menu
          </Link>

          {profile && (
            <Link
              href="/orders"
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                pathname.startsWith("/orders")
                  ? "bg-[#1f5135]/10 text-[#1f5135]"
                  : "text-[#4c5d52] hover:bg-[#1f5135]/5 hover:text-[#1f5135]"
              )}
            >
              <ReceiptText className="h-4 w-4" />
              <span>My Orders</span>
            </Link>
          )}

          {profile?.role === "admin" && (
            <Link
              href="/admin"
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-semibold transition-colors",
                pathname.startsWith("/admin")
                  ? "bg-[#e8732a] text-white"
                  : "bg-[#e8732a]/12 text-[#c95a16] hover:bg-[#e8732a]/20"
              )}
            >
              <ShieldCheck className="h-4 w-4" />
              <span className="hidden sm:inline">Kitchen Admin</span>
              <span className="sm:hidden">Admin</span>
            </Link>
          )}

          {profile ? (
            <div className="ml-1 flex items-center gap-2 border-l border-[#e2d1b7] pl-2 sm:pl-3">
              <div className="hidden md:flex flex-col items-end leading-tight">
                <span className="text-xs font-semibold text-[#16241c]">
                  {profile.full_name || profile.email}
                </span>
                <span className="text-[10px] uppercase tracking-wider text-[#4c5d52]">
                  {profile.role === "admin" ? "Mama Funmi · Admin" : "Customer"}
                </span>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={handleSignOut}
                title="Sign out"
                className="h-8 gap-1.5"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Sign Out</span>
              </Button>
            </div>
          ) : (
            <Button asChild variant="default" size="sm" className="ml-1 h-8">
              <Link href="/login" className="gap-1.5">
                <User className="h-3.5 w-3.5" />
                <span>Sign In</span>
              </Link>
            </Button>
          )}
        </nav>
      </div>
    </header>
  );
}
