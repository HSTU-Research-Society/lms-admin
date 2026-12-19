"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

interface ProfileRow {
  id: string;
  email: string;
  full_name: string | null;
  avatar_url: string | null;
  role: string;
  created_at: string;
}

interface EnrollmentRow {
  email: string;
  user_id: string | null;
  course_id: number;
  courses: { title: string } | null;
}

interface ProgressRow {
  user_id: string;
  status: string;
  score: number | null;
  max_score: number | null;
  started_at: string;
  lessons: { type: string; course_id: number } | null;
}

export default function AdminStudentsPage() {
  const supabase = createClient();
  const [profiles, setProfiles] = useState<ProfileRow[]>([]);
  const [enrollments, setEnrollments] = useState<EnrollmentRow[]>([]);
  const [progress, setProgress] = useState<ProgressRow[]>([]);
  const [search, setSearch] = useState("");
  const [courseFilter, setCourseFilter] = useState("all");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const [{ data: pRows }, { data: eRows }, { data: prRows }] = await Promise.all([
        supabase
          .from("profiles")
          .select("id, email, full_name, avatar_url, role, created_at")
          .order("created_at", { ascending: false }),
        supabase.from("enrollments").select("email, user_id, course_id, courses(title)"),
        supabase
          .from("progress")
          .select("user_id, status, score, max_score, started_at, lessons(type, course_id)")
      ]);

      setProfiles((pRows as ProfileRow[]) ?? []);
      setEnrollments((eRows as unknown as EnrollmentRow[]) ?? []);
      setProgress((prRows as unknown as ProgressRow[]) ?? []);
      setLoading(false);
    }
    void load();
  }, []);

  const courseOptions = useMemo(() => {
    const map = new Map<number, string>();
    enrollments.forEach((e) => {
      if (e.courses?.title) map.set(e.course_id, e.courses.title);
    });
    return Array.from(map.entries()).sort((a, b) => a[1].localeCompare(b[1]));
  }, [enrollments]);

  const studentStats = useMemo(() => {
    return profiles.map((p) => {
      const myEnrollments = enrollments.filter(
        (e) => e.user_id === p.id || e.email.toLowerCase() === p.email.toLowerCase()
      );
      const myProgress = progress.filter((r) => r.user_id === p.id);
      const completedCount = myProgress.filter((r) => r.status === "completed").length;
      const assignmentsSubmitted = myProgress.filter(
        (r) => r.lessons?.type === "assignment" && (r.status === "submitted" || r.status === "completed")
      ).length;

      const scored = myProgress.filter((r) => r.score !== null && r.max_score && r.max_score > 0);
      const avgPct =
        scored.length > 0
          ? Math.round(
              (scored.reduce((acc, r) => acc + (Number(r.score) / Number(r.max_score)) * 100, 0) /
                scored.length)
            )
          : null;

      const lastActive =
        myProgress.length > 0
          ? myProgress
              .map((r) => r.started_at)
              .sort()
              .reverse()[0]
          : null;

      return {
        profile: p,
        courseIds: new Set(myEnrollments.map((e) => e.course_id)),
        courseCount: myEnrollments.length,
        completedCount,
        totalActivity: myProgress.length,
        assignmentsSubmitted,
        avgPct,
        lastActive
      };
    });
  }, [profiles, enrollments, progress]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return studentStats.filter((s) => {
      if (courseFilter !== "all" && !s.courseIds.has(Number(courseFilter))) return false;
      if (!q) return true;
      return (
        s.profile.email.toLowerCase().includes(q) ||
        (s.profile.full_name ?? "").toLowerCase().includes(q)
      );
    });
  }, [studentStats, search, courseFilter]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-zinc-900">Students</h1>
          <p className="text-xs text-zinc-500">
            Inspect individual student performance, course progress, submissions, and quiz answers.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name or email..."
            className="rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm"
          />
          <select
            value={courseFilter}
            onChange={(e) => setCourseFilter(e.target.value)}
            className="rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm"
          >
            <option value="all">All courses</option>
            {courseOptions.map(([id, title]) => (
              <option key={id} value={id}>
                {title}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-zinc-200 bg-zinc-50 text-xs uppercase text-zinc-500">
            <tr>
              <th className="px-4 py-3">Student</th>
              <th className="px-4 py-3">Enrolled</th>
              <th className="px-4 py-3">Completed</th>
              <th className="px-4 py-3">Avg Quiz</th>
              <th className="px-4 py-3">Assignments</th>
              <th className="px-4 py-3">Last Active</th>
              <th className="px-4 py-3 text-right">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {filtered.map((row) => (
              <tr key={row.profile.id} className="hover:bg-zinc-50/70">
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    {row.profile.avatar_url ? (
                      <img
                        src={row.profile.avatar_url}
                        alt={row.profile.full_name || "Student"}
                        className="h-8 w-8 rounded-full border border-zinc-200"
                      />
                    ) : (
                      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-zinc-900 text-xs font-semibold text-white">
                        {(row.profile.full_name || row.profile.email).slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div>
                      <p className="font-medium text-zinc-900">
                        {row.profile.full_name || "Learner"}
                        {row.profile.role === "admin" && (
                          <span className="ml-1.5 rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-medium text-zinc-600">
                            Admin
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-zinc-500">{row.profile.email}</p>
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3 text-zinc-700">{row.courseCount}</td>
                <td className="px-4 py-3 font-medium text-emerald-700">{row.completedCount}</td>
                <td className="px-4 py-3 font-mono text-xs text-zinc-800">
                  {row.avgPct !== null ? `${row.avgPct}%` : "—"}
                </td>
                <td className="px-4 py-3 text-zinc-700">{row.assignmentsSubmitted}</td>
                <td className="px-4 py-3 text-xs text-zinc-500">
                  {row.lastActive ? new Date(row.lastActive).toLocaleDateString() : "—"}
                </td>
                <td className="px-4 py-3 text-right">
                  <Link
                    href={`/students/${row.profile.id}`}
                    className="rounded-md bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800"
                  >
                    View Performance →
                  </Link>
                </td>
              </tr>
            ))}
            {!loading && filtered.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-zinc-500">
                  No matching students found.
                </td>
              </tr>
            )}
            {loading && (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-zinc-400">
                  Loading students...
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
