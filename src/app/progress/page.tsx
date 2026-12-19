"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

interface QuizAnswerItem {
  question: string;
  answer: string;
  score?: number;
  maxPoints?: number;
}

interface ProgressItem {
  id: number;
  user_id: string;
  status: string;
  score: number | null;
  max_score: number | null;
  submission_note: string | null;
  answers: QuizAnswerItem[] | null;
  started_at: string;
  profiles: { full_name: string | null; email: string } | null;
  lessons: { title: string; type: string; courses: { title: string } | null } | null;
}

export default function AdminProgressPage() {
  const supabase = createClient();
  const [rows, setRows] = useState<ProgressItem[]>([]);
  const [draftScores, setDraftScores] = useState<Record<number, string>>({});
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [courseFilter, setCourseFilter] = useState("all");
  const [expandedId, setExpandedId] = useState<number | null>(null);

  async function loadProgress() {
    const { data } = await supabase
      .from("progress")
      .select(
        "id, user_id, status, score, max_score, submission_note, answers, started_at, profiles(full_name, email), lessons(title, type, courses(title))"
      )
      .order("started_at", { ascending: false });

    setRows((data as unknown as ProgressItem[]) ?? []);
  }

  useEffect(() => {
    void loadProgress();
  }, []);

  const courseNames = useMemo(() => {
    const set = new Set<string>();
    rows.forEach((r) => {
      if (r.lessons?.courses?.title) set.add(r.lessons.courses.title);
    });
    return Array.from(set).sort();
  }, [rows]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (courseFilter !== "all" && r.lessons?.courses?.title !== courseFilter) return false;
      if (!q) return true;
      return (
        (r.profiles?.email ?? "").toLowerCase().includes(q) ||
        (r.profiles?.full_name ?? "").toLowerCase().includes(q) ||
        (r.lessons?.title ?? "").toLowerCase().includes(q)
      );
    });
  }, [rows, search, statusFilter, courseFilter]);

  async function saveGrade(rowId: number) {
    const raw = draftScores[rowId];
    if (raw === undefined || raw.trim() === "") return;
    const numeric = Number(raw);
    if (Number.isNaN(numeric)) return;

    await supabase
      .from("progress")
      .update({
        score: numeric,
        status: "completed",
        completed_at: new Date().toISOString()
      })
      .eq("id", rowId);

    void loadProgress();
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-zinc-900">Student Progress &amp; Grading</h1>
        <div className="flex flex-wrap gap-2">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search student or lesson..."
            className="rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm"
          />
          <select
            value={courseFilter}
            onChange={(e) => setCourseFilter(e.target.value)}
            className="rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm"
          >
            <option value="all">All courses</option>
            {courseNames.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm"
          >
            <option value="all">All statuses</option>
            <option value="participated">Participated</option>
            <option value="submitted">Submitted</option>
            <option value="completed">Completed</option>
          </select>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-zinc-200 bg-zinc-50 text-xs uppercase text-zinc-500">
            <tr>
              <th className="px-4 py-2.5">Student</th>
              <th className="px-4 py-2.5">Course / Lesson</th>
              <th className="px-4 py-2.5">Status</th>
              <th className="px-4 py-2.5">Score / Grade</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {filtered.map((r) => {
              const answers = Array.isArray(r.answers) ? r.answers : [];
              const expanded = expandedId === r.id;

              return (
                <tr key={r.id}>
                  <td className="px-4 py-2.5 align-top">
                    <Link
                      href={`/students/${r.user_id}`}
                      className="font-medium text-zinc-900 hover:underline"
                    >
                      {r.profiles?.full_name || "Learner"}
                    </Link>
                    <p className="text-xs text-zinc-500">{r.profiles?.email}</p>
                  </td>
                  <td className="px-4 py-2.5 align-top">
                    <p className="text-xs text-zinc-500">{r.lessons?.courses?.title}</p>
                    <p className="font-medium text-zinc-900">
                      {r.lessons?.title} ({r.lessons?.type})
                    </p>
                    <div className="mt-1 flex flex-wrap gap-3">
                      {r.submission_note && (
                        <a
                          href={r.submission_note}
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs text-sky-600 underline"
                        >
                          Drive Link
                        </a>
                      )}
                      {answers.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setExpandedId(expanded ? null : r.id)}
                          className="text-xs font-medium text-zinc-800 underline"
                        >
                          {expanded ? "Hide Answers" : `Answers (${answers.length})`}
                        </button>
                      )}
                    </div>
                    {expanded && answers.length > 0 && (
                      <div className="mt-2 space-y-1 rounded border border-zinc-200 bg-zinc-50 p-2.5 text-xs">
                        {answers.map((a, idx) => (
                          <div key={idx} className="flex justify-between gap-3">
                            <span>
                              <strong>{idx + 1}.</strong> {a.question}:{" "}
                              <span className="text-zinc-700">{a.answer || "—"}</span>
                            </span>
                            {a.maxPoints !== undefined && a.maxPoints > 0 && (
                              <span className="shrink-0 font-mono text-zinc-600">
                                {a.score ?? 0}/{a.maxPoints}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-2.5 align-top capitalize text-zinc-700">{r.status}</td>
                  <td className="px-4 py-2.5 align-top">
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        defaultValue={r.score ?? ""}
                        onChange={(e) =>
                          setDraftScores((prev) => ({ ...prev, [r.id]: e.target.value }))
                        }
                        placeholder="Score"
                        className="w-20 rounded border border-zinc-300 px-2 py-1 text-xs"
                      />
                      {r.max_score !== null && (
                        <span className="text-xs text-zinc-500">/ {r.max_score}</span>
                      )}
                      <button
                        onClick={() => saveGrade(r.id)}
                        className="rounded bg-zinc-900 px-2.5 py-1 text-xs font-medium text-white"
                      >
                        Save
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-zinc-500">
                  No matching records.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
