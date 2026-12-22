"use client";

import { use, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { MarkdownKatexPreview } from "@/components/MarkdownKatexPreview";
import { CheckpointBuilder, type CheckpointDraft } from "@/components/CheckpointBuilder";
import {
  PeerReviewBuilder,
  DEFAULT_PEER_REVIEW_CONFIG,
  type PeerReviewConfigDraft
} from "@/components/PeerReviewBuilder";
import {
  CodeLabBuilder,
  DEFAULT_CODE_LAB,
  type CodeLabDraft
} from "@/components/CodeLabBuilder";
import { normalizeGoogleFormUrl, normalizeVideoUrl } from "@/lib/embed";

type LessonType = "video" | "reading" | "quiz" | "assignment" | "interactive" | "live";

interface LessonContent {
  videoUrl?: string;
  notes?: string;
  markdown?: string;
  formUrl?: string;
  formId?: string;
  instructions?: string;
  iframeUrl?: string;
  startTime?: string;
  durationMinutes?: number;
  meetUrl?: string;
  checkInCode?: string;
}

interface Lesson {
  id: number;
  section_title: string;
  order_index: number;
  title: string;
  type: LessonType;
  require_previous?: boolean;
  content: LessonContent;
  checkpoints?: CheckpointDraft[] | null;
  peer_review_config?: PeerReviewConfigDraft | null;
  code_lab?: CodeLabDraft | null;
}

interface Enrollment {
  id: number;
  email: string;
  user_id: string | null;
  enrolled_at: string;
}

interface AssignedInstructor {
  user_id: string;
  email: string;
  full_name: string | null;
}

export default function ManageCoursePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const courseId = Number(id);
  const supabase = createClient();

  // Role & RBAC state
  const [isAdmin, setIsAdmin] = useState(false);
  const [assignedInstructors, setAssignedInstructors] = useState<AssignedInstructor[]>([]);
  const [instructorEmail, setInstructorEmail] = useState("");
  const [instructorBusy, setInstructorBusy] = useState(false);

  // Course metadata state
  const [courseTitle, setCourseTitle] = useState("");
  const [courseSlug, setCourseSlug] = useState("");
  const [courseImageUrl, setCourseImageUrl] = useState("");
  const [courseCategory, setCourseCategory] = useState("");
  const [courseLevel, setCourseLevel] = useState("Beginner");
  const [courseInstructor, setCourseInstructor] = useState("");
  const [courseDuration, setCourseDuration] = useState("");
  const [courseStartDate, setCourseStartDate] = useState("");
  const [courseEndDate, setCourseEndDate] = useState("");
  const [courseDescription, setCourseDescription] = useState("");
  const [courseDetails, setCourseDetails] = useState("");
  const [enforceOrder, setEnforceOrder] = useState(false);
  const [openEnrollment, setOpenEnrollment] = useState(false);
  const [prerequisiteCourseId, setPrerequisiteCourseId] = useState<string>("");
  const [allCourses, setAllCourses] = useState<{ id: number; title: string }[]>([]);
  const [savingMeta, setSavingMeta] = useState(false);
  const [metaSavedMsg, setMetaSavedMsg] = useState<string | null>(null);

  const [categories, setCategories] = useState<{ id: number; name: string }[]>([]);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);

  // Lesson form state
  const [editingLessonId, setEditingLessonId] = useState<number | null>(null);
  const [sectionTitle, setSectionTitle] = useState("Module 1");
  const [title, setTitle] = useState("");
  const [type, setType] = useState<LessonType>("reading");
  const [requirePrevious, setRequirePrevious] = useState(true);
  const [primaryValue, setPrimaryValue] = useState("");
  const [secondaryValue, setSecondaryValue] = useState("");
  // Live seminar specific fields
  const [liveStartTime, setLiveStartTime] = useState("");
  const [liveDurationMinutes, setLiveDurationMinutes] = useState(60);
  const [liveMeetUrl, setLiveMeetUrl] = useState("");
  const [liveCheckInCode, setLiveCheckInCode] = useState("");
  // Oppia-style checkpoints, ORA peer review & WASM code lab config
  const [checkpoints, setCheckpoints] = useState<CheckpointDraft[]>([]);
  const [peerReviewConfig, setPeerReviewConfig] = useState<PeerReviewConfigDraft>(
    DEFAULT_PEER_REVIEW_CONFIG
  );
  const [codeLab, setCodeLab] = useState<CodeLabDraft>(DEFAULT_CODE_LAB);

  // Email checklist allowlist state
  const [newEmailInput, setNewEmailInput] = useState("");
  const [emailSearch, setEmailSearch] = useState("");
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [bulkBusy, setBulkBusy] = useState(false);

  // Registered LMS student accounts picker state
  const [registeredUsers, setRegisteredUsers] = useState<
    { id: string; email: string; full_name: string | null; role: string }[]
  >([]);
  const [regSearch, setRegSearch] = useState("");
  const [selectedRegIds, setSelectedRegIds] = useState<Set<string>>(new Set());
  const [regBusy, setRegBusy] = useState(false);

  async function loadAll() {
    const [
      { data: authData },
      { data: course },
      { data: lessonRows },
      { data: enrollRows },
      { data: catRows },
      { data: otherCourses },
      { data: instRows },
      { data: profileRows }
    ] = await Promise.all([
      supabase.auth.getUser(),
      supabase.from("courses").select("*").eq("id", courseId).single(),
      supabase
        .from("lessons")
        .select("*")
        .eq("course_id", courseId)
        .order("order_index", { ascending: true }),
      supabase
        .from("enrollments")
        .select("id, email, user_id, enrolled_at")
        .eq("course_id", courseId)
        .order("enrolled_at", { ascending: false }),
      supabase.from("categories").select("id, name").order("name", { ascending: true }),
      supabase.from("courses").select("id, title").neq("id", courseId).order("title"),
      supabase
        .from("course_instructors")
        .select("user_id, profiles(email, full_name)")
        .eq("course_id", courseId),
      supabase.from("profiles").select("id, email, full_name, role").order("email", { ascending: true })
    ]);

    if (authData.user) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", authData.user.id)
        .maybeSingle();
      setIsAdmin(profile?.role === "admin");
    }

    setCategories((catRows as { id: number; name: string }[]) ?? []);
    setAllCourses((otherCourses as { id: number; title: string }[]) ?? []);
    setAssignedInstructors(
      ((instRows as unknown as Array<{ user_id: string; profiles: { email: string; full_name: string | null } | null }>) ?? []).map(
        (row) => ({
          user_id: row.user_id,
          email: row.profiles?.email ?? "Unknown",
          full_name: row.profiles?.full_name ?? null
        })
      )
    );

    if (course) {
      setCourseTitle(course.title ?? "");
      setCourseSlug(course.slug ?? "");
      setCourseImageUrl(course.image_url ?? "");
      setCourseCategory(course.category ?? "");
      setCourseLevel(course.level ?? "Beginner");
      setCourseInstructor(course.instructor ?? "");
      setCourseDuration(course.duration ?? "");
      setCourseStartDate(course.start_date ?? "");
      setCourseEndDate(course.end_date ?? "");
      setCourseDescription(course.description ?? "");
      setCourseDetails(course.details ?? "");
      setEnforceOrder(Boolean(course.enforce_order));
      setOpenEnrollment(Boolean(course.open_enrollment));
      setPrerequisiteCourseId(course.prerequisite_course_id ? String(course.prerequisite_course_id) : "");
    }
    setRegisteredUsers(
      ((profileRows as { id: string; email: string; full_name: string | null; role: string }[]) ?? [])
        .filter((p) => Boolean(p.email))
    );
    setLessons((lessonRows as Lesson[]) ?? []);
    const list = (enrollRows as Enrollment[]) ?? [];
    setEnrollments(list);
    setSelectedIds((prev) => {
      const validIds = new Set(list.map((e) => e.id));
      const next = new Set<number>();
      prev.forEach((pid) => {
        if (validIds.has(pid)) next.add(pid);
      });
      return next;
    });
  }

  useEffect(() => {
    void loadAll();
  }, [courseId]);

  async function assignInstructor(e: React.FormEvent) {
    e.preventDefault();
    const clean = instructorEmail.trim().toLowerCase();
    if (!clean) return;
    setInstructorBusy(true);
    const { error } = await supabase.rpc("assign_course_instructor", {
      target_course_id: courseId,
      target_email: clean
    });
    setInstructorBusy(false);
    if (error) {
      alert(error.message);
      return;
    }
    setInstructorEmail("");
    void loadAll();
  }

  async function removeInstructor(inst: AssignedInstructor) {
    if (!confirm(`Remove ${inst.email} as instructor for this course?`)) return;
    setInstructorBusy(true);
    const { error } = await supabase.rpc("remove_course_instructor", {
      target_course_id: courseId,
      target_user_id: inst.user_id
    });
    setInstructorBusy(false);
    if (error) {
      alert(error.message);
      return;
    }
    void loadAll();
  }

  async function saveCourseMetadata(e: React.FormEvent) {
    e.preventDefault();
    setSavingMeta(true);
    setMetaSavedMsg(null);
    const { error } = await supabase
      .from("courses")
      .update({
        title: courseTitle.trim(),
        image_url: courseImageUrl.trim(),
        category: courseCategory.trim(),
        level: courseLevel.trim() || "Beginner",
        instructor: courseInstructor.trim(),
        duration: courseDuration.trim(),
        start_date: courseStartDate || null,
        end_date: courseEndDate || null,
        description: courseDescription.trim(),
        details: courseDetails.trim(),
        enforce_order: enforceOrder,
        open_enrollment: openEnrollment,
        prerequisite_course_id: prerequisiteCourseId ? Number(prerequisiteCourseId) : null
      })
      .eq("id", courseId);

    setSavingMeta(false);
    if (error) {
      alert(error.message);
    } else {
      setMetaSavedMsg("Saved!");
      setTimeout(() => setMetaSavedMsg(null), 2500);
    }
  }

  function resetForm() {
    setEditingLessonId(null);
    setTitle("");
    setRequirePrevious(true);
    setPrimaryValue("");
    setSecondaryValue("");
    setLiveStartTime("");
    setLiveDurationMinutes(60);
    setLiveMeetUrl("");
    setLiveCheckInCode("");
    setCheckpoints([]);
    setPeerReviewConfig(DEFAULT_PEER_REVIEW_CONFIG);
    setCodeLab(DEFAULT_CODE_LAB);
  }

  function toDateTimeLocal(iso?: string): string {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function startEdit(lesson: Lesson) {
    setEditingLessonId(lesson.id);
    setSectionTitle(lesson.section_title);
    setTitle(lesson.title);
    setType(lesson.type);
    setRequirePrevious(lesson.require_previous !== false);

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
    } else if (lesson.type === "live") {
      setLiveStartTime(toDateTimeLocal(lesson.content.startTime));
      setLiveDurationMinutes(lesson.content.durationMinutes ?? 60);
      setLiveMeetUrl(lesson.content.meetUrl ?? "");
      setLiveCheckInCode(lesson.content.checkInCode ?? "");
      setSecondaryValue(lesson.content.notes ?? "");
    }
    setCheckpoints(Array.isArray(lesson.checkpoints) ? lesson.checkpoints : []);
    setPeerReviewConfig(
      lesson.peer_review_config?.rubric
        ? lesson.peer_review_config
        : DEFAULT_PEER_REVIEW_CONFIG
    );
    setCodeLab(lesson.code_lab?.enabled ? lesson.code_lab : DEFAULT_CODE_LAB);
    document.getElementById("lesson-editor")?.scrollIntoView({ behavior: "smooth" });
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
    } else if (type === "live") {
      const isoStart = liveStartTime ? new Date(liveStartTime).toISOString() : "";
      content = {
        startTime: isoStart,
        durationMinutes: Math.max(15, Number(liveDurationMinutes) || 60),
        meetUrl: liveMeetUrl.trim(),
        checkInCode: liveCheckInCode.trim(),
        notes: secondaryValue
      };
    }

    const cleanCheckpoints = checkpoints
      .filter((cp) => cp.prompt.trim().length > 0)
      .map((cp) => ({
        ...cp,
        prompt: cp.prompt.trim(),
        options: cp.options.filter((o) => o.text.trim().length > 0)
      }))
      .filter((cp) => cp.options.length >= 2);

    const cleanPeerReview =
      type === "assignment" && peerReviewConfig.enabled
        ? {
            enabled: true,
            requiredReviews: Math.max(1, Number(peerReviewConfig.requiredReviews) || 2),
            rubric: peerReviewConfig.rubric.filter((r) => r.criterion.trim().length > 0)
          }
        : null;

    const cleanCodeLab = codeLab.enabled
      ? {
          enabled: true,
          language: codeLab.language,
          title: codeLab.title.trim(),
          instructions: codeLab.instructions.trim(),
          starterCode: codeLab.starterCode,
          hiddenTests: codeLab.hiddenTests
        }
      : null;

    if (editingLessonId) {
      const { error } = await supabase
        .from("lessons")
        .update({
          section_title: sectionTitle.trim() || "Module 1",
          title: title.trim(),
          type,
          require_previous: requirePrevious,
          content,
          checkpoints: cleanCheckpoints,
          peer_review_config: cleanPeerReview,
          code_lab: cleanCodeLab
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
        require_previous: requirePrevious,
        content,
        checkpoints: cleanCheckpoints,
        peer_review_config: cleanPeerReview,
        code_lab: cleanCodeLab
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

  // ==================== INTERACTIVE EMAIL CHECKLIST LOGIC ====================
  const filteredEnrollments = useMemo(() => {
    const q = emailSearch.trim().toLowerCase();
    if (!q) return enrollments;
    return enrollments.filter((e) => e.email.toLowerCase().includes(q));
  }, [enrollments, emailSearch]);

  const allFilteredSelected =
    filteredEnrollments.length > 0 &&
    filteredEnrollments.every((e) => selectedIds.has(e.id));

  function toggleOne(idToToggle: number) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(idToToggle)) next.delete(idToToggle);
      else next.add(idToToggle);
      return next;
    });
  }

  function toggleSelectAll() {
    if (allFilteredSelected) {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        filteredEnrollments.forEach((e) => next.delete(e.id));
        return next;
      });
    } else {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        filteredEnrollments.forEach((e) => next.add(e.id));
        return next;
      });
    }
  }

  async function addEmails(e: React.FormEvent) {
    e.preventDefault();
    const emails = Array.from(
      new Set(
        newEmailInput
          .split(/[\n,;\s]+/)
          .map((s) => s.trim().toLowerCase())
          .filter((s) => s.includes("@"))
      )
    );
    if (emails.length === 0) return;

    setBulkBusy(true);
    const rows = emails.map((email) => ({ course_id: courseId, email }));
    const { error } = await supabase
      .from("enrollments")
      .upsert(rows, { onConflict: "course_id,email" });
    setBulkBusy(false);

    if (error) {
      alert(error.message);
      return;
    }

    setNewEmailInput("");
    void loadAll();
  }

  async function removeSingleInvite(enrollmentId: number) {
    setBulkBusy(true);
    await supabase.from("enrollments").delete().eq("id", enrollmentId);
    setBulkBusy(false);
    void loadAll();
  }

  async function deleteSelectedInvites() {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    if (!confirm(`Remove ${ids.length} selected email(s) from this course?`)) return;

    setBulkBusy(true);
    const { error } = await supabase.from("enrollments").delete().in("id", ids);
    setBulkBusy(false);
    if (error) {
      alert(error.message);
      return;
    }
    setSelectedIds(new Set());
    void loadAll();
  }

  async function deleteAllInvites() {
    if (enrollments.length === 0) return;
    if (
      !confirm(
        `Delete ALL ${enrollments.length} enrolled email(s) from "${courseTitle}"? This revokes access for everyone in this course.`
      )
    ) {
      return;
    }

    setBulkBusy(true);
    const { error } = await supabase.from("enrollments").delete().eq("course_id", courseId);
    setBulkBusy(false);
    if (error) {
      alert(error.message);
      return;
    }
    setSelectedIds(new Set());
    void loadAll();
  }

  function copySelectedEmails() {
    const list = enrollments
      .filter((e) => (selectedIds.size > 0 ? selectedIds.has(e.id) : true))
      .map((e) => e.email)
      .join("\n");
    void navigator.clipboard.writeText(list);
    alert(`Copied ${selectedIds.size > 0 ? selectedIds.size : enrollments.length} email(s).`);
  }

  const enrolledEmailSet = new Set(enrollments.map((e) => e.email.toLowerCase()));
  const filteredRegisteredUsers = registeredUsers.filter((u) => {
    const q = regSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      u.email.toLowerCase().includes(q) ||
      (u.full_name ?? "").toLowerCase().includes(q)
    );
  });
  const unenrolledFilteredUsers = filteredRegisteredUsers.filter(
    (u) => !enrolledEmailSet.has(u.email.toLowerCase())
  );
  const allFilteredRegSelected =
    unenrolledFilteredUsers.length > 0 &&
    unenrolledFilteredUsers.every((u) => selectedRegIds.has(u.id));

  function toggleRegOne(userId: string) {
    setSelectedRegIds((prev) => {
      const next = new Set(prev);
      if (next.has(userId)) next.delete(userId);
      else next.add(userId);
      return next;
    });
  }

  function toggleSelectAllReg() {
    if (allFilteredRegSelected) {
      setSelectedRegIds((prev) => {
        const next = new Set(prev);
        unenrolledFilteredUsers.forEach((u) => next.delete(u.id));
        return next;
      });
    } else {
      setSelectedRegIds((prev) => {
        const next = new Set(prev);
        unenrolledFilteredUsers.forEach((u) => next.add(u.id));
        return next;
      });
    }
  }

  async function enrollSelectedRegisteredUsers() {
    const targets = registeredUsers.filter(
      (u) => selectedRegIds.has(u.id) && !enrolledEmailSet.has(u.email.toLowerCase())
    );
    if (targets.length === 0) return;

    setRegBusy(true);
    const rows = targets.map((u) => ({
      course_id: courseId,
      email: u.email.toLowerCase(),
      user_id: u.id
    }));
    const { error } = await supabase
      .from("enrollments")
      .upsert(rows, { onConflict: "course_id,email" });
    setRegBusy(false);

    if (error) {
      alert(error.message);
      return;
    }

    setSelectedRegIds(new Set());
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
        <h1 className="mt-1 text-2xl font-semibold text-zinc-900">{courseTitle || "Course"}</h1>
        {courseSlug && <p className="text-xs text-zinc-500">/{courseSlug}</p>}
      </div>

      {/* COURSE HEADER IMAGE, DETAILS & METADATA EDITOR */}
      <form
        onSubmit={saveCourseMetadata}
        className="space-y-4 rounded-xl border border-zinc-200 bg-white p-5"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-zinc-900">
            Course Header Image, Details &amp; Metadata
          </h2>
          {metaSavedMsg && (
            <span className="text-xs font-medium text-emerald-700">{metaSavedMsg}</span>
          )}
        </div>

        {courseImageUrl.trim() && (
          <div className="overflow-hidden rounded-lg border border-zinc-200 bg-zinc-950">
            <img
              src={courseImageUrl.trim()}
              alt="Course header preview"
              className="h-44 w-full object-cover"
            />
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-600">Course Title</label>
            <input
              required
              value={courseTitle}
              onChange={(e) => setCourseTitle(e.target.value)}
              className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-600">
              Header / Card Image URL
            </label>
            <input
              type="url"
              value={courseImageUrl}
              onChange={(e) => setCourseImageUrl(e.target.value)}
              placeholder="https://..."
              className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-600">
              Category Track
            </label>
            <select
              value={courseCategory}
              onChange={(e) => setCourseCategory(e.target.value)}
              className="w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">No category track</option>
              {courseCategory &&
                !categories.some((c) => c.name === courseCategory) && (
                  <option value={courseCategory}>{courseCategory}</option>
                )}
              {categories.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-600">Level</label>
            <select
              value={courseLevel}
              onChange={(e) => setCourseLevel(e.target.value)}
              className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm"
            >
              <option value="Beginner">Beginner</option>
              <option value="Intermediate">Intermediate</option>
              <option value="Advanced">Advanced</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-600">Lead Mentor</label>
            <input
              value={courseInstructor}
              onChange={(e) => setCourseInstructor(e.target.value)}
              placeholder="Instructor name"
              className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-600">Duration</label>
            <input
              value={courseDuration}
              onChange={(e) => setCourseDuration(e.target.value)}
              placeholder="e.g. 6 Weeks · Self-paced"
              className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-600">
              Start Date (Optional)
            </label>
            <input
              type="date"
              value={courseStartDate}
              onChange={(e) => setCourseStartDate(e.target.value)}
              className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-600">
              Finish Date (Optional)
            </label>
            <input
              type="date"
              value={courseEndDate}
              onChange={(e) => setCourseEndDate(e.target.value)}
              className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-zinc-600">
            Short Summary (Card &amp; Subtitle)
          </label>
          <textarea
            rows={2}
            value={courseDescription}
            onChange={(e) => setCourseDescription(e.target.value)}
            className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-zinc-600">
            Course Details &amp; Overview (Shown on Course Home Page)
          </label>
          <textarea
            rows={3}
            value={courseDetails}
            onChange={(e) => setCourseDetails(e.target.value)}
            placeholder="Prerequisites, objectives, grading rubric, cohort schedule..."
            className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm"
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <label className="flex cursor-pointer items-center gap-2.5 rounded-md border border-emerald-200 bg-emerald-50/50 px-3 py-2 text-xs font-medium text-emerald-950">
            <input
              type="checkbox"
              checked={openEnrollment}
              onChange={(e) => setOpenEnrollment(e.target.checked)}
              className="h-4 w-4 rounded border-emerald-300 accent-emerald-700"
            />
            Open Enrollment (any logged-in student can 1-click enroll)
          </label>
          <label className="flex cursor-pointer items-center gap-2.5 rounded-md border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs font-medium text-zinc-800">
            <input
              type="checkbox"
              checked={enforceOrder}
              onChange={(e) => setEnforceOrder(e.target.checked)}
              className="h-4 w-4 rounded border-zinc-300 accent-zinc-900"
            />
            Enforce sequential lesson order
          </label>
          <select
            value={prerequisiteCourseId}
            onChange={(e) => setPrerequisiteCourseId(e.target.value)}
            className="rounded-md border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-800"
          >
            <option value="">No prerequisite course</option>
            {allCourses.map((c) => (
              <option key={c.id} value={String(c.id)}>
                Prerequisite: {c.title}
              </option>
            ))}
          </select>
        </div>

        <button
          type="submit"
          disabled={savingMeta}
          className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
        >
          {savingMeta ? "Saving..." : "Save Course Info"}
        </button>
      </form>

      {/* ASSIGNED COURSE INSTRUCTORS (Admin only RBAC) */}
      {isAdmin && (
        <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-5">
          <div>
            <h2 className="text-base font-semibold text-zinc-900">
              Assigned Course Instructors ({assignedInstructors.length})
            </h2>
            <p className="text-xs text-zinc-500">
              Assigned instructors can manage lessons, allowlists, grading, telemetry, and live
              sessions for this course only. They must sign in at least once first.
            </p>
          </div>
          <form onSubmit={assignInstructor} className="flex flex-col gap-2 sm:flex-row">
            <input
              type="email"
              required
              value={instructorEmail}
              onChange={(e) => setInstructorEmail(e.target.value)}
              placeholder="Instructor Google email..."
              className="flex-1 rounded-md border border-zinc-300 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={instructorBusy}
              className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
            >
              + Assign Instructor
            </button>
          </form>
          <div className="flex flex-wrap gap-2">
            {assignedInstructors.map((inst) => (
              <span
                key={inst.user_id}
                className="inline-flex items-center gap-2 rounded-full border border-zinc-200 bg-zinc-50 px-3 py-1 text-xs font-medium text-zinc-800"
              >
                <span>
                  {inst.full_name ? `${inst.full_name} (${inst.email})` : inst.email}
                </span>
                <button
                  type="button"
                  disabled={instructorBusy}
                  onClick={() => removeInstructor(inst)}
                  className="text-zinc-400 hover:text-red-600"
                  aria-label={`Remove ${inst.email}`}
                >
                  ×
                </button>
              </span>
            ))}
            {assignedInstructors.length === 0 && (
              <p className="text-xs text-zinc-400">No scoped instructors assigned to this course.</p>
            )}
          </div>
        </div>
      )}

      {/* ADD / EDIT LESSON */}
      <form
        id="lesson-editor"
        onSubmit={saveLesson}
        className="space-y-4 rounded-xl border border-zinc-200 bg-white p-5"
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
            <option value="live">Live Seminar / Session (Meet + Check-In Code)</option>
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
              Keep the Form inside your shared <strong>LMS Quizzes</strong> folder with Quiz mode
              &amp; Verified email enabled.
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

        {type === "live" && (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-600">
                  Session Date &amp; Time
                </label>
                <input
                  type="datetime-local"
                  required
                  value={liveStartTime}
                  onChange={(e) => setLiveStartTime(e.target.value)}
                  className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-600">
                  Duration (minutes)
                </label>
                <input
                  type="number"
                  min={15}
                  max={480}
                  value={liveDurationMinutes}
                  onChange={(e) => setLiveDurationMinutes(Number(e.target.value))}
                  className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-600">
                  Attendance Check-In Code
                </label>
                <input
                  required
                  value={liveCheckInCode}
                  onChange={(e) => setLiveCheckInCode(e.target.value)}
                  placeholder="e.g. HSTURS-SEM01"
                  className="w-full rounded-md border border-zinc-300 px-3 py-2 font-mono text-sm uppercase"
                />
              </div>
            </div>
            <input
              type="url"
              required
              value={liveMeetUrl}
              onChange={(e) => setLiveMeetUrl(e.target.value)}
              placeholder="Google Meet / Live Session URL (https://meet.google.com/...)"
              className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm"
            />
            <textarea
              rows={3}
              value={secondaryValue}
              onChange={(e) => setSecondaryValue(e.target.value)}
              placeholder="Optional seminar agenda, reading prep, or notes (Markdown + KaTeX)..."
              className="w-full rounded-md border border-zinc-300 p-3 font-mono text-xs"
            />
          </div>
        )}

        {type === "assignment" && (
          <PeerReviewBuilder config={peerReviewConfig} onChange={setPeerReviewConfig} />
        )}

        <CodeLabBuilder lab={codeLab} onChange={setCodeLab} />

        <CheckpointBuilder checkpoints={checkpoints} onChange={setCheckpoints} />

        <label className="flex items-center gap-2.5 rounded-lg border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm text-zinc-800">
          <input
            type="checkbox"
            checked={requirePrevious}
            onChange={(e) => setRequirePrevious(e.target.checked)}
            className="h-4 w-4 rounded border-zinc-300 text-zinc-900"
          />
          <span>
            <strong>Require previous lesson to be completed first</strong>{' '}
            <span className="text-xs text-zinc-500">
              (Uncheck to let students open this lesson immediately without completing the prior
              lesson)
            </span>
          </span>
        </label>

        <button
          type="submit"
          className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800"
        >
          {editingLessonId ? "Save Changes" : "Add Lesson"}
        </button>
      </form>

      {/* EXISTING LESSONS */}
      <div className="divide-y divide-zinc-200 overflow-hidden rounded-xl border border-zinc-200 bg-white">
        {lessons.map((l, idx) => (
          <div key={l.id} className="flex items-center justify-between px-4 py-3 text-sm">
            <div>
              <p className="text-xs text-zinc-500">
                #{l.order_index} · {l.section_title} · {l.type} ·{' '}
                <span className={l.require_previous !== false ? "text-amber-700" : "text-emerald-700"}>
                  {l.require_previous !== false ? "🔒 Requires previous" : "🔓 Open"}
                </span>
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

      {/* INTERACTIVE EMAIL CHECKLIST ALLOWLIST */}
      <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-zinc-900">
              Student Allowlist Checklist ({enrollments.length})
            </h2>
            <p className="text-xs text-zinc-500">
              Add one or more emails, select individually or all at once, and manage access cleanly.
            </p>
          </div>
          {enrollments.length > 0 && (
            <button
              type="button"
              onClick={copySelectedEmails}
              className="rounded-md border border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
            >
              {selectedIds.size > 0
                ? `Copy Selected (${selectedIds.size})`
                : "Copy All Emails"}
            </button>
          )}
        </div>

        {/* Add Email(s) Manually Bar */}
        <form onSubmit={addEmails} className="flex flex-col gap-2 sm:flex-row">
          <input
            value={newEmailInput}
            onChange={(e) => setNewEmailInput(e.target.value)}
            placeholder="Manual email invite (or paste multiple separated by commas/spaces)..."
            className="flex-1 rounded-md border border-zinc-300 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            disabled={bulkBusy}
            className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
          >
            + Add to Checklist
          </button>
        </form>

        {/* Enroll from Registered LMS Accounts Picker */}
        <div className="space-y-3 rounded-lg border border-emerald-200 bg-emerald-50/40 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-zinc-900">
                Enroll from Registered LMS Accounts ({registeredUsers.length})
              </h3>
              <p className="text-xs text-zinc-600">
                Search all students who created a Google account in HSTURS LMS and check the ones you want to enroll.
              </p>
            </div>
            <button
              type="button"
              onClick={enrollSelectedRegisteredUsers}
              disabled={selectedRegIds.size === 0 || regBusy}
              className="rounded-md bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-40"
            >
              {regBusy ? "Enrolling..." : `+ Enroll Selected (${selectedRegIds.size})`}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <input
              value={regSearch}
              onChange={(e) => setRegSearch(e.target.value)}
              placeholder="Search registered Gmail accounts or student names..."
              className="min-w-[240px] flex-1 rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-xs"
            />
            <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-zinc-800">
              <input
                type="checkbox"
                checked={allFilteredRegSelected}
                onChange={toggleSelectAllReg}
                disabled={unenrolledFilteredUsers.length === 0}
                className="h-4 w-4 rounded border-zinc-300 accent-emerald-700"
              />
              <span>Select All Unenrolled ({unenrolledFilteredUsers.length})</span>
            </label>
          </div>

          <div className="max-h-60 divide-y divide-zinc-100 overflow-y-auto rounded-md border border-zinc-200 bg-white text-xs">
            {filteredRegisteredUsers.map((u) => {
              const alreadyEnrolled = enrolledEmailSet.has(u.email.toLowerCase());
              const isChecked = alreadyEnrolled || selectedRegIds.has(u.id);
              return (
                <label
                  key={u.id}
                  className={`flex items-center justify-between gap-3 px-3 py-2 ${
                    alreadyEnrolled
                      ? "cursor-default bg-zinc-50/80 text-zinc-400"
                      : "cursor-pointer hover:bg-emerald-50/40"
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={isChecked}
                      disabled={alreadyEnrolled}
                      onChange={() => toggleRegOne(u.id)}
                      className="h-4 w-4 shrink-0 rounded border-zinc-300 accent-emerald-700"
                    />
                    <div className="min-w-0">
                      <p className="truncate font-medium text-zinc-900">{u.email}</p>
                      {u.full_name && (
                        <p className="truncate text-[11px] text-zinc-500">{u.full_name}</p>
                      )}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {u.role && u.role !== "student" && (
                      <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] font-medium uppercase text-zinc-600">
                        {u.role}
                      </span>
                    )}
                    {alreadyEnrolled ? (
                      <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                        Enrolled
                      </span>
                    ) : (
                      <span className="rounded-full border border-zinc-200 px-2 py-0.5 text-[10px] text-zinc-500">
                        Not enrolled
                      </span>
                    )}
                  </div>
                </label>
              );
            })}
            {filteredRegisteredUsers.length === 0 && (
              <p className="px-4 py-4 text-center text-xs text-zinc-500">
                {registeredUsers.length === 0
                  ? "No registered LMS accounts found yet (run migration-v7.sql if you haven't)."
                  : "No registered accounts match your search."}
              </p>
            )}
          </div>
        </div>

        {/* Checklist Bulk Action Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-200 bg-zinc-50 px-3.5 py-2.5">
          <div className="flex items-center gap-3">
            <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-zinc-800">
              <input
                type="checkbox"
                checked={allFilteredSelected}
                onChange={toggleSelectAll}
                disabled={filteredEnrollments.length === 0}
                className="h-4 w-4 rounded border-zinc-300 accent-zinc-900"
              />
              <span>
                Select All ({selectedIds.size}/{enrollments.length})
              </span>
            </label>

            <input
              value={emailSearch}
              onChange={(e) => setEmailSearch(e.target.value)}
              placeholder="Filter emails..."
              className="rounded border border-zinc-300 bg-white px-2.5 py-1 text-xs"
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={deleteSelectedInvites}
              disabled={selectedIds.size === 0 || bulkBusy}
              className="rounded-md border border-red-200 bg-white px-3 py-1 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-40"
            >
              Delete Selected ({selectedIds.size})
            </button>
            <button
              type="button"
              onClick={deleteAllInvites}
              disabled={enrollments.length === 0 || bulkBusy}
              className="rounded-md bg-red-600 px-3 py-1 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-40"
            >
              Delete All
            </button>
          </div>
        </div>

        {/* Checklist Rows */}
        <div className="divide-y divide-zinc-100 rounded-lg border border-zinc-200 text-sm">
          {filteredEnrollments.map((en) => {
            const checked = selectedIds.has(en.id);
            return (
              <div
                key={en.id}
                className={`flex items-center justify-between gap-3 px-3.5 py-2.5 ${
                  checked ? "bg-zinc-50" : "bg-white"
                }`}
              >
                <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleOne(en.id)}
                    className="h-4 w-4 shrink-0 rounded border-zinc-300 accent-zinc-900"
                  />
                  <span className="truncate font-medium text-zinc-800">{en.email}</span>
                  {en.user_id ? (
                    <Link
                      href={`/students/${en.user_id}`}
                      onClick={(e) => e.stopPropagation()}
                      className="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 hover:underline"
                    >
                      Joined · View Student →
                    </Link>
                  ) : (
                    <span className="shrink-0 rounded-full bg-zinc-100 px-2 py-0.5 text-[11px] text-zinc-500">
                      Pending
                    </span>
                  )}
                </label>

                <div className="flex shrink-0 items-center gap-3">
                  <span className="hidden text-xs text-zinc-400 sm:inline">
                    {new Date(en.enrolled_at).toLocaleDateString()}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeSingleInvite(en.id)}
                    disabled={bulkBusy}
                    className="text-xs text-red-600 hover:underline disabled:opacity-40"
                  >
                    Remove
                  </button>
                </div>
              </div>
            );
          })}
          {filteredEnrollments.length === 0 && (
            <p className="px-4 py-6 text-center text-xs text-zinc-500">
              {enrollments.length === 0
                ? "No students invited yet. Add an email above."
                : "No emails match your filter."}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
