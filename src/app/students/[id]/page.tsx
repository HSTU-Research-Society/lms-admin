"use client";

import { use, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

interface QuizAnswerItem {
  question: string;
  answer: string;
  score?: number;
  maxPoints?: number;
}

interface StudentProfile {
  id: string;
  email: string;
  full_name: string | null;
  avatar_url: string | null;
  role: string;
  created_at: string;
}

interface EnrolledCourse {
  course_id: number;
  enrolled_at: string;
  courses: {
    id: number;
    title: string;
    slug: string;
    lessons: { id: number }[] | null;
  } | null;
}

interface StudentProgressRow {
  id: number;
  lesson_id: number;
  status: string;
  score: number | null;
  max_score: number | null;
  submission_note: string | null;
  answers: QuizAnswerItem[] | null;
  started_at: string;
  completed_at: string | null;
  lessons: {
    id: number;
    course_id: number;
    section_title: string;
    title: string;
    type: string;
    courses: { id: number; title: string } | null;
  } | null;
}

export default function StudentDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: studentId } = use(params);
  const supabase = createClient();

  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [enrollments, setEnrollments] = useState<EnrolledCourse[]>([]);
  const [progress, setProgress] = useState<StudentProgressRow[]>([]);
  const [loading, setLoading] = useState(true);

  const [courseFilter, setCourseFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [expandedRowId, setExpandedRowId] = useState<number | null>(null);
  const [draftScores, setDraftScores] = useState<Record<number, string>>({});

  async function loadStudent() {
    const { data: prof } = await supabase
      .from("profiles")
      .select("id, email, full_name, avatar_url, role, created_at")
      .eq("id", studentId)
      .single();

    if (!prof) {
      setLoading(false);
      return;
    }

    setProfile(prof as StudentProfile);

    const [{ data: enrollRows }, { data: progRows }] = await Promise.all([
      supabase
        .from("enrollments")
        .select("course_id, enrolled_at, courses(id, title, slug, lessons(id))")
        .or(`user_id.eq.${studentId},email.ilike.${prof.email}`),
      supabase
        .from("progress")
        .select(
          "id, lesson_id, status, score, max_score, submission_note, answers, started_at, completed_at, lessons(id, course_id, section_title, title, type, courses(id, title))"
        )
        .eq("user_id", studentId)
        .order("started_at", { ascending: false })
    ]);

    setEnrollments((enrollRows as unknown as EnrolledCourse[]) ?? []);
    setProgress((progRows as unknown as StudentProgressRow[]) ?? []);
    setLoading(false);
  }

  useEffect(() => {
    void loadStudent();
  }, [studentId]);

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

    void loadStudent();
  }

  const completedLessonIds = useMemo(
    () => new Set(progress.filter((p) => p.status === "completed").map((p) => p.lesson_id)),
    [progress]
  );

  const kpis = useMemo(() => {
    const completed = progress.filter((p) => p.status === "completed").length;
    const assignments = progress.filter(
      (p) => p.lessons?.type === "assignment" && (p.status === "submitted" || p.status === "completed")
    ).length;
    const scored = progress.filter((p) => p.score !== null && p.max_score && p.max_score > 0);
    const avgQuiz =
      scored.length > 0
        ? Math.round(
            scored.reduce((sum, r) => sum + (Number(r.score) / Number(r.max_score)) * 100, 0) /
              scored.length
          )
        : null;
    return { completed, assignments, avgQuiz, enrolledCount: enrollments.length };
  }, [progress, enrollments]);

  const filteredProgress = useMemo(() => {
    return progress.filter((r) => {
      if (courseFilter !== "all" && String(r.lessons?.course_id) !== courseFilter) return false;
      if (typeFilter !== "all" && r.lessons?.type !== typeFilter) return false;
      return true;
    });
  }, [progress, courseFilter, typeFilter]);

  if (loading) {
    return <p className="py-12 text-center text-sm text-zinc-500">Loading student record...</p>;
  }

  if (!profile) {
    return (
      <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-8 text-center">
        <p className="text-sm text-zinc-600">Student profile not found.</p>
        <Link href="/students" className="text-xs font-medium text-zinc-900 underline">
          ← Back to Students
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Link href="/students" className="inline-block text-xs text-zinc-500 hover:underline">
        ← All Students
      </Link>

      {/* Student Profile Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-zinc-200 bg-white p-6">
        <div className="flex items-center gap-4">
          {profile.avatar_url ? (
            <img
              src={profile.avatar_url}
              alt={profile.full_name || "Student"}
              className="h-14 w-14 rounded-full border border-zinc-200"
            />
          ) : (
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-zinc-900 text-base font-semibold text-white">
              {(profile.full_name || profile.email).slice(0, 2).toUpperCase()}
            </div>
          )}
          <div>
            <h1 className="text-xl font-semibold text-zinc-900">
              {profile.full_name || "Research Scholar"}
            </h1>
            <p className="text-sm text-zinc-600">{profile.email}</p>
            <p className="mt-0.5 text-xs text-zinc-400">
              Joined {new Date(profile.created_at).toLocaleDateString()}
            </p>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-lg border border-zinc-200 bg-zinc-50 px-4 py-2.5 text-center">
            <p className="text-lg font-semibold text-zinc-900">{kpis.enrolledCount}</p>
            <p className="text-[11px] text-zinc-500">Courses</p>
          </div>
          <div className="rounded-lg border border-zinc-200 bg-zinc-50 px-4 py-2.5 text-center">
            <p className="text-lg font-semibold text-emerald-700">{kpis.completed}</p>
            <p className="text-[11px] text-zinc-500">Completed</p>
          </div>
          <div className="rounded-lg border border-zinc-200 bg-zinc-50 px-4 py-2.5 text-center">
            <p className="text-lg font-semibold text-sky-700">
              {kpis.avgQuiz !== null ? `${kpis.avgQuiz}%` : "—"}
            </p>
            <p className="text-[11px] text-zinc-500">Avg Quiz</p>
          </div>
          <div className="rounded-lg border border-zinc-200 bg-zinc-50 px-4 py-2.5 text-center">
            <p className="text-lg font-semibold text-zinc-900">{kpis.assignments}</p>
            <p className="text-[11px] text-zinc-500">Assignments</p>
          </div>
        </div>
      </div>

      {/* Per-Course Progress Breakdown */}
      <div className="rounded-xl border border-zinc-200 bg-white p-5">
        <h2 className="text-sm font-semibold text-zinc-900">Course Progress</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {enrollments.map((en) => {
            const total = en.courses?.lessons?.length ?? 0;
            const done = (en.courses?.lessons ?? []).filter((l) =>
              completedLessonIds.has(l.id)
            ).length;
            const pct = total > 0 ? Math.round((done / total) * 100) : 0;

            return (
              <div
                key={en.course_id}
                className="rounded-lg border border-zinc-200 bg-zinc-50 p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <Link
                    href={`/courses/${en.course_id}`}
                    className="text-sm font-semibold text-zinc-900 hover:underline"
                  >
                    {en.courses?.title || `Course #${en.course_id}`}
                  </Link>
                  <span className="font-mono text-xs font-semibold text-zinc-700">{pct}%</span>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-zinc-200">
                  <div className="h-full bg-zinc-900" style={{ width: `${pct}%` }} />
                </div>
                <p className="mt-1.5 text-xs text-zinc-500">
                  {done} of {total} lessons completed
                </p>
              </div>
            );
          })}
          {enrollments.length === 0 && (
            <p className="text-xs text-zinc-500">Not enrolled in any courses yet.</p>
          )}
        </div>
      </div>

      {/* Detailed Performance, Submissions & Answers */}
      <div className="space-y-3 rounded-xl border border-zinc-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-zinc-900">
              Performance, Submissions &amp; Answers
            </h2>
            <p className="text-xs text-zinc-500">
              Click &ldquo;View Answers&rdquo; on any synced quiz to inspect question-by-question
              responses, or enter a grade inline.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <select
              value={courseFilter}
              onChange={(e) => setCourseFilter(e.target.value)}
              className="rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-xs"
            >
              <option value="all">All courses</option>
              {enrollments.map((e) => (
                <option key={e.course_id} value={e.course_id}>
                  {e.courses?.title || `Course #${e.course_id}`}
                </option>
              ))}
            </select>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-xs"
            >
              <option value="all">All types</option>
              <option value="quiz">Quizzes</option>
              <option value="assignment">Assignments</option>
              <option value="interactive">Interactive</option>
              <option value="video">Videos</option>
              <option value="reading">Readings</option>
            </select>
          </div>
        </div>

        <div className="divide-y divide-zinc-100 rounded-lg border border-zinc-200">
          {filteredProgress.map((row) => {
            const answers = Array.isArray(row.answers) ? row.answers : [];
            const isExpanded = expandedRowId === row.id;

            return (
              <div key={row.id} className="p-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-zinc-500">
                      {row.lessons?.courses?.title} · {row.lessons?.section_title} ·{" "}
                      <span className="capitalize">{row.lessons?.type}</span>
                    </p>
                    <p className="font-medium text-zinc-900">{row.lessons?.title}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-3 text-xs">
                      <span
                        className={`rounded-full px-2 py-0.5 font-medium capitalize ${
                          row.status === "completed"
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-amber-50 text-amber-700"
                        }`}
                      >
                        {row.status}
                      </span>
                      <span className="text-zinc-400">
                        {new Date(row.completed_at || row.started_at).toLocaleString()}
                      </span>
                      {row.submission_note && (
                        <a
                          href={row.submission_note}
                          target="_blank"
                          rel="noreferrer"
                          className="font-medium text-sky-600 underline"
                        >
                          Open Submitted Link →
                        </a>
                      )}
                      {answers.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setExpandedRowId(isExpanded ? null : row.id)}
                          className="font-medium text-zinc-900 underline"
                        >
                          {isExpanded ? "Hide Answers" : `View Answers (${answers.length})`}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Inline Grade Control */}
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      defaultValue={row.score ?? ""}
                      onChange={(e) =>
                        setDraftScores((prev) => ({ ...prev, [row.id]: e.target.value }))
                      }
                      placeholder="Score"
                      className="w-20 rounded border border-zinc-300 px-2 py-1 text-xs"
                    />
                    {row.max_score !== null && (
                      <span className="text-xs text-zinc-500">/ {row.max_score}</span>
                    )}
                    <button
                      type="button"
                      onClick={() => saveGrade(row.id)}
                      className="rounded bg-zinc-900 px-2.5 py-1 text-xs font-medium text-white hover:bg-zinc-800"
                    >
                      Save
                    </button>
                  </div>
                </div>

                {/* Expandable Per-Question Quiz Answers */}
                {isExpanded && answers.length > 0 && (
                  <div className="mt-4 space-y-2 rounded-lg border border-zinc-200 bg-zinc-50 p-3.5">
                    <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                      Submitted Answers
                    </p>
                    <div className="divide-y divide-zinc-200">
                      {answers.map((ans, idx) => (
                        <div key={idx} className="flex items-start justify-between gap-4 py-2 text-xs">
                          <div>
                            <p className="font-medium text-zinc-900">
                              {idx + 1}. {ans.question}
                            </p>
                            <p className="mt-0.5 text-zinc-700">
                              Answer: <span className="font-medium">{ans.answer || "—"}</span>
                            </p>
                          </div>
                          {ans.maxPoints !== undefined && ans.maxPoints > 0 && (
                            <span
                              className={`shrink-0 rounded px-2 py-0.5 font-mono font-semibold ${
                                Number(ans.score) >= Number(ans.maxPoints)
                                  ? "bg-emerald-100 text-emerald-800"
                                  : "bg-amber-100 text-amber-800"
                              }`}
                            >
                              {ans.score ?? 0} / {ans.maxPoints}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
          {filteredProgress.length === 0 && (
            <p className="px-4 py-8 text-center text-xs text-zinc-500">
              No activity recorded for this filter yet.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
