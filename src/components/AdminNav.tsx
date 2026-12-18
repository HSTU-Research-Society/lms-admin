"use client";

import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

export function AdminNav({ email }: { email: string | null }) {
  const supabase = createClient();

  async function signIn() {
    await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback` }
    });
  }

  async function signOut() {
    await supabase.auth.signOut();
    window.location.href = "/";
  }

  return (
    <header className="border-b border-zinc-200 bg-white">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
        <div className="flex items-center gap-6">
          <Link href="/" className="text-base font-semibold text-zinc-900">
            LMS Admin
          </Link>
          {email && (
            <nav className="flex items-center gap-4 text-sm text-zinc-600">
              <Link href="/" className="hover:text-zinc-900">
                Courses
              </Link>
              <Link href="/progress" className="hover:text-zinc-900">
                Student Progress & Grading
              </Link>
            </nav>
          )}
        </div>

        <div className="text-sm">
          {email ? (
            <button
              onClick={signOut}
              className="rounded-md border border-zinc-300 px-3 py-1.5 text-zinc-700 hover:bg-zinc-50"
            >
              Sign out ({email})
            </button>
          ) : (
            <button
              onClick={signIn}
              className="rounded-md bg-zinc-900 px-3 py-1.5 font-medium text-white hover:bg-zinc-800"
            >
              Admin Sign In
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
