import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { AdminNav } from "@/components/AdminNav";
import "./globals.css";

export const metadata: Metadata = {
  title: "LMS Admin",
  description: "Admin & Instructor portal for managing courses, invites, and student grades"
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  let role: "admin" | "instructor" | null = null;
  let debugInfo = "";
  if (user) {
    const { data: profile, error } = await supabase
      .from("profiles")
      .select("id, role")
      .eq("id", user.id)
      .maybeSingle();
    if (profile?.role === "admin" || profile?.role === "instructor") {
      role = profile.role;
    } else {
      debugInfo = error
        ? `DB Error: ${error.message}`
        : `User ID: ${user.id} | Profile row: ${profile ? JSON.stringify(profile) : "not found"}`;
    }
  }

  return (
    <html lang="en">
      <body className="min-h-screen antialiased">
        <AdminNav email={user?.email ?? null} role={role} />
        <main className="mx-auto max-w-5xl px-4 py-8">
          {!user ? (
            <div className="rounded-lg border border-zinc-200 bg-white p-8 text-center">
              <h1 className="text-xl font-semibold text-zinc-900">Admin &amp; Instructor Portal</h1>
              <p className="mt-2 text-sm text-zinc-600">
                Sign in with your assigned Google account to manage courses and student progress.
              </p>
            </div>
          ) : !role ? (
            <div className="space-y-2 rounded-lg border border-red-200 bg-red-50 p-6 text-sm text-red-800">
              <p>
                Access denied for <strong>{user.email}</strong>. Ask an admin to assign you as a
                course instructor, or promote this account in Supabase SQL Editor:{" "}
                <code>
                  update public.profiles set role = &apos;admin&apos; where email = &apos;
                  {user.email}&apos;;
                </code>
              </p>
              {debugInfo && <p className="font-mono text-xs text-red-700">{debugInfo}</p>}
            </div>
          ) : (
            children
          )}
        </main>
      </body>
    </html>
  );
}
