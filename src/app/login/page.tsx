"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowRight, Flame, Lock, Mail, User } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawNext = searchParams.get("next") || "/";
  const nextPath =
    rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/";

  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setLoading(true);

    try {
      const supabase = createClient();

      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

        if (error) {
          setErrorMsg(error.message);
          return;
        }

        router.push(nextPath);
        router.refresh();
        return;
      }

      if (!fullName.trim()) {
        setErrorMsg("Please enter your full name so we can label your order.");
        return;
      }

      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: {
            full_name: fullName.trim(),
          },
          emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(
            nextPath
          )}`,
        },
      });

      if (error) {
        setErrorMsg(error.message);
        return;
      }

      if (data.session) {
        router.push(nextPath);
        router.refresh();
      } else {
        setInfoMsg(
          "Account created! Check your email inbox for a confirmation link, then sign in."
        );
        setMode("signin");
      }
    } catch {
      setErrorMsg("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="bg-kitchen-ledger min-h-[calc(100vh-8rem)] px-4 py-12 sm:px-6 lg:px-8">
      <div className="mx-auto grid max-w-4xl gap-8 lg:grid-cols-[1fr_1.05fr] lg:items-center">
        <div className="space-y-5">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#1f5135]/20 bg-[#fffdf8] px-3 py-1 text-xs font-semibold uppercase tracking-widest text-[#1f5135]">
            <Flame className="h-3.5 w-3.5 text-[#e8732a]" />
            <span>Peckham Online Pass</span>
          </div>
          <h1 className="font-serif text-4xl font-bold leading-tight text-[#1f5135] sm:text-5xl">
            Order fresh from Mama Funmi&apos;s pot.
          </h1>
          <p className="text-base leading-relaxed text-[#4c5d52]">
            Sign in or create a customer account to build your order docket,
            complete Stripe test checkout, and watch your kitchen status move
            live from <span className="font-semibold text-[#1f5135]">New</span>{" "}
            to <span className="font-semibold text-[#1f5135]">Ready</span>.
          </p>
          <div className="rounded-xl border border-[#e2d1b7] bg-[#fffdf8] p-4 text-xs text-[#4c5d52]">
            <p className="font-semibold text-[#1f5135]">
              New accounts start as Customer
            </p>
            <p className="mt-1">
              Every registration automatically provisions a customer profile in
              PostgreSQL so your orders and real-time updates stay private to
              your account.
            </p>
          </div>
        </div>

        <Card className="border-[#1f5135]/20 shadow-md">
          <CardHeader className="border-b border-[#e2d1b7] bg-[#fff6e9]/60 pb-4">
            <div className="flex rounded-lg border border-[#e2d1b7] bg-[#fffdf8] p-1">
              <button
                type="button"
                onClick={() => {
                  setMode("signin");
                  setErrorMsg(null);
                }}
                className={`flex-1 rounded-md py-2 text-sm font-semibold transition-colors cursor-pointer ${
                  mode === "signin"
                    ? "bg-[#1f5135] text-[#fff6e9]"
                    : "text-[#4c5d52] hover:text-[#1f5135]"
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("signup");
                  setErrorMsg(null);
                }}
                className={`flex-1 rounded-md py-2 text-sm font-semibold transition-colors cursor-pointer ${
                  mode === "signup"
                    ? "bg-[#1f5135] text-[#fff6e9]"
                    : "text-[#4c5d52] hover:text-[#1f5135]"
                }`}
              >
                Create Account
              </button>
            </div>
            <CardTitle className="pt-3 text-2xl">
              {mode === "signin"
                ? "Welcome back to Ewa & Ember"
                : "Create your ordering account"}
            </CardTitle>
          </CardHeader>

          <CardContent className="pt-6">
            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === "signup" && (
                <div className="space-y-1.5">
                  <Label htmlFor="fullName">Full Name</Label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#4c5d52]" />
                    <Input
                      id="fullName"
                      type="text"
                      required
                      placeholder="Adaeze Okafor"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="pl-9"
                    />
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="email">Email Address</Label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#4c5d52]" />
                  <Input
                    id="email"
                    type="email"
                    required
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="pl-9"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="password">Password</Label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#4c5d52]" />
                  <Input
                    id="password"
                    type="password"
                    required
                    minLength={6}
                    placeholder="Minimum 6 characters"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="pl-9"
                  />
                </div>
              </div>

              {errorMsg && (
                <div className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-xs font-medium text-red-900">
                  {errorMsg}
                </div>
              )}

              {infoMsg && (
                <div className="rounded-md border border-[#1f5135]/30 bg-[#1f5135]/10 px-3 py-2 text-xs font-medium text-[#1f5135]">
                  {infoMsg}
                </div>
              )}

              <Button
                type="submit"
                variant="accent"
                size="lg"
                disabled={loading}
                className="w-full"
              >
                {loading
                  ? "Please wait..."
                  : mode === "signin"
                  ? "Sign In & Continue"
                  : "Create Customer Account"}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </form>

            <div className="mt-5 border-t border-[#e2d1b7] pt-4 text-center text-xs text-[#4c5d52]">
              Just browsing?{" "}
              <Link
                href="/"
                className="font-semibold text-[#1f5135] underline underline-offset-4 hover:text-[#e8732a]"
              >
                Return to live menu
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-md px-4 py-16 text-center text-sm text-[#4c5d52]">
          Loading sign-in pass...
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
