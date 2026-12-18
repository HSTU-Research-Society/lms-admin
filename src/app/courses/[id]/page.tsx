"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { MarkdownKatexPreview } from "@/components/MarkdownKatexPreview";
import { normalizeGoogleFormUrl, normalizeVideoUrl } from "@/lib/embed";

type LessonType = "video" | "reading" | "quiz" | "assignment" | "interactive";

interface LessonContent {
  videoUrl?: string;
  notes?: string;
  markdown?: string;
  formUrl?: string;
  formId?: string;
  instructions?: string;
  iframeUrl?: string;
}

interface Lesson {
  id: number;
  section_title: string;
  order_index: number;
  title: string;
  type: LessonType;
  content: LessonContent;
}

interface Enrollment {
  id: number;
  email: string;
  enrolled_at: string;
}

export default function ManageCoursePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const courseId = Number(id);
  const supabase = createClient();

  const [courseTitle, setCourseTitle] = useState("");
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);

  const [editingLessonId, setEditingLessonId] = useState<number | null>(null);
  const [sectionTitle, setSectionTitle] = useState("Module 1");
  const [title, setTitle] = useState("");
  const [type, setType] = useState<LessonType>("reading");
  const [primaryValue, setPrimaryValue] = useState("");
  const [secondaryValue, setSecondaryValue] = useState("");

  const [inviteText, setInviteText] = useState("");

  async function loadAll() {
    const [{ data: course }, { data: lessonRows }, { data: enrollRows }] = await Promise.all([
      supabase.from("courses").select("title").eq("id", courseId).single(),
      supabase
        .from("lessons")
        .select("*")
        .eq("course_id", courseId)
        .order("order_index", { ascending: true }),
      supabase
        .from("enrollments")
        .select("id, email, enrolled_at")
        .eq("course_id", courseId)
        .order("enrolled_at", { ascending: false })
    ]);

    setCourseTitle(course?.title ?? "Course");
    setLessons((lessonRows as Lesson[]) ?? []);
    setEnrollments((enrollRows as Enrollment[]) ?? []);
  }

  useEffect(() => {
    void loadAll();
  }, [courseId]);

  function resetForm() {
    setEditingLessonId(null);
    setTitle("");
    setPrimaryValue("");
    setSecondaryValue("");
  }

  function startEdit(lesson: Lesson) {
    setEditingLessonId(lesson.id);
    setSectionTitle(lesson.section_title);
    setTitle(lesson.title);
    setType(lesson.type);

    if (lesson.type === "video") {
      setPrimaryValue(lesson.content.videoUrl ?? "");
      setSecondaryValue(lesson.content.notes ?? "");
    } else if (lesson.type === "reading") {
      setPrimaryValue(lesson.content.markdown ?? "");
      setSecondaryValue("");
    } else if (lesson.type === "quiz") {
      setPrimaryValue(lesson.content.formUrl ?? "");
      setSecondaryValue("");
    } else if (lesson.type === "assignment") {
      setPrimaryValue(lesson.content.instructions ?? "");
      setSecondaryValue("");
    } else if (lesson.type === "interactive") {
      setPrimaryValue(lesson.content.iframeUrl ?? "");
      setSecondaryValue(lesson.content.instructions ?? "");
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function saveLesson(e: React.FormEvent) {
    e.preventDefault();
    let content: LessonContent = {};

    if (type === "video") {
      content = { videoUrl: normalizeVideoUrl(primaryValue), notes: secondaryValue };
    } else if (type === "reading") {
      content = { markdown: primaryValue };
    } else if (type === "quiz") {
      const { formUrl, formId } = normalizeGoogleFormUrl(primaryValue);
      content = { formUrl, formId };
    } else if (type === "assignment") {
      content = { instructions: primaryValue };
    } else if (type === "interactive") {
      content = { iframeUrl: primaryValue.trim(), instructions: secondaryValue };
    }

    if (editingLessonId) {
      const { error } = await supabase
        .from("lessons")
        .update({
          section_title: sectionTitle.trim() || "Module 1",
          title: title.trim(),
          type,
          content
        })
        .eq("id", editingLessonId);

      if (error) {
        alert(error.message);
        return;
      }
    } else {
      const { error } = await supabase.from("lessons").insert({
        course_id: courseId,
        section_title: sectionTitle.trim() || "Module 1",
        order_index: lessons.length + 1,
        title: title.trim(),
        type,
        content
      });

      if (error) {
        alert(error.message);
        return;
      }
    }

    resetForm();
    void loadAll();
  }

  async function moveLesson(index: number, direction: -1 | 1) {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= lessons.length) return;
    const current = lessons[index];
    const swap = lessons[targetIndex];

    await Promise.all([
      supabase.from("lessons").update({ order_index: swap.order_index }).eq("id", current.id),
      supabase.from("lessons").update({ order_index: current.order_index }).eq("id", swap.id)
    ]);
    void loadAll();
  }

  async function deleteLesson(lessonId: number) {
    if (!confirm("Delete this lesson?")) return;
    await supabase.from("lessons").delete().eq("id", lessonId);
    if (editingLessonId === lessonId) resetForm();
    void loadAll();
  }

  async function addInvites(e: React.FormEvent) {
    e.preventDefault();
    const emails = inviteText
      .split(/[\n,;]+/)
      .map((s) => s.trim().toLowerCase())
      .filter((s) => s.includes("@"));

    if (emails.length === 0) return;

    const rows = emails.map((email) => ({ course_id: courseId, email }));
    const { error } = await supabase
      .from("enrollments")
      .upsert(rows, { onConflict: "course_id,email" });

    if (error) {
      alert(error.message);
      return;
    }

    setInviteText("");
    void loadAll();
  }

  async function removeInvite(enrollmentId: number) {
    await supabase.from("enrollments").delete().eq("id", enrollmentId);
    void loadAll();
  }

  const previewVideoUrl = type === "video" ? normalizeVideoUrl(primaryValue) : "";
  const previewForm = type === "quiz" ? normalizeGoogleFormUrl(primaryValue) : null;

  return (
    <div className="space-y-8">
      <div>
        <Link href="/" className="text-xs text-zinc-500 hover:underline">
          ← All courses
        </Link>
        <h1 className="mt-1 text-2xl font-semibold text-zinc-900">{courseTitle}</h1>
      </div>

      {/* Add / Edit Lesson */}
      <form
        onSubmit={saveLesson}
        className="space-y-4 rounded-lg border border-zinc-200 bg-white p-5"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-zinc-900">
            {editingLessonId ? "Edit Lesson" : "Add Lesson"}
          </h2>
          {editingLessonId && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs text-zinc-500 hover:underline"
            >
              Cancel edit
            </button>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <input
            value={sectionTitle}
            onChange={(e) => setSectionTitle(e.target.value)}
            placeholder="Module name"
            className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
          />
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Lesson title"
            className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
          />
          <select
            value={type}
            onChange={(e) => {
              setType(e.target.value as LessonType);
              setPrimaryValue("");
              setSecondaryValue("");
            }}
            className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
          >
            <option value="reading">Reading (Markdown + KaTeX)</option>
            <option value="video">Video (Paste any YouTube link)</option>
            <option value="quiz">Quiz (Paste Google Form link)</option>
            <option value="assignment">Assignment (Telegram / Drive)</option>
            <option value="interactive">Interactive Puzzle (iframe)</option>
          </select>
        </div>

        {(type === "reading" || type === "assignment") && (
          <div className="grid gap-3 md:grid-cols-2">
            <textarea
              required
              rows={7}
              value={primaryValue}
              onChange={(e) => setPrimaryValue(e.target.value)}
              placeholder="Write Markdown + LaTeX (e.g. $E = mc^2$)..."
              className="rounded-md border border-zinc-300 p-3 font-mono text-xs"
            />
            <MarkdownKatexPreview content={primaryValue} />
          </div>
        )}

        {type === "video" && (
          <div className="space-y-3">
            <input
              required
              value={primaryValue}
              onChange={(e) => setPrimaryValue(e.target.value)}
              placeholder="Paste ANY YouTube link (watch?v=..., youtu.be/..., shorts/...) or Bunny URL"
              className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm"
            />
            {previewVideoUrl && (
              <p className="text-xs text-zinc-500">
                Auto-embed URL: <code className="text-zinc-800">{previewVideoUrl}</code>
              </p>
            )}
            <textarea
              rows={3}
              value={secondaryValue}
              onChange={(e) => setSecondaryValue(e.target.value)}
              placeholder="Optional Markdown + KaTeX notes below the video..."
              className="w-full rounded-md border border-zinc-300 p-3 font-mono text-xs"
            />
          </div>
        )}

        {type === "quiz" && (
          <div className="space-y-2">
            <input
              required
              value={primaryValue}
              onChange={(e) => setPrimaryValue(e.target.value)}
              placeholder="Paste ANY Google Form link (created inside your LMS Quizzes Drive folder)"
              className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm"
            />
            <p className="text-xs text-zinc-500">
              No Apps Script setup needed per quiz—just keep the Form inside your shared{" "}
              <strong>LMS Quizzes</strong> folder with Quiz mode &amp; Verified email enabled.
            </p>
            {previewForm?.formUrl && (
              <p className="text-xs text-zinc-500">
                Auto-embed: <code className="text-zinc-800">{previewForm.formUrl}</code>
              </p>
            )}
          </div>
        )}

        {type === "interactive" && (
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              required
              value={primaryValue}
              onChange={(e) => setPrimaryValue(e.target.value)}
              placeholder="Puzzle URL (e.g. /puzzles/sample-balance.html)"
              className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
            />
            <input
              value={secondaryValue}
              onChange={(e) => setSecondaryValue(e.target.value)}
              placeholder="Optional instructions (Markdown + KaTeX)"
              className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
            />
          </div>
        )}

        <button
          type="submit"
          className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800"
        >
          {editingLessonId ? "Save Changes" : "Add Lesson"}
        </button>
      </form>

      {/* Existing Lessons with Reorder & Edit */}
      <div className="divide-y divide-zinc-200 overflow-hidden rounded-lg border border-zinc-200 bg-white">
        {lessons.map((l, idx) => (
          <div key={l.id} className="flex items-center justify-between px-4 py-3 text-sm">
            <div>
              <p className="text-xs text-zinc-500">
                #{l.order_index} · {l.section_title} · {l.type}
              </p>
              <p className="font-medium text-zinc-900">{l.title}</p>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <button
                onClick={() => moveLesson(idx, -1)}
                disabled={idx === 0}
                className="rounded border border-zinc-200 px-2 py-0.5 text-zinc-600 disabled:opacity-30"
              >
                ↑
              </button>
              <button
                onClick={() => moveLesson(idx, 1)}
                disabled={idx === lessons.length - 1}
                className="rounded border border-zinc-200 px-2 py-0.5 text-zinc-600 disabled:opacity-30"
              >
                ↓
              </button>
              <button onClick={() => startEdit(l)} className="text-zinc-700 hover:underline">
                Edit
              </button>
              <button
                onClick={() => deleteLesson(l.id)}
                className="text-red-600 hover:underline"
              >
                Delete
              </button>
            </div>
          </div>
        ))}
        {lessons.length === 0 && (
          <p className="px-4 py-5 text-center text-sm text-zinc-500">No lessons yet.</p>
        )}
      </div>

      {/* Invite-Only Email Allowlist */}
      <div className="space-y-4 rounded-lg border border-zinc-200 bg-white p-5">
        <h2 className="text-base font-semibold text-zinc-900">
          Invite-Only Allowlist ({enrollments.length} students)
        </h2>
        <form onSubmit={addInvites} className="space-y-2">
          <textarea
            rows={3}
            value={inviteText}
            onChange={(e) => setInviteText(e.target.value)}
            placeholder="Paste student Google emails (one per line or comma-separated)..."
            className="w-full rounded-md border border-zinc-300 p-3 text-sm"
          />
          <button
            type="submit"
            className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800"
          >
            Add Invited Emails
          </button>
        </form>

        <div className="divide-y divide-zinc-100 border-t border-zinc-100 pt-2 text-sm">
          {enrollments.map((en) => (
            <div key={en.id} className="flex items-center justify-between py-2">
              <span className="text-zinc-800">{en.email}</span>
              <button
                onClick={() => removeInvite(en.id)}
                className="text-xs text-red-600 hover:underline"
              >
                Revoke
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
