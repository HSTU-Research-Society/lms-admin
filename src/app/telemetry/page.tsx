"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

interface CourseRow {
  id: number;
  title: string;
  category: string | null;
}

interface LessonRow {
  id: number;
  course_id: number;
  section_title: string;
  order_index: number;
  title: string;
  type: string;
}

interface TelemetryRow {
  user_id: string;
  course_id: number;
  lesson_id: number;
  reached_25: boolean;
  reached_50: boolean;
  reached_80: boolean;
  max_percent: number;
  last_position_sec: number;
  duration_sec: number;
  updated_at: string;
}

interface ProfileRow {
  id: string;
  email: string;
  full_name: string | null;
}

interface EnrollmentRow {
  course_id: number;
  email: string;
}

interface LessonFunnel {
  lesson: LessonRow;
  courseTitle: string;
  courseCategory: string;
  enrolledCount: number;
  viewers: number;
  c25: number;
  c50: number;
  c80: number;
  r25: number;
  r50: number;
  r80: number;
  dropBefore80: number;
  biggestDropLabel: string;
  rows: Array<TelemetryRow & { studentName: string; studentEmail: string }>;
}

function formatTime(sec: number): string {
  if (!sec || sec <= 0) return "0:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export default function TelemetryPage() {
  const supabase = createClient();
  const [courses, setCourses] = useState<CourseRow[]>([]);
  const [lessons, setLessons] = useState<LessonRow[]>([]);
  const [telemetry, setTelemetry] = useState<TelemetryRow[]>([]);
  const [profiles, setProfiles] = useState<ProfileRow[]>([]);
  const [enrollments, setEnrollments] = useState<EnrollmentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedCourse, setSelectedCourse] = useState<string>("all");
  const [sortBy, setSortBy] = useState<"dropoff" | "order" | "viewers">("dropoff");
  const [onlyWithViews, setOnlyWithViews] = useState(false);
  const [expandedIds, setExpandedIds] = useState<Set<number>>(new Set());

  async function loadData() {
    setLoading(true);
    setError(null);
    const [coursesRes, lessonsRes, telemetryRes, profilesRes, enrollmentsRes] = await Promise.all([
      supabase.from("courses").select("id, title, category").order("id", { ascending: true }),
      supabase
        .from("lessons")
        .select("id, course_id, section_title, order_index, title, type")
        .eq("type", "video")
        .order("course_id", { ascending: true })
        .order("order_index", { ascending: true }),
      supabase
        .from("video_telemetry")
        .select(
          "user_id, course_id, lesson_id, reached_25, reached_50, reached_80, max_percent, last_position_sec, duration_sec, updated_at"
        ),
      supabase.from("profiles").select("id, email, full_name"),
      supabase.from("enrollments").select("course_id, email")
    ]);

    if (telemetryRes.error) {
      setError(
        `Could not load video_telemetry (${telemetryRes.error.message}). Make sure migration-v5.sql has been run in Supabase.`
      );
    }

    setCourses((coursesRes.data as CourseRow[]) ?? []);
    setLessons((lessonsRes.data as LessonRow[]) ?? []);
    setTelemetry((telemetryRes.data as TelemetryRow[]) ?? []);
    setProfiles((profilesRes.data as ProfileRow[]) ?? []);
    setEnrollments((enrollmentsRes.data as EnrollmentRow[]) ?? []);
    setLoading(false);
  }

  useEffect(() => {
    void loadData();
  }, []);

  const funnels = useMemo<LessonFunnel[]>(() => {
    const courseMap = new Map(courses.map((c) => [c.id, c]));
    const profileMap = new Map(profiles.map((p) => [p.id, p]));

    const enrolledByCourse = new Map<number, number>();
    for (const e of enrollments) {
      enrolledByCourse.set(e.course_id, (enrolledByCourse.get(e.course_id) ?? 0) + 1);
    }

    const telemetryByLesson = new Map<number, TelemetryRow[]>();
    for (const row of telemetry) {
      const list = telemetryByLesson.get(row.lesson_id) ?? [];
      list.push(row);
      telemetryByLesson.set(row.lesson_id, list);
    }

    return lessons.map((lesson) => {
      const course = courseMap.get(lesson.course_id);
      const rows = (telemetryByLesson.get(lesson.id) ?? [])
        .map((r) => {
          const p = profileMap.get(r.user_id);
          return {
            ...r,
            studentName: p?.full_name || p?.email || "Student",
            studentEmail: p?.email || ""
          };
        })
        .sort((a, b) => a.max_percent - b.max_percent);

      const viewers = rows.length;
      const c25 = rows.filter((r) => r.reached_25).length;
      const c50 = rows.filter((r) => r.reached_50).length;
      const c80 = rows.filter((r) => r.reached_80).length;

      const r25 = viewers > 0 ? Math.round((c25 / viewers) * 100) : 0;
      const r50 = viewers > 0 ? Math.round((c50 / viewers) * 100) : 0;
      const r80 = viewers > 0 ? Math.round((c80 / viewers) * 100) : 0;
      const dropBefore80 = viewers > 0 ? 100 - r80 : 0;

      let biggestDropLabel = "No watch data yet";
      if (viewers > 0) {
        const d0to25 = 100 - r25;
        const d25to50 = Math.max(0, r25 - r50);
        const d50to80 = Math.max(0, r50 - r80);
        const maxDrop = Math.max(d0to25, d25to50, d50to80);
        if (maxDrop === 0) {
          biggestDropLabel = "0% drop-off (all reached 80%+)";
        } else if (maxDrop === d0to25) {
          biggestDropLabel = `Biggest drop: Start → 25% (-${d0to25}%)`;
        } else if (maxDrop === d25to50) {
          biggestDropLabel = `Biggest drop: 25% → 50% (-${d25to50}%)`;
        } else {
          biggestDropLabel = `Biggest drop: 50% → 80% (-${d50to80}%)`;
        }
      }

      return {
        lesson,
        courseTitle: course?.title ?? `Course #${lesson.course_id}`,
        courseCategory: course?.category ?? "",
        enrolledCount: enrolledByCourse.get(lesson.course_id) ?? 0,
        viewers,
        c25,
        c50,
        c80,
        r25,
        r50,
        r80,
        dropBefore80,
        biggestDropLabel,
        rows
      };
    });
  }, [courses, lessons, telemetry, profiles, enrollments]);

  const filteredFunnels = useMemo(() => {
    let list = funnels;
    if (selectedCourse !== "all") {
      const cid = Number(selectedCourse);
      list = list.filter((f) => f.lesson.course_id === cid);
    }
    if (onlyWithViews) {
      list = list.filter((f) => f.viewers > 0);
    }

    const sorted = [...list];
    if (sortBy === "dropoff") {
      sorted.sort((a, b) => {
        if (a.viewers === 0 && b.viewers === 0) return a.lesson.order_index - b.lesson.order_index;
        if (a.viewers === 0) return 1;
        if (b.viewers === 0) return -1;
        return b.dropBefore80 - a.dropBefore80 || b.viewers - a.viewers;
      });
    } else if (sortBy === "viewers") {
      sorted.sort((a, b) => b.viewers - a.viewers || b.dropBefore80 - a.dropBefore80);
    } else {
      sorted.sort(
        (a, b) =>
          a.lesson.course_id - b.lesson.course_id || a.lesson.order_index - b.lesson.order_index
      );
    }
    return sorted;
  }, [funnels, selectedCourse, onlyWithViews, sortBy]);

  const summary = useMemo(() => {
    const scope =
      selectedCourse === "all"
        ? funnels
        : funnels.filter((f) => f.lesson.course_id === Number(selectedCourse));
    const totalStarts = scope.reduce((acc, f) => acc + f.viewers, 0);
    const total25 = scope.reduce((acc, f) => acc + f.c25, 0);
    const total50 = scope.reduce((acc, f) => acc + f.c50, 0);
    const total80 = scope.reduce((acc, f) => acc + f.c80, 0);

    const withViews = scope.filter((f) => f.viewers > 0);
    const worstLesson =
      withViews.length > 0
        ? [...withViews].sort(
            (a, b) => b.dropBefore80 - a.dropBefore80 || b.viewers - a.viewers
          )[0]
        : null;

    return {
      totalStarts,
      pct25: totalStarts > 0 ? Math.round((total25 / totalStarts) * 100) : 0,
      pct50: totalStarts > 0 ? Math.round((total50 / totalStarts) * 100) : 0,
      pct80: totalStarts > 0 ? Math.round((total80 / totalStarts) * 100) : 0,
      worstLesson
    };
  }, [funnels, selectedCourse]);

  function toggleExpand(lessonId: number) {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(lessonId)) next.delete(lessonId);
      else next.add(lessonId);
      return next;
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900">
            Video Drop-Off Telemetry
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            25% / 50% / 80% YouTube watch milestones logged automatically per student to pinpoint
            where learners abandon lessons.
          </p>
        </div>
        <button
          onClick={() => void loadData()}
          className="rounded-md border border-zinc-300 bg-white px-3.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
        >
          Refresh Data
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Top KPI Row */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-zinc-200 bg-white p-4">
          <p className="text-xs font-medium uppercase tracking-wider text-zinc-500">
            Unique Video Starts
          </p>
          <p className="mt-2 text-2xl font-bold text-zinc-900">{summary.totalStarts}</p>
          <p className="mt-1 text-xs text-zinc-500">Student-lesson plays recorded</p>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-4">
          <p className="text-xs font-medium uppercase tracking-wider text-zinc-500">
            Milestone Retention
          </p>
          <div className="mt-2 flex items-baseline gap-3 font-mono text-sm">
            <span className="font-semibold text-zinc-900">25%: {summary.pct25}%</span>
            <span className="font-semibold text-zinc-700">50%: {summary.pct50}%</span>
            <span className="font-semibold text-emerald-700">80%: {summary.pct80}%</span>
          </div>
          <p className="mt-1 text-xs text-zinc-500">Share of starters reaching each checkpoint</p>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-4 sm:col-span-2">
          <p className="text-xs font-medium uppercase tracking-wider text-zinc-500">
            Highest Drop-Off Lesson
          </p>
          {summary.worstLesson ? (
            <div className="mt-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-zinc-900">
                  {summary.worstLesson.lesson.title}
                </p>
                <span className="rounded-full bg-red-50 px-2.5 py-0.5 font-mono text-xs font-semibold text-red-700">
                  {summary.worstLesson.dropBefore80}% dropped before 80%
                </span>
              </div>
              <p className="mt-1 text-xs text-zinc-500">
                {summary.worstLesson.courseTitle} · {summary.worstLesson.viewers} viewer
                {summary.worstLesson.viewers === 1 ? "" : "s"} ·{" "}
                {summary.worstLesson.biggestDropLabel}
              </p>
            </div>
          ) : (
            <p className="mt-2 text-sm text-zinc-500">No video views recorded yet.</p>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white p-3.5">
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={selectedCourse}
            onChange={(e) => setSelectedCourse(e.target.value)}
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
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as "dropoff" | "order" | "viewers")}
            className="rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm text-zinc-800"
          >
            <option value="dropoff">Sort: Highest drop-off first</option>
            <option value="order">Sort: Course &amp; lesson order</option>
            <option value="viewers">Sort: Most viewers</option>
          </select>
        </div>

        <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-zinc-600">
          <input
            type="checkbox"
            checked={onlyWithViews}
            onChange={(e) => setOnlyWithViews(e.target.checked)}
            className="h-3.5 w-3.5 rounded border-zinc-300"
          />
          Only lessons with views
        </label>
      </div>

      {/* Lesson Funnel Cards */}
      {loading ? (
        <div className="rounded-xl border border-zinc-200 bg-white p-8 text-center text-sm text-zinc-500">
          Loading telemetry...
        </div>
      ) : filteredFunnels.length === 0 ? (
        <div className="rounded-xl border border-zinc-200 bg-white p-8 text-center text-sm text-zinc-500">
          No video lessons match the current filter.
        </div>
      ) : (
        <div className="space-y-4">
          {filteredFunnels.map((item) => {
            const expanded = expandedIds.has(item.lesson.id);
            const severityBadge =
              item.viewers === 0
                ? { label: "No views yet", cls: "bg-zinc-100 text-zinc-600" }
                : item.dropBefore80 >= 50
                  ? {
                      label: `High Drop-Off (${item.dropBefore80}%)`,
                      cls: "bg-red-50 text-red-700"
                    }
                  : item.dropBefore80 >= 25
                    ? {
                        label: `Moderate Drop-Off (${item.dropBefore80}%)`,
                        cls: "bg-amber-50 text-amber-700"
                      }
                    : {
                        label: `Healthy (${item.r80}% finished)`,
                        cls: "bg-emerald-50 text-emerald-700"
                      };

            return (
              <div
                key={item.lesson.id}
                className="overflow-hidden rounded-xl border border-zinc-200 bg-white"
              >
                <button
                  type="button"
                  onClick={() => toggleExpand(item.lesson.id)}
                  className="w-full p-5 text-left transition hover:bg-zinc-50/70"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                        <span className="font-medium text-zinc-700">{item.courseTitle}</span>
                        {item.courseCategory && (
                          <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[11px]">
                            {item.courseCategory}
                          </span>
                        )}
                        <span>·</span>
                        <span>{item.lesson.section_title}</span>
                      </div>
                      <h2 className="mt-1 text-base font-semibold text-zinc-900">
                        {item.lesson.title}
                      </h2>
                      <p className="mt-1 text-xs text-zinc-500">
                        {item.viewers} of {item.enrolledCount} enrolled started ·{" "}
                        <span className="font-medium text-zinc-700">{item.biggestDropLabel}</span>
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-1 font-mono text-xs font-medium ${severityBadge.cls}`}
                      >
                        {severityBadge.label}
                      </span>
                      <span className="text-xs text-zinc-400">{expanded ? "▲" : "▼"}</span>
                    </div>
                  </div>

                  {/* Retention Funnel Bars */}
                  <div className="mt-4 grid gap-3 sm:grid-cols-4">
                    {[
                      { label: "Started", count: item.viewers, pct: item.viewers > 0 ? 100 : 0, color: "bg-zinc-800" },
                      { label: "25% Watched", count: item.c25, pct: item.r25, color: "bg-blue-600" },
                      { label: "50% Watched", count: item.c50, pct: item.r50, color: "bg-indigo-600" },
                      { label: "80% Watched", count: item.c80, pct: item.r80, color: "bg-emerald-600" }
                    ].map((stage) => (
                      <div key={stage.label} className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-zinc-600">{stage.label}</span>
                          <span className="font-mono font-medium text-zinc-900">
                            {stage.pct}% ({stage.count})
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-100">
                          <div
                            className={`h-full rounded-full transition-all ${stage.color}`}
                            style={{ width: `${stage.pct}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </button>

                {/* Expanded Per-Student Breakdown */}
                {expanded && (
                  <div className="border-t border-zinc-200 bg-zinc-50/50 px-5 py-4">
                    {item.rows.length === 0 ? (
                      <p className="text-xs text-zinc-500">No students have played this video yet.</p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead>
                            <tr className="border-b border-zinc-200 text-zinc-500">
                              <th className="pb-2 font-medium">Student</th>
                              <th className="pb-2 font-medium">Highest Milestone</th>
                              <th className="pb-2 font-medium">Max Watched</th>
                              <th className="pb-2 font-medium">Last Position</th>
                              <th className="pb-2 font-medium">Last Active</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-zinc-200/70">
                            {item.rows.map((r) => {
                              const badge = r.reached_80
                                ? { text: "80%+ Reached", cls: "bg-emerald-50 text-emerald-700" }
                                : r.reached_50
                                  ? { text: "Dropped after 50%", cls: "bg-amber-50 text-amber-700" }
                                  : r.reached_25
                                    ? { text: "Dropped after 25%", cls: "bg-orange-50 text-orange-700" }
                                    : { text: "Dropped < 25%", cls: "bg-red-50 text-red-700" };

                              return (
                                <tr key={r.user_id}>
                                  <td className="py-2.5 pr-4">
                                    <Link
                                      href={`/students/${r.user_id}`}
                                      className="font-medium text-zinc-900 underline-offset-2 hover:underline"
                                    >
                                      {r.studentName}
                                    </Link>
                                    {r.studentEmail && (
                                      <p className="text-[11px] text-zinc-500">{r.studentEmail}</p>
                                    )}
                                  </td>
                                  <td className="py-2.5 pr-4">
                                    <span
                                      className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-medium ${badge.cls}`}
                                    >
                                      {badge.text}
                                    </span>
                                  </td>
                                  <td className="py-2.5 pr-4 font-mono text-zinc-800">
                                    {r.max_percent}%
                                  </td>
                                  <td className="py-2.5 pr-4 font-mono text-zinc-600">
                                    {formatTime(r.last_position_sec)}
                                    {r.duration_sec > 0 ? ` / ${formatTime(r.duration_sec)}` : ""}
                                  </td>
                                  <td className="py-2.5 text-zinc-500">
                                    {new Date(r.updated_at).toLocaleDateString()}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
