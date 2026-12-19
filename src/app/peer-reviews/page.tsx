"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

interface PeerReviewRow {
  id: number;
  lesson_id: number;
  course_id: number;
  author_id: string;
  reviewer_id: string;
  submission_url: string;
  submission_note: string;
  rubric_scores: Record<string, number>;
  feedback: string;
  status: "assigned" | "completed";
  assigned_at: string;
  completed_at: string | null;
}

interface CourseRow {
  id: number;
  title: string;
}

interface LessonRow {
  id: number;
  course_id: number;
  title: string;
}

interface ProfileRow {
  id: string;
  email: string;
  full_name: string | null;
}

export default function AdminPeerReviewsPage() {
  const supabase = createClient();
  const [reviews, setReviews] = useState<PeerReviewRow[]>([]);
  const [courses, setCourses] = useState<CourseRow[]>([]);
  const [lessons, setLessons] = useState<LessonRow[]>([]);
  const [profiles, setProfiles] = useState<ProfileRow[]>([]);
  const [courseFilter, setCourseFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [loading, setLoading] = useState(true);

  async function loadAll() {
    setLoading(true);
    const [revRes, courseRes, lessonRes, profRes] = await Promise.all([
      supabase.from("peer_reviews").select("*").order("assigned_at", { ascending: false }),
      supabase.from("courses").select("id, title").order("title"),
      supabase.from("lessons").select("id, course_id, title"),
      supabase.from("profiles").select("id, email, full_name")
    ]);
    setReviews((revRes.data as PeerReviewRow[]) ?? []);
    setCourses((courseRes.data as CourseRow[]) ?? []);
    setLessons((lessonRes.data as LessonRow[]) ?? []);
    setProfiles((profRes.data as ProfileRow[]) ?? []);
    setLoading(false);
  }

  useEffect(() => {
    void loadAll();
  }, []);

  const courseMap = useMemo(() => new Map(courses.map((c) => [c.id, c.title])), [courses]);
  const lessonMap = useMemo(() => new Map(lessons.map((l) => [l.id, l.title])), [lessons]);
  const profileMap = useMemo(() => new Map(profiles.map((p) => [p.id, p])), [profiles]);

  const filtered = useMemo(() => {
    return reviews.filter((r) => {
      if (courseFilter !== "all" && r.course_id !== Number(courseFilter)) return false;
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      return true;
    });
  }, [reviews, courseFilter, statusFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900">
            Structured Peer Reviews (ORA)
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            Full staff visibility into anonymized classmate reviews, rubric scores, and feedback.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadAll()}
          className="rounded-md border border-zinc-300 bg-white px-3.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
        >
          Refresh
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-zinc-200 bg-white p-3.5">
        <select
          value={courseFilter}
          onChange={(e) => setCourseFilter(e.target.value)}
          className="rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm text-zinc-800"
        >
          <option value="all">All courses</option>
          {courses.map((c) => (
            <option key={c.id} value={String(c.id)}>
              {c.title}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm text-zinc-800"
        >
          <option value="all">All statuses</option>
          <option value="completed">Completed</option>
          <option value="assigned">Assigned (Pending)</option>
        </select>
        <span className="ml-auto font-mono text-xs text-zinc-500">
          {filtered.length} review{filtered.length === 1 ? "" : "s"}
        </span>
      </div>

      {loading ? (
        <div className="rounded-xl border border-zinc-200 bg-white p-8 text-center text-sm text-zinc-500">
          Loading peer reviews...
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-zinc-200 bg-white p-8 text-center text-sm text-zinc-500">
          No peer reviews recorded yet. Enable Structured Peer Review on any Assignment lesson to
          begin.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((rev) => {
            const author = profileMap.get(rev.author_id);
            const reviewer = profileMap.get(rev.reviewer_id);
            const scores = Object.entries(rev.rubric_scores ?? {});

            return (
              <div
                key={rev.id}
                className="space-y-3 rounded-xl border border-zinc-200 bg-white p-5 text-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-xs text-zinc-500">
                      {courseMap.get(rev.course_id) ?? `Course #${rev.course_id}`} ·{" "}
                      <span className="font-medium text-zinc-700">
                        {lessonMap.get(rev.lesson_id) ?? `Lesson #${rev.lesson_id}`}
                      </span>
                    </p>
                    <p className="mt-1 text-xs text-zinc-700">
                      <strong>Reviewer:</strong>{" "}
                      <Link href={`/students/${rev.reviewer_id}`} className="underline">
                        {reviewer?.full_name || reviewer?.email || rev.reviewer_id}
                      </Link>{" "}
                      → <strong>Author:</strong>{" "}
                      <Link href={`/students/${rev.author_id}`} className="underline">
                        {author?.full_name || author?.email || rev.author_id}
                      </Link>
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 font-mono text-xs font-medium ${
                      rev.status === "completed"
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-amber-50 text-amber-800"
                    }`}
                  >
                    {rev.status}
                  </span>
                </div>

                {rev.submission_url && (
                  <a
                    href={rev.submission_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-block text-xs font-medium text-blue-700 underline"
                  >
                    Open Author Submission →
                  </a>
                )}

                {scores.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {scores.map(([k, v]) => (
                      <span
                        key={k}
                        className="rounded bg-zinc-100 px-2.5 py-1 font-mono text-xs text-zinc-800"
                      >
                        {k}: {v}
                      </span>
                    ))}
                  </div>
                )}

                {rev.feedback && (
                  <p className="rounded-md border border-zinc-100 bg-zinc-50 p-3 text-xs leading-relaxed text-zinc-700">
                    {rev.feedback}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
