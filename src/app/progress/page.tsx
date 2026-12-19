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
  lessons: {
    title: string;
    type: string;
    courses: { id: number; title: string; category?: string | null } | null;
  } | null;
}

export default function AdminProgressPage() {
  const supabase = createClient();
  const [rows, setRows] = useState<ProgressItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [draftScores, setDraftScores] = useState<Record<number, string>>({});
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [groupBy, setGroupBy] = useState<"course" | "student">("course");
  const [openGroupKey, setOpenGroupKey] = useState<string | null>(null);
  const [expandedAnswerId, setExpandedAnswerId] = useState<number | null>(null);

  async function loadProgress() {
    const { data } = await supabase
      .from("progress")
      .select(
        "id, user_id, status, score, max_score, submission_note, answers, started_at, profiles(full_name, email), lessons(title, type, courses(id, title, category))"
      )
      .order("started_at", { ascending: false });

    const list = (data as unknown as ProgressItem[]) ?? [];
    setRows(list);
    setLoading(false);
  }

  useEffect(() => {
    void loadProgress();
  }, []);

  const categories = useMemo(() => {
    const set = new Set<string>();
    rows.forEach((r) => {
      const cat = r.lessons?.courses?.category?.trim();
      if (cat) set.add(cat);
    });
    return Array.from(set).sort();
  }, [rows]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (
        categoryFilter !== "all" &&
        (r.lessons?.courses?.category ?? "").trim() !== categoryFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        (r.profiles?.email ?? "").toLowerCase().includes(q) ||
        (r.profiles?.full_name ?? "").toLowerCase().includes(q) ||
        (r.lessons?.title ?? "").toLowerCase().includes(q) ||
        (r.lessons?.courses?.title ?? "").toLowerCase().includes(q)
      );
    });
  }, [rows, search, statusFilter, categoryFilter]);

  // Group filtered rows cleanly by Course or by Student
  const groups = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        title: string;
        subtitle: string;
        badge: string | null;
        href: string | null;
        items: ProgressItem[];
      }
    >();

    for (const r of filtered) {
      if (groupBy === "course") {
        const courseId = r.lessons?.courses?.id ?? 0;
        const key = `course-${courseId}`;
        if (!map.has(key)) {
          map.set(key, {
            key,
            title: r.lessons?.courses?.title || "Uncategorized Course",
            subtitle: "",
            badge: r.lessons?.courses?.category?.trim() || null,
            href: courseId ? `/courses/${courseId}` : null,
            items: []
          });
        }
        map.get(key)!.items.push(r);
      } else {
        const key = `student-${r.user_id}`;
        if (!map.has(key)) {
          map.set(key, {
            key,
            title: r.profiles?.full_name || "Learner",
            subtitle: r.profiles?.email || "",
            badge: null,
            href: `/students/${r.user_id}`,
            items: []
          });
        }
        map.get(key)!.items.push(r);
      }
    }

    return Array.from(map.values()).sort((a, b) => a.title.localeCompare(b.title));
  }, [filtered, groupBy]);

  // Auto-open the first group when there's only 1 group
  const activeKey =
    openGroupKey !== null ? openGroupKey : groups.length === 1 ? groups[0].key : null;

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
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-zinc-200 pb-5">
        <div>
          <h1 className="text-2xl font-semibold text-zinc-900">Student Progress &amp; Grading</h1>
          <p className="mt-1 text-xs text-zinc-500">
            Select a {groupBy === "course" ? "course" : "student"} card to inspect submissions,
            quiz answers, and enter grades.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Group By Toggle */}
          <div className="inline-flex rounded-md border border-zinc-300 bg-white p-0.5 text-xs">
            <button
              type="button"
              onClick={() => {
                setGroupBy("course");
                setOpenGroupKey(null);
              }}
              className={
                groupBy === "course"
                  ? "rounded bg-zinc-900 px-3 py-1 font-medium text-white"
                  : "rounded px-3 py-1 text-zinc-600 hover:text-zinc-900"
              }
            >
              By Course
            </button>
            <button
              type="button"
              onClick={() => {
                setGroupBy("student");
                setOpenGroupKey(null);
              }}
              className={
                groupBy === "student"
                  ? "rounded bg-zinc-900 px-3 py-1 font-medium text-white"
                  : "rounded px-3 py-1 text-zinc-600 hover:text-zinc-900"
              }
            >
              By Student
            </button>
          </div>

          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search student, course, lesson..."
            className="rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm"
          />

          {categories.length > 0 && (
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm"
            >
              <option value="all">All tracks</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          )}

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm"
          >
            <option value="all">All statuses</option>
            <option value="submitted">Submitted (Needs Review)</option>
            <option value="participated">Participated</option>
            <option value="completed">Completed</option>
          </select>
        </div>
      </div>

      {/* Grouped Accordion Cards */}
      <div className="space-y-4">
        {groups.map((group) => {
          const isOpen = activeKey === group.key;
          const completedCount = group.items.filter((i) => i.status === "completed").length;
          const pendingCount = group.items.filter((i) => i.status === "submitted").length;

          return (
            <div
              key={group.key}
              className="overflow-hidden rounded-xl border border-zinc-200 bg-white transition hover:border-zinc-300"
            >
              {/* Summary Header */}
              <button
                type="button"
                onClick={() => setOpenGroupKey(isOpen ? "" : group.key)}
                className="flex w-full flex-col gap-3 px-5 py-4 text-left sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    {group.badge && (
                      <span className="rounded bg-zinc-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-700">
                        {group.badge}
                      </span>
                    )}
                    <h2 className="text-base font-semibold text-zinc-900">{group.title}</h2>
                  </div>
                  {group.subtitle && (
                    <p className="mt-0.5 text-xs text-zinc-500">{group.subtitle}</p>
                  )}
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-3 text-xs">
                  <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 font-medium text-zinc-700">
                    {group.items.length} {group.items.length === 1 ? "entry" : "entries"}
                  </span>
                  {pendingCount > 0 && (
                    <span className="rounded-full bg-amber-50 px-2.5 py-0.5 font-medium text-amber-700">
                      {pendingCount} submitted
                    </span>
                  )}
                  <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 font-medium text-emerald-700">
                    {completedCount} completed
                  </span>
                  <span className="rounded-md border border-zinc-200 bg-zinc-50 px-2.5 py-1 font-mono text-[11px] text-zinc-700">
                    {isOpen ? "Hide ▲" : "Open ▼"}
                  </span>
                </div>
              </button>

              {/* Expanded Grading List */}
              {isOpen && (
                <div className="border-t border-zinc-200 bg-zinc-50/40">
                  {group.href && (
                    <div className="flex justify-end border-b border-zinc-100 px-5 py-2 text-xs">
                      <Link
                        href={group.href}
                        className="font-medium text-zinc-700 hover:text-zinc-900 hover:underline"
                      >
                        {groupBy === "course" ? "Manage Course →" : "Full Student Profile →"}
                      </Link>
                    </div>
                  )}

                  <div className="divide-y divide-zinc-100">
                    {group.items.map((r) => {
                      const answers = Array.isArray(r.answers) ? r.answers : [];
                      const ansOpen = expandedAnswerId === r.id;

                      return (
                        <div key={r.id} className="bg-white px-5 py-3.5">
                          <div className="flex flex-wrap items-center justify-between gap-4">
                            <div className="min-w-0 flex-1">
                              {groupBy === "course" ? (
                                <>
                                  <div className="flex flex-wrap items-center gap-2">
                                    <Link
                                      href={`/students/${r.user_id}`}
                                      className="text-sm font-semibold text-zinc-900 hover:underline"
                                    >
                                      {r.profiles?.full_name || "Learner"}
                                    </Link>
                                    <span className="text-xs text-zinc-400">
                                      {r.profiles?.email}
                                    </span>
                                  </div>
                                  <p className="mt-0.5 text-xs text-zinc-600">
                                    <span className="font-medium text-zinc-800">
                                      {r.lessons?.title}
                                    </span>{" "}
                                    · <span className="capitalize">{r.lessons?.type}</span>
                                  </p>
                                </>
                              ) : (
                                <>
                                  <p className="text-xs text-zinc-500">
                                    {r.lessons?.courses?.title}
                                  </p>
                                  <p className="text-sm font-semibold text-zinc-900">
                                    {r.lessons?.title}{" "}
                                    <span className="text-xs font-normal capitalize text-zinc-500">
                                      ({r.lessons?.type})
                                    </span>
                                  </p>
                                </>
                              )}

                              <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs">
                                <span
                                  className={`rounded-full px-2 py-0.5 font-medium capitalize ${
                                    r.status === "completed"
                                      ? "bg-emerald-50 text-emerald-700"
                                      : "bg-amber-50 text-amber-700"
                                  }`}
                                >
                                  {r.status}
                                </span>
                                {r.submission_note && (
                                  <a
                                    href={r.submission_note}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="font-medium text-sky-600 underline"
                                  >
                                    Drive Link →
                                  </a>
                                )}
                                {answers.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedAnswerId(ansOpen ? null : r.id)
                                    }
                                    className="font-medium text-zinc-800 underline"
                                  >
                                    {ansOpen ? "Hide Answers" : `Answers (${answers.length})`}
                                  </button>
                                )}
                              </div>
                            </div>

                            {/* Inline Grade Control */}
                            <div className="flex shrink-0 items-center gap-2">
                              <input
                                type="number"
                                defaultValue={r.score ?? ""}
                                onChange={(e) =>
                                  setDraftScores((prev) => ({
                                    ...prev,
                                    [r.id]: e.target.value
                                  }))
                                }
                                placeholder="Score"
                                className="w-20 rounded-md border border-zinc-300 px-2.5 py-1 text-xs"
                              />
                              {r.max_score !== null && (
                                <span className="font-mono text-xs text-zinc-500">
                                  / {r.max_score}
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={() => saveGrade(r.id)}
                                className="rounded-md bg-zinc-900 px-3 py-1 text-xs font-medium text-white hover:bg-zinc-800"
                              >
                                Save
                              </button>
                            </div>
                          </div>

                          {ansOpen && answers.length > 0 && (
                            <div className="mt-3 space-y-1.5 rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-xs">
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
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          );
        })}

        {!loading && groups.length === 0 && (
          <div className="rounded-xl border border-zinc-200 bg-white px-4 py-10 text-center text-sm text-zinc-500">
            No matching progress records.
          </div>
        )}
        {loading && (
          <div className="rounded-xl border border-zinc-200 bg-white px-4 py-10 text-center text-sm text-zinc-400">
            Loading progress...
          </div>
        )}
      </div>
    </div>
  );
}
