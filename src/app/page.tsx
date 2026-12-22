"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

interface Category {
  id: number;
  name: string;
  description: string;
}

interface Course {
  id: number;
  slug: string;
  title: string;
  description: string;
  image_url?: string;
  instructor?: string;
  duration?: string;
  level?: string;
  category?: string;
  details?: string;
  published: boolean;
  open_enrollment?: boolean;
}

export default function AdminCoursesPage() {
  const supabase = createClient();
  const [role, setRole] = useState<"admin" | "instructor" | "mentor" | null>(null);
  const [courses, setCourses] = useState<Course[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);

  // Category manager state
  const [newCatName, setNewCatName] = useState("");
  const [newCatDesc, setNewCatDesc] = useState("");
  const [catBusy, setCatBusy] = useState(false);

  // Course filter
  const [filterCat, setFilterCat] = useState("all");

  // Create course form state
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [category, setCategory] = useState("");
  const [level, setLevel] = useState("Beginner");
  const [instructor, setInstructor] = useState("");
  const [duration, setDuration] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [description, setDescription] = useState("");
  const [details, setDetails] = useState("");
  const [enforceOrder, setEnforceOrder] = useState(false);
  const [openEnrollment, setOpenEnrollment] = useState(false);
  const [prerequisiteCourseId, setPrerequisiteCourseId] = useState<string>("");
  const [saving, setSaving] = useState(false);

  async function loadAll() {
    const [{ data: authData }, { data: courseRows }, { data: catRows }] = await Promise.all([
      supabase.auth.getUser(),
      supabase.from("courses").select("*").order("created_at", { ascending: false }),
      supabase.from("categories").select("*").order("name", { ascending: true })
    ]);
    if (authData.user) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", authData.user.id)
        .maybeSingle();
      if (profile?.role === "admin" || profile?.role === "instructor" || profile?.role === "mentor") {
        setRole(profile.role);
      }
    }
    setCourses((courseRows as Course[]) ?? []);
    setCategories((catRows as Category[]) ?? []);
  }

  useEffect(() => {
    void loadAll();
  }, []);

  async function addCategory(e: React.FormEvent) {
    e.preventDefault();
    const clean = newCatName.trim();
    if (!clean) return;
    setCatBusy(true);
    const { error } = await supabase
      .from("categories")
      .insert({ name: clean, description: newCatDesc.trim() });
    setCatBusy(false);
    if (error) {
      alert(error.message);
      return;
    }
    setNewCatName("");
    setNewCatDesc("");
    void loadAll();
  }

  async function deleteCategory(cat: Category) {
    if (!confirm(`Delete category track "${cat.name}"? Existing courses keep their label.`)) return;
    setCatBusy(true);
    await supabase.from("categories").delete().eq("id", cat.id);
    setCatBusy(false);
    void loadAll();
  }

  async function createCourse(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const cleanSlug =
      slug.trim() ||
      title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "");

    const { error } = await supabase.from("courses").insert({
      title: title.trim(),
      slug: cleanSlug,
      image_url: imageUrl.trim(),
      category: category.trim(),
      level: level.trim() || "Beginner",
      instructor: instructor.trim(),
      duration: duration.trim(),
      start_date: startDate || null,
      end_date: endDate || null,
      description: description.trim(),
      details: details.trim(),
      enforce_order: enforceOrder,
      open_enrollment: openEnrollment,
      prerequisite_course_id: prerequisiteCourseId ? Number(prerequisiteCourseId) : null,
      published: true
    });

    setSaving(false);
    if (!error) {
      setTitle("");
      setSlug("");
      setImageUrl("");
      setCategory("");
      setLevel("Beginner");
      setInstructor("");
      setDuration("");
      setStartDate("");
      setEndDate("");
      setDescription("");
      setDetails("");
      setEnforceOrder(false);
      setOpenEnrollment(false);
      setPrerequisiteCourseId("");
      void loadAll();
    } else {
      alert(error.message);
    }
  }

  async function togglePublish(course: Course) {
    await supabase.from("courses").update({ published: !course.published }).eq("id", course.id);
    void loadAll();
  }

  async function toggleOpenEnrollment(course: Course) {
    await supabase
      .from("courses")
      .update({ open_enrollment: !course.open_enrollment })
      .eq("id", course.id);
    void loadAll();
  }

  const visibleCourses =
    filterCat === "all"
      ? courses
      : courses.filter((c) => (c.category ?? "").trim() === filterCat);

  const isAdmin = role === "admin";

  if (role === "mentor") {
    return (
      <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-6 text-sm text-emerald-950">
        <h1 className="text-lg font-semibold text-emerald-950">Mentor Workspace</h1>
        <p className="mt-1 text-emerald-900">
          Manage your mentor profile, confirm student appointments, assign mentee tasks, and publish
          recruiting or completed research projects.
        </p>
        <Link
          href="/mentor"
          className="mt-4 inline-flex rounded-md bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
        >
          Open Mentor Workspace →
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {role === "instructor" && (
        <div className="rounded-xl border border-blue-200 bg-blue-50 px-5 py-3.5 text-sm text-blue-900">
          <strong>Instructor Workspace</strong> — Showing only the courses assigned to you. You can
          manage lessons, student allowlists, grading, telemetry, and live sessions within your
          assigned courses.
        </div>
      )}

      {/* COURSE CATEGORIES / TRACKS MANAGER (Admin only) */}
      {isAdmin && (
      <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-6">
        <div>
          <h2 className="text-base font-semibold text-zinc-900">Course Categories / Tracks</h2>
          <p className="text-xs text-zinc-500">
            Create your own discipline tracks (e.g. AI / ML, Engineering, Biomedical) so students
            only browse and filter relevant cohorts.
          </p>
        </div>

        <form onSubmit={addCategory} className="flex flex-col gap-2 sm:flex-row">
          <input
            required
            value={newCatName}
            onChange={(e) => setNewCatName(e.target.value)}
            placeholder="Track name..."
            className="flex-1 rounded-md border border-zinc-300 px-3 py-2 text-sm"
          />
          <input
            value={newCatDesc}
            onChange={(e) => setNewCatDesc(e.target.value)}
            placeholder="Short description (optional)..."
            className="flex-1 rounded-md border border-zinc-300 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            disabled={catBusy}
            className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
          >
            + Add Track
          </button>
        </form>

        <div className="flex flex-wrap gap-2">
          {categories.map((cat) => (
            <span
              key={cat.id}
              title={cat.description || cat.name}
              className="inline-flex items-center gap-2 rounded-full border border-zinc-200 bg-zinc-50 px-3 py-1 text-xs font-medium text-zinc-800"
            >
              {cat.name}
              <button
                type="button"
                onClick={() => deleteCategory(cat)}
                disabled={catBusy}
                className="text-zinc-400 hover:text-red-600"
                aria-label={`Delete ${cat.name}`}
              >
                ×
              </button>
            </span>
          ))}
          {categories.length === 0 && (
            <p className="text-xs text-zinc-400">No category tracks created yet.</p>
          )}
        </div>
      </div>
      )}

      {/* CREATE NEW COURSE (Admin only) */}
      {isAdmin && (
      <form
        onSubmit={createCourse}
        className="space-y-4 rounded-xl border border-zinc-200 bg-white p-6"
      >
        <div>
          <h1 className="text-lg font-semibold text-zinc-900">Create New Course</h1>
          <p className="text-xs text-zinc-500">
            Assign a category track, header image link, and course metadata.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Course title (e.g. Research Methodology 101)"
            className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
          />
          <input
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            placeholder="Slug (optional, e.g. research-methodology-101)"
            className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
          />
        </div>

        <div className="space-y-2">
          <input
            type="url"
            value={imageUrl}
            onChange={(e) => setImageUrl(e.target.value)}
            placeholder="Header / Card Image URL (https://...)"
            className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm"
          />
          {imageUrl.trim() && (
            <div className="overflow-hidden rounded-lg border border-zinc-200 bg-zinc-950">
              <img
                src={imageUrl.trim()}
                alt="Course banner preview"
                className="h-36 w-full object-cover"
              />
            </div>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-4">
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm"
          >
            <option value="">No category track</option>
            {categories.map((c) => (
              <option key={c.id} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            value={level}
            onChange={(e) => setLevel(e.target.value)}
            className="rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm"
          >
            <option value="Beginner">Beginner</option>
            <option value="Intermediate">Intermediate</option>
            <option value="Advanced">Advanced</option>
          </select>
          <input
            value={instructor}
            onChange={(e) => setInstructor(e.target.value)}
            placeholder="Lead Mentor / Instructor"
            className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
          />
          <input
            value={duration}
            onChange={(e) => setDuration(e.target.value)}
            placeholder="Duration (e.g. 6 Weeks)"
            className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-600">
              Course Start Date (optional)
            </label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-600">
              Course Finish Date (optional)
            </label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Short summary shown on course cards..."
          rows={2}
          className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm"
        />

        <textarea
          value={details}
          onChange={(e) => setDetails(e.target.value)}
          placeholder="Extended course details, prerequisites, and learning outcomes shown on the course home page..."
          rows={3}
          className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm"
        />

        <div className="grid gap-3 sm:grid-cols-3">
          <label className="flex cursor-pointer items-center gap-2.5 rounded-md border border-emerald-200 bg-emerald-50/50 px-3 py-2 text-xs font-medium text-emerald-950">
            <input
              type="checkbox"
              checked={openEnrollment}
              onChange={(e) => setOpenEnrollment(e.target.checked)}
              className="h-4 w-4 rounded border-emerald-300 accent-emerald-700"
            />
            Open Enrollment (1-click self-enroll for any signed-in student)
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
            {courses.map((c) => (
              <option key={c.id} value={String(c.id)}>
                Prerequisite: {c.title}
              </option>
            ))}
          </select>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
        >
          {saving ? "Creating..." : "Create Course"}
        </button>
      </form>
      )}

      {/* FILTER BY TRACK + COURSE CARDS */}
      <div className="space-y-4">
        {categories.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setFilterCat("all")}
              className={
                filterCat === "all"
                  ? "rounded-full bg-zinc-900 px-3.5 py-1 text-xs font-medium text-white"
                  : "rounded-full border border-zinc-200 bg-white px-3.5 py-1 text-xs text-zinc-600 hover:bg-zinc-50"
              }
            >
              All ({courses.length})
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setFilterCat(cat.name)}
                className={
                  filterCat === cat.name
                    ? "rounded-full bg-zinc-900 px-3.5 py-1 text-xs font-medium text-white"
                    : "rounded-full border border-zinc-200 bg-white px-3.5 py-1 text-xs text-zinc-600 hover:bg-zinc-50"
                }
              >
                {cat.name}
              </button>
            ))}
          </div>
        )}

        <div className="grid gap-5 sm:grid-cols-2">
          {visibleCourses.map((course) => (
            <div
              key={course.id}
              className="flex flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white"
            >
              <div className="relative h-32 w-full bg-zinc-900">
                {course.image_url ? (
                  <img
                    src={course.image_url}
                    alt={course.title}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-xs font-medium text-zinc-500">
                    No header image set
                  </div>
                )}
                <div className="absolute right-3 top-3 flex items-center gap-1.5">
                  <span
                    className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                      course.open_enrollment
                        ? "bg-teal-600 text-white"
                        : "bg-zinc-900/80 text-zinc-100"
                    }`}
                  >
                    {course.open_enrollment ? "Open" : "Invite Only"}
                  </span>
                  <span
                    className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                      course.published
                        ? "bg-emerald-600 text-white"
                        : "bg-zinc-800/90 text-zinc-200"
                    }`}
                  >
                    {course.published ? "Published" : "Draft"}
                  </span>
                </div>
              </div>

              <div className="flex flex-1 flex-col p-4">
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-500">
                  {course.category && (
                    <span className="rounded bg-zinc-100 px-2 py-0.5 font-medium text-zinc-700">
                      {course.category}
                    </span>
                  )}
                  {course.level && <span>{course.level}</span>}
                  {course.duration && <span>· {course.duration}</span>}
                </div>

                <Link
                  href={`/courses/${course.id}`}
                  className="mt-1.5 text-base font-semibold text-zinc-900 hover:underline"
                >
                  {course.title}
                </Link>
                <p className="text-xs text-zinc-500">/{course.slug}</p>
                {course.instructor && (
                  <p className="mt-1 text-xs text-zinc-600">Mentor: {course.instructor}</p>
                )}

                <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-4 text-xs">
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => togglePublish(course)}
                      className="rounded border border-zinc-300 px-2.5 py-1.5 font-medium text-zinc-700 hover:bg-zinc-50"
                    >
                      {course.published ? "Unpublish" : "Publish"}
                    </button>
                    <button
                      onClick={() => toggleOpenEnrollment(course)}
                      className={`rounded border px-2.5 py-1.5 font-medium ${
                        course.open_enrollment
                          ? "border-teal-300 bg-teal-50 text-teal-800 hover:bg-teal-100"
                          : "border-zinc-300 text-zinc-700 hover:bg-zinc-50"
                      }`}
                    >
                      {course.open_enrollment ? "Set Invite Only" : "Set Open"}
                    </button>
                  </div>
                  <Link
                    href={`/courses/${course.id}`}
                    className="rounded bg-zinc-900 px-3 py-1.5 font-medium text-white hover:bg-zinc-800"
                  >
                    Manage Course
                  </Link>
                </div>
              </div>
            </div>
          ))}
          {visibleCourses.length === 0 && (
            <p className="col-span-full rounded-xl border border-zinc-200 bg-white px-4 py-8 text-center text-sm text-zinc-500">
              No courses in this track yet.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
