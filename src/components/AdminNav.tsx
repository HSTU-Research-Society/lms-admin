"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export function AdminNav({
  email,
  role
}: {
  email: string | null;
  role: "admin" | "instructor" | "mentor" | null;
}) {
  const pathname = usePathname();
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

  const navLink = (href: string, label: string, matchPrefix?: string) => {
    const active = matchPrefix
      ? pathname === href || pathname.startsWith(matchPrefix)
      : pathname === href;
    return (
      <Link
        href={href}
        className={
          active
            ? "font-semibold text-zinc-900 underline underline-offset-4"
            : "text-zinc-600 transition hover:text-zinc-900"
        }
      >
        {label}
      </Link>
    );
  };

  return (
    <header className="sticky top-0 z-30 border-b border-zinc-200 bg-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex flex-wrap items-center gap-5">
          <Link
            href={role === "mentor" ? "/mentor" : "/"}
            className="flex items-center gap-2 text-base font-semibold tracking-tight text-zinc-900"
          >
            <span>HSTURS LMS Admin</span>
            {role === "instructor" && (
              <span className="rounded bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700">
                Instructor
              </span>
            )}
            {role === "mentor" && (
              <span className="rounded bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                Mentor
              </span>
            )}
          </Link>
          {email && role && (
            <nav className="flex flex-wrap items-center gap-4 text-sm">
              {role === "mentor" ? (
                <>
                  {navLink("/mentor", "Mentor Workspace", "/mentor")}
                  {navLink("/projects", "Projects", "/projects")}
                </>
              ) : (
                <>
                  {navLink("/", "Courses", "/courses")}
                  {navLink("/students", "Students", "/students")}
                  {role === "admin" && navLink("/mentors-projects", "Mentors")}
                  {role === "admin" && navLink("/projects", "Projects", "/projects")}
                  {role === "admin" && navLink("/mentor", "Mentor Desk", "/mentor")}
                  {navLink("/progress", "Progress & Grading")}
                  {navLink("/peer-reviews", "Peer Reviews")}
                  {navLink("/telemetry", "Drop-Off Telemetry")}
                  {role === "admin" && navLink("/support", "Support Editor")}
                </>
              )}
            </nav>
          )}
        </div>

        <div className="text-sm">
          {email ? (
            <button
              onClick={signOut}
              className="rounded-md border border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
            >
              Sign out ({email})
            </button>
          ) : (
            <button
              onClick={signIn}
              className="rounded-md bg-zinc-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-zinc-800"
            >
              Staff Sign In
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
