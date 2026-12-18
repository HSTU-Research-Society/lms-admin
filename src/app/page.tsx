"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

interface Course {
  id: number;
  slug: string;
  title: string;
  description: string;
  published: boolean;
}

export default function AdminCoursesPage() {
  const supabase = createClient();
  const [courses, setCourses] = useState<Course[]>([]);
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [description, setDescription] = useState("");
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
      description: description.trim(),
      published: true
    });

    setSaving(false);
    if (!error) {
      setTitle("");
      setSlug("");
      setDescription("");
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
        className="space-y-3 rounded-lg border border-zinc-200 bg-white p-5"
      >
        <h1 className="text-lg font-semibold text-zinc-900">Create New Course</h1>
        <div className="grid gap-3 sm:grid-cols-2">
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Course title (e.g. Calculus 101)"
            className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
          />
          <input
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            placeholder="Slug (optional, e.g. calculus-101)"
            className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
          />
        </div>
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Short description..."
          rows={2}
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

      <div className="divide-y divide-zinc-200 overflow-hidden rounded-lg border border-zinc-200 bg-white">
        {courses.map((course) => (
          <div key={course.id} className="flex items-center justify-between px-4 py-3">
            <div>
              <Link
                href={`/courses/${course.id}`}
                className="font-medium text-zinc-900 hover:underline"
              >
                {course.title}
              </Link>
              <p className="text-xs text-zinc-500">/{course.slug}</p>
            </div>
            <div className="flex items-center gap-3 text-xs">
              <button
                onClick={() => togglePublish(course)}
                className="rounded border border-zinc-300 px-2.5 py-1 text-zinc-700 hover:bg-zinc-50"
              >
                {course.published ? "Published" : "Draft"}
              </button>
              <Link
                href={`/courses/${course.id}`}
                className="rounded bg-zinc-900 px-2.5 py-1 font-medium text-white"
              >
                Manage Lessons & Invites
              </Link>
            </div>
          </div>
        ))}
        {courses.length === 0 && (
          <p className="px-4 py-6 text-center text-sm text-zinc-500">No courses yet.</p>
        )}
      </div>
    </div>
  );
}
