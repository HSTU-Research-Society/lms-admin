"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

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
}

export default function AdminCoursesPage() {
  const supabase = createClient();
  const [courses, setCourses] = useState<Course[]>([]);

  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [category, setCategory] = useState("");
  const [level, setLevel] = useState("Foundational");
  const [instructor, setInstructor] = useState("");
  const [duration, setDuration] = useState("");
  const [description, setDescription] = useState("");
  const [details, setDetails] = useState("");
  const [saving, setSaving] = useState(false);

  async function loadCourses() {
    const { data } = await supabase
      .from("courses")
      .select("*")
      .order("created_at", { ascending: false });
    setCourses((data as Course[]) ?? []);
  }

  useEffect(() => {
    void loadCourses();
  }, []);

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
      level: level.trim() || "Foundational",
      instructor: instructor.trim(),
      duration: duration.trim(),
      description: description.trim(),
      details: details.trim(),
      published: true
    });

    setSaving(false);
    if (!error) {
      setTitle("");
      setSlug("");
      setImageUrl("");
      setCategory("");
      setLevel("Foundational");
      setInstructor("");
      setDuration("");
      setDescription("");
      setDetails("");
      void loadCourses();
    } else {
      alert(error.message);
    }
  }

  async function togglePublish(course: Course) {
    await supabase.from("courses").update({ published: !course.published }).eq("id", course.id);
    void loadCourses();
  }

  return (
    <div className="space-y-8">
      <form
        onSubmit={createCourse}
        className="space-y-4 rounded-xl border border-zinc-200 bg-white p-6"
      >
        <div>
          <h1 className="text-lg font-semibold text-zinc-900">Create New Course</h1>
          <p className="text-xs text-zinc-500">
            Add a Google Forms–style header image link and course metadata so cards and the course
            home page look polished.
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
          <input
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            placeholder="Category (e.g. Data Science)"
            className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
          />
          <select
            value={level}
            onChange={(e) => setLevel(e.target.value)}
            className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
          >
            <option value="Foundational">Foundational</option>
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

        <button
          type="submit"
          disabled={saving}
          className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
        >
          {saving ? "Creating..." : "Create Course"}
        </button>
      </form>

      {/* Course Cards Grid */}
      <div className="grid gap-5 sm:grid-cols-2">
        {courses.map((course) => (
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
              <span
                className={`absolute right-3 top-3 rounded px-2 py-0.5 text-[11px] font-medium ${
                  course.published
                    ? "bg-emerald-600 text-white"
                    : "bg-zinc-800/90 text-zinc-200"
                }`}
              >
                {course.published ? "Published" : "Draft"}
              </span>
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

              <div className="mt-auto flex items-center justify-between gap-2 border-t border-zinc-100 pt-4 text-xs">
                <button
                  onClick={() => togglePublish(course)}
                  className="rounded border border-zinc-300 px-3 py-1.5 font-medium text-zinc-700 hover:bg-zinc-50"
                >
                  {course.published ? "Unpublish" : "Publish"}
                </button>
                <Link
                  href={`/courses/${course.id}`}
                  className="rounded bg-zinc-900 px-3 py-1.5 font-medium text-white hover:bg-zinc-800"
                >
                  Manage Course &amp; Invites
                </Link>
              </div>
            </div>
          </div>
        ))}
        {courses.length === 0 && (
          <p className="col-span-full rounded-xl border border-zinc-200 bg-white px-4 py-8 text-center text-sm text-zinc-500">
            No courses yet.
          </p>
        )}
      </div>
    </div>
  );
}
