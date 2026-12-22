"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";

interface StudentProfile {
  id: string;
  email: string;
  full_name: string | null;
}

interface MentorOption {
  id: number;
  name: string;
  title: string;
}

interface PublicProjectRow {
  id: number;
  title: string;
  summary: string;
  category: string;
  status: "recruiting" | "in_progress" | "completed";
  mentor_id: number | null;
  lead_name: string;
  team_size: string;
  apply_url: string;
  resource_url: string;
  start_date: string | null;
  end_date: string | null;
  mentors: { name: string } | null;
}

interface StudentProjectRow {
  id: number;
  student_id: string;
  mentor_id: number | null;
  title: string;
  description: string;
  status: "assigned" | "in_progress" | "under_review" | "completed";
  due_date: string | null;
  resource_url: string;
  assigned_at: string;
  profiles: { email: string; full_name: string | null } | null;
  mentors: { name: string } | null;
}

export default function AdminProjectsPage() {
  const supabase = createClient();
  const [tab, setTab] = useState<"directory" | "assigned">("directory");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [currentUserId, setCurrentUserId] = useState("");
  const [mentors, setMentors] = useState<MentorOption[]>([]);
  const [students, setStudents] = useState<StudentProfile[]>([]);
  const [publicProjects, setPublicProjects] = useState<PublicProjectRow[]>([]);
  const [assignedProjects, setAssignedProjects] = useState<StudentProjectRow[]>([]);

  // Public Directory project form
  const [dirTitle, setDirTitle] = useState("");
  const [dirSummary, setDirSummary] = useState("");
  const [dirCategory, setDirCategory] = useState("");
  const [dirStatus, setDirStatus] = useState<PublicProjectRow["status"]>("recruiting");
  const [dirMentorId, setDirMentorId] = useState("");
  const [dirLead, setDirLead] = useState("");
  const [dirTeamSize, setDirTeamSize] = useState("");
  const [dirApplyUrl, setDirApplyUrl] = useState("");
  const [dirResourceUrl, setDirResourceUrl] = useState("");
  const [dirStartDate, setDirStartDate] = useState("");
  const [dirEndDate, setDirEndDate] = useState("");
  const [dirFilter, setDirFilter] = useState<"all" | "recruiting" | "in_progress" | "completed">("all");

  // Student-Assigned project form
  const [stuTitle, setStuTitle] = useState("");
  const [stuDesc, setStuDesc] = useState("");
  const [stuDueDate, setStuDueDate] = useState("");
  const [stuResourceUrl, setStuResourceUrl] = useState("");
  const [stuMentorId, setStuMentorId] = useState("");
  const [stuStatus, setStuStatus] = useState<StudentProjectRow["status"]>("assigned");
  const [stuSearch, setStuSearch] = useState("");
  const [stuSelectedIds, setStuSelectedIds] = useState<Set<string>>(new Set());

  async function loadAll() {
    setLoading(true);
    const [
      { data: authData },
      { data: mentorRows },
      { data: profileRows },
      { data: pubRows },
      { data: stuRows }
    ] = await Promise.all([
      supabase.auth.getUser(),
      supabase.from("mentors").select("id, name, title").order("name", { ascending: true }),
      supabase.from("profiles").select("id, email, full_name").order("email", { ascending: true }),
      supabase
        .from("projects")
        .select("*, mentors(name)")
        .order("created_at", { ascending: false }),
      supabase
        .from("student_projects")
        .select("*, profiles(email, full_name), mentors(name)")
        .order("assigned_at", { ascending: false })
    ]);

    setCurrentUserId(authData.user?.id ?? "");
    setMentors((mentorRows as MentorOption[]) ?? []);
    setStudents((profileRows as StudentProfile[]) ?? []);
    setPublicProjects((pubRows as unknown as PublicProjectRow[]) ?? []);
    setAssignedProjects((stuRows as unknown as StudentProjectRow[]) ?? []);
    setLoading(false);
  }

  useEffect(() => {
    void loadAll();
  }, []);

  const filteredDirectory = useMemo(() => {
    if (dirFilter === "all") return publicProjects;
    return publicProjects.filter((p) => p.status === dirFilter);
  }, [publicProjects, dirFilter]);

  const filteredStudents = useMemo(() => {
    const q = stuSearch.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) => s.email.toLowerCase().includes(q) || (s.full_name ?? "").toLowerCase().includes(q)
    );
  }, [students, stuSearch]);

  async function createDirectoryProject(e: React.FormEvent) {
    e.preventDefault();
    if (!dirTitle.trim()) return;
    setBusy(true);
    const { error } = await supabase.from("projects").insert({
      title: dirTitle.trim(),
      summary: dirSummary.trim(),
      category: dirCategory.trim(),
      status: dirStatus,
      mentor_id: dirMentorId ? Number(dirMentorId) : null,
      lead_name: dirLead.trim(),
      team_size: dirTeamSize.trim(),
      apply_url: dirApplyUrl.trim(),
      resource_url: dirResourceUrl.trim(),
      start_date: dirStartDate || null,
      end_date: dirEndDate || null,
      created_by: currentUserId || null
    });
    setBusy(false);
    if (error) {
      alert(error.message);
      return;
    }
    setDirTitle("");
    setDirSummary("");
    setDirCategory("");
    setDirMentorId("");
    setDirLead("");
    setDirTeamSize("");
    setDirApplyUrl("");
    setDirResourceUrl("");
    setDirStartDate("");
    setDirEndDate("");
    void loadAll();
  }

  async function updateDirectoryStatus(id: number, status: PublicProjectRow["status"]) {
    await supabase.from("projects").update({ status }).eq("id", id);
    setPublicProjects((prev) => prev.map((p) => (p.id === id ? { ...p, status } : p)));
  }

  async function deleteDirectoryProject(id: number) {
    if (!confirm("Delete this project from the public Projects directory?")) return;
    setBusy(true);
    await supabase.from("projects").delete().eq("id", id);
    setBusy(false);
    void loadAll();
  }

  async function assignProjectToStudents(e: React.FormEvent) {
    e.preventDefault();
    if (!stuTitle.trim() || stuSelectedIds.size === 0) return;
    setBusy(true);
    const rows = Array.from(stuSelectedIds).map((sid) => ({
      student_id: sid,
      mentor_id: stuMentorId ? Number(stuMentorId) : null,
      title: stuTitle.trim(),
      description: stuDesc.trim(),
      status: stuStatus,
      due_date: stuDueDate || null,
      resource_url: stuResourceUrl.trim()
    }));
    const { error } = await supabase.from("student_projects").insert(rows);
    setBusy(false);
    if (error) {
      alert(error.message);
      return;
    }
    setStuTitle("");
    setStuDesc("");
    setStuDueDate("");
    setStuResourceUrl("");
    setStuSelectedIds(new Set());
    void loadAll();
  }

  async function updateAssignedStatus(id: number, status: StudentProjectRow["status"]) {
    await supabase.from("student_projects").update({ status }).eq("id", id);
    setAssignedProjects((prev) => prev.map((p) => (p.id === id ? { ...p, status } : p)));
  }

  async function deleteAssignedProject(id: number) {
    if (!confirm("Delete this assigned student project?")) return;
    setBusy(true);
    await supabase.from("student_projects").delete().eq("id", id);
    setBusy(false);
    void loadAll();
  }

  function toggleStudent(id: string) {
    setStuSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900">Projects</h1>
          <p className="text-sm text-zinc-500">
            Manage recruiting &amp; completed projects in the public directory and assign research
            projects directly to students.
          </p>
        </div>

        <div className="flex rounded-lg border border-zinc-200 bg-white p-1 text-sm">
          <button
            type="button"
            onClick={() => setTab("directory")}
            className={`rounded-md px-4 py-1.5 font-medium transition ${
              tab === "directory" ? "bg-zinc-900 text-white" : "text-zinc-600 hover:text-zinc-900"
            }`}
          >
            Public Directory ({publicProjects.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("assigned")}
            className={`rounded-md px-4 py-1.5 font-medium transition ${
              tab === "assigned" ? "bg-zinc-900 text-white" : "text-zinc-600 hover:text-zinc-900"
            }`}
          >
            Student Assigned ({assignedProjects.length})
          </button>
        </div>
      </div>

      {loading ? (
        <div className="rounded-xl border border-zinc-200 bg-white p-8 text-center text-sm text-zinc-500">
          Loading projects...
        </div>
      ) : tab === "directory" ? (
        <div className="space-y-6">
          <form
            onSubmit={createDirectoryProject}
            className="space-y-3 rounded-xl border border-zinc-200 bg-white p-5"
          >
            <h2 className="text-base font-semibold text-zinc-900">
              Publish Project (Recruiting / In Progress / Completed)
            </h2>
            <div className="grid gap-3 sm:grid-cols-3">
              <input
                required
                value={dirTitle}
                onChange={(e) => setDirTitle(e.target.value)}
                placeholder="Project title"
                className="rounded-md border border-zinc-300 px-3 py-2 text-sm sm:col-span-2"
              />
              <select
                value={dirStatus}
                onChange={(e) => setDirStatus(e.target.value as PublicProjectRow["status"])}
                className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
              >
                <option value="recruiting">Recruiting</option>
                <option value="in_progress">In Progress</option>
                <option value="completed">Completed</option>
              </select>
              <input
                value={dirCategory}
                onChange={(e) => setDirCategory(e.target.value)}
                placeholder="Category (e.g. AI / ML, AgriTech)"
                className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
              />
              <select
                value={dirMentorId}
                onChange={(e) => setDirMentorId(e.target.value)}
                className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
              >
                <option value="">Assign Mentor (optional)</option>
                {mentors.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
              <input
                value={dirLead}
                onChange={(e) => setDirLead(e.target.value)}
                placeholder="Lead / Supervisor name (optional)"
                className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
              />
              <input
                value={dirTeamSize}
                onChange={(e) => setDirTeamSize(e.target.value)}
                placeholder="Team size (e.g. 4–6 researchers)"
                className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
              />
              <input
                value={dirApplyUrl}
                onChange={(e) => setDirApplyUrl(e.target.value)}
                placeholder="Application URL (for Recruiting)"
                className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
              />
              <input
                value={dirResourceUrl}
                onChange={(e) => setDirResourceUrl(e.target.value)}
                placeholder="Brief / Paper / GitHub URL"
                className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
              />
              <input
                type="date"
                value={dirStartDate}
                onChange={(e) => setDirStartDate(e.target.value)}
                className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
              />
              <input
                type="date"
                value={dirEndDate}
                onChange={(e) => setDirEndDate(e.target.value)}
                className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
              />
            </div>
            <textarea
              rows={2}
              value={dirSummary}
              onChange={(e) => setDirSummary(e.target.value)}
              placeholder="Project summary, objectives, or completed findings..."
              className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={busy}
              className="rounded-md bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              + Publish Project
            </button>
          </form>

          <div className="space-y-3 rounded-xl border border-zinc-200 bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-zinc-900">
                All Directory Projects ({filteredDirectory.length})
              </h2>
              <div className="flex flex-wrap gap-1.5 text-xs">
                {(["all", "recruiting", "in_progress", "completed"] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setDirFilter(st)}
                    className={
                      dirFilter === st
                        ? "rounded-full bg-zinc-900 px-3 py-1 font-semibold text-white"
                        : "rounded-full border border-zinc-300 px-3 py-1 text-zinc-600 hover:bg-zinc-50"
                    }
                  >
                    {st === "all" ? "All" : st.replace("_", " ")}
                  </button>
                ))}
              </div>
            </div>

            <div className="divide-y divide-zinc-100 text-sm">
              {filteredDirectory.map((p) => (
                <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <p className="font-semibold text-zinc-900">{p.title}</p>
                    <p className="text-xs text-zinc-500">
                      {[p.category, p.mentors?.name || p.lead_name, p.team_size]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={p.status}
                      onChange={(e) =>
                        updateDirectoryStatus(p.id, e.target.value as PublicProjectRow["status"])
                      }
                      className="rounded border border-zinc-300 bg-white px-2 py-1 text-xs"
                    >
                      <option value="recruiting">Recruiting</option>
                      <option value="in_progress">In Progress</option>
                      <option value="completed">Completed</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => deleteDirectoryProject(p.id)}
                      className="text-xs text-red-600 hover:underline"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
              {filteredDirectory.length === 0 && (
                <p className="py-5 text-center text-xs text-zinc-500">No projects in this view yet.</p>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          <form
            onSubmit={assignProjectToStudents}
            className="space-y-3 rounded-xl border border-zinc-200 bg-white p-5"
          >
            <h2 className="text-base font-semibold text-zinc-900">Assign Project to Student(s)</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                required
                value={stuTitle}
                onChange={(e) => setStuTitle(e.target.value)}
                placeholder="Project Title"
                className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
              />
              <select
                value={stuMentorId}
                onChange={(e) => setStuMentorId(e.target.value)}
                className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
              >
                <option value="">Optional Supervising Mentor</option>
                {mentors.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
              <select
                value={stuStatus}
                onChange={(e) => setStuStatus(e.target.value as StudentProjectRow["status"])}
                className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
              >
                <option value="assigned">Assigned</option>
                <option value="in_progress">In Progress</option>
                <option value="under_review">Under Review</option>
                <option value="completed">Completed</option>
              </select>
              <input
                type="date"
                value={stuDueDate}
                onChange={(e) => setStuDueDate(e.target.value)}
                className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
              />
            </div>
            <input
              value={stuResourceUrl}
              onChange={(e) => setStuResourceUrl(e.target.value)}
              placeholder="Project Brief / GitHub / Google Doc URL (optional)"
              className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm"
            />
            <textarea
              rows={2}
              value={stuDesc}
              onChange={(e) => setStuDesc(e.target.value)}
              placeholder="Deliverables, milestones, or notes..."
              className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm"
            />

            <div className="space-y-2">
              <input
                value={stuSearch}
                onChange={(e) => setStuSearch(e.target.value)}
                placeholder="Search registered student Gmail accounts..."
                className="w-full rounded-md border border-zinc-300 px-3 py-1.5 text-xs"
              />
              <div className="max-h-44 divide-y divide-zinc-100 overflow-y-auto rounded-md border border-zinc-200 text-xs">
                {filteredStudents.map((s) => (
                  <label
                    key={s.id}
                    className="flex cursor-pointer items-center gap-2.5 px-3 py-2 hover:bg-zinc-50"
                  >
                    <input
                      type="checkbox"
                      checked={stuSelectedIds.has(s.id)}
                      onChange={() => toggleStudent(s.id)}
                      className="h-4 w-4 rounded accent-emerald-700"
                    />
                    <span className="font-medium text-zinc-900">{s.email}</span>
                    {s.full_name && <span className="text-zinc-500">({s.full_name})</span>}
                  </label>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={busy || stuSelectedIds.size === 0}
              className="rounded-md bg-zinc-900 px-4 py-2 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-40"
            >
              Assign Project ({stuSelectedIds.size} selected)
            </button>
          </form>

          <div className="space-y-2 rounded-xl border border-zinc-200 bg-white p-5">
            <h2 className="text-base font-semibold text-zinc-900">
              Assigned Student Projects ({assignedProjects.length})
            </h2>
            <div className="divide-y divide-zinc-100 text-sm">
              {assignedProjects.map((p) => (
                <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <p className="font-semibold text-zinc-900">{p.title}</p>
                    <p className="text-xs text-zinc-500">
                      Student: {p.profiles?.email}
                      {p.mentors?.name ? ` · Mentor: ${p.mentors.name}` : ""}
                      {p.due_date ? ` · Due ${p.due_date}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={p.status}
                      onChange={(e) =>
                        updateAssignedStatus(p.id, e.target.value as StudentProjectRow["status"])
                      }
                      className="rounded border border-zinc-300 bg-white px-2 py-1 text-xs"
                    >
                      <option value="assigned">Assigned</option>
                      <option value="in_progress">In Progress</option>
                      <option value="under_review">Under Review</option>
                      <option value="completed">Completed</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => deleteAssignedProject(p.id)}
                      className="text-xs text-red-600 hover:underline"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
              {assignedProjects.length === 0 && (
                <p className="py-5 text-center text-xs text-zinc-500">
                  No student projects assigned yet.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
