"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";

interface StudentProfile {
  id: string;
  email: string;
  full_name: string | null;
  role: string;
}

interface Mentor {
  id: number;
  name: string;
  title: string;
  email: string;
  bio: string;
  contact_url: string;
}

interface StudentMentorRow {
  id: number;
  student_id: string;
  mentor_id: number;
  note: string;
  assigned_at: string;
  profiles: { email: string; full_name: string | null } | null;
  mentors: { name: string; title: string; email: string } | null;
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

export default function MentorsProjectsPage() {
  const supabase = createClient();
  const [tab, setTab] = useState<"mentors" | "projects">("mentors");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [students, setStudents] = useState<StudentProfile[]>([]);
  const [mentors, setMentors] = useState<Mentor[]>([]);
  const [assignments, setAssignments] = useState<StudentMentorRow[]>([]);
  const [projects, setProjects] = useState<StudentProjectRow[]>([]);

  // Promote Mentor Role state
  const [promoteEmail, setPromoteEmail] = useState("");
  const [promoteBusy, setPromoteBusy] = useState(false);

  // Create Mentor state
  const [mentorName, setMentorName] = useState("");
  const [mentorTitle, setMentorTitle] = useState("");
  const [mentorEmail, setMentorEmail] = useState("");
  const [mentorContact, setMentorContact] = useState("");
  const [mentorBio, setMentorBio] = useState("");

  // Assign Mentor state
  const [selectedMentorId, setSelectedMentorId] = useState("");
  const [mentorNote, setMentorNote] = useState("");
  const [mentorStudentSearch, setMentorStudentSearch] = useState("");
  const [mentorStudentIds, setMentorStudentIds] = useState<Set<string>>(new Set());

  // Assign Project state
  const [projTitle, setProjTitle] = useState("");
  const [projDesc, setProjDesc] = useState("");
  const [projDueDate, setProjDueDate] = useState("");
  const [projResourceUrl, setProjResourceUrl] = useState("");
  const [projMentorId, setProjMentorId] = useState("");
  const [projStatus, setProjStatus] = useState<StudentProjectRow["status"]>("assigned");
  const [projStudentSearch, setProjStudentSearch] = useState("");
  const [projStudentIds, setProjStudentIds] = useState<Set<string>>(new Set());

  async function loadAll() {
    setLoading(true);
    const [
      { data: profileRows },
      { data: mentorRows },
      { data: assignRows },
      { data: projectRows }
    ] = await Promise.all([
      supabase.from("profiles").select("id, email, full_name, role").order("email"),
      supabase.from("mentors").select("*").order("created_at", { ascending: false }),
      supabase
        .from("student_mentors")
        .select("*, profiles(email, full_name), mentors(name, title, email)")
        .order("assigned_at", { ascending: false }),
      supabase
        .from("student_projects")
        .select("*, profiles(email, full_name), mentors(name)")
        .order("assigned_at", { ascending: false })
    ]);

    setStudents((profileRows as StudentProfile[]) ?? []);
    setMentors((mentorRows as Mentor[]) ?? []);
    setAssignments((assignRows as unknown as StudentMentorRow[]) ?? []);
    setProjects((projectRows as unknown as StudentProjectRow[]) ?? []);
    setLoading(false);
  }

  useEffect(() => {
    void loadAll();
  }, []);

  const filteredMentorStudents = useMemo(() => {
    const q = mentorStudentSearch.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) =>
        s.email.toLowerCase().includes(q) || (s.full_name ?? "").toLowerCase().includes(q)
    );
  }, [students, mentorStudentSearch]);

  const filteredProjStudents = useMemo(() => {
    const q = projStudentSearch.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) =>
        s.email.toLowerCase().includes(q) || (s.full_name ?? "").toLowerCase().includes(q)
    );
  }, [students, projStudentSearch]);

  async function createMentor(e: React.FormEvent) {
    e.preventDefault();
    if (!mentorName.trim()) return;
    setBusy(true);
    const { error } = await supabase.from("mentors").insert({
      name: mentorName.trim(),
      title: mentorTitle.trim(),
      email: mentorEmail.trim(),
      contact_url: mentorContact.trim(),
      bio: mentorBio.trim()
    });
    setBusy(false);
    if (error) {
      alert(error.message);
      return;
    }
    setMentorName("");
    setMentorTitle("");
    setMentorEmail("");
    setMentorContact("");
    setMentorBio("");
    void loadAll();
  }

  async function deleteMentor(m: Mentor) {
    if (!confirm(`Delete mentor "${m.name}"? Their student assignments will also be removed.`)) return;
    setBusy(true);
    await supabase.from("mentors").delete().eq("id", m.id);
    setBusy(false);
    void loadAll();
  }

  async function assignMentorToStudents(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedMentorId || mentorStudentIds.size === 0) return;
    setBusy(true);
    const rows = Array.from(mentorStudentIds).map((sid) => ({
      student_id: sid,
      mentor_id: Number(selectedMentorId),
      note: mentorNote.trim()
    }));
    const { error } = await supabase
      .from("student_mentors")
      .upsert(rows, { onConflict: "student_id,mentor_id" });
    setBusy(false);
    if (error) {
      alert(error.message);
      return;
    }
    setMentorStudentIds(new Set());
    setMentorNote("");
    void loadAll();
  }

  async function removeAssignment(id: number) {
    setBusy(true);
    await supabase.from("student_mentors").delete().eq("id", id);
    setBusy(false);
    void loadAll();
  }

  async function createAndAssignProjects(e: React.FormEvent) {
    e.preventDefault();
    if (!projTitle.trim() || projStudentIds.size === 0) return;
    setBusy(true);
    const rows = Array.from(projStudentIds).map((sid) => ({
      student_id: sid,
      mentor_id: projMentorId ? Number(projMentorId) : null,
      title: projTitle.trim(),
      description: projDesc.trim(),
      status: projStatus,
      due_date: projDueDate || null,
      resource_url: projResourceUrl.trim()
    }));
    const { error } = await supabase.from("student_projects").insert(rows);
    setBusy(false);
    if (error) {
      alert(error.message);
      return;
    }
    setProjTitle("");
    setProjDesc("");
    setProjDueDate("");
    setProjResourceUrl("");
    setProjMentorId("");
    setProjStatus("assigned");
    setProjStudentIds(new Set());
    void loadAll();
  }

  async function updateProjectStatus(id: number, status: StudentProjectRow["status"]) {
    await supabase.from("student_projects").update({ status }).eq("id", id);
    setProjects((prev) => prev.map((p) => (p.id === id ? { ...p, status } : p)));
  }

  async function deleteProject(id: number) {
    if (!confirm("Delete this assigned project?")) return;
    setBusy(true);
    await supabase.from("student_projects").delete().eq("id", id);
    setBusy(false);
    void loadAll();
  }

  const mentorRoleAccounts = useMemo(
    () => students.filter((s) => s.role === "mentor"),
    [students]
  );

  async function promoteMentorAccount(e: React.FormEvent) {
    e.preventDefault();
    const clean = promoteEmail.trim().toLowerCase();
    if (!clean) return;
    setPromoteBusy(true);
    const { error } = await supabase.rpc("promote_mentor_by_email", { target_email: clean });
    setPromoteBusy(false);
    if (error) {
      alert(error.message);
      return;
    }
    setPromoteEmail("");
    void loadAll();
  }

  async function demoteMentorAccount(user: StudentProfile) {
    if (!confirm(`Revoke mentor portal access for ${user.email}?`)) return;
    setPromoteBusy(true);
    const { error } = await supabase.rpc("demote_mentor_by_id", { target_user_id: user.id });
    setPromoteBusy(false);
    if (error) {
      alert(error.message);
      return;
    }
    void loadAll();
  }

  function toggleSet(setter: React.Dispatch<React.SetStateAction<Set<string>>>, id: string) {
    setter((prev) => {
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
          <h1 className="text-2xl font-bold text-zinc-900">Mentors &amp; Projects</h1>
          <p className="text-sm text-zinc-500">
            Assign research mentors and projects to students; they appear directly on each
            student&apos;s dashboard.
          </p>
        </div>

        <div className="flex rounded-lg border border-zinc-200 bg-white p-1 text-sm">
          <button
            type="button"
            onClick={() => setTab("mentors")}
            className={`rounded-md px-4 py-1.5 font-medium transition ${
              tab === "mentors" ? "bg-zinc-900 text-white" : "text-zinc-600 hover:text-zinc-900"
            }`}
          >
            Mentors ({mentors.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("projects")}
            className={`rounded-md px-4 py-1.5 font-medium transition ${
              tab === "projects" ? "bg-zinc-900 text-white" : "text-zinc-600 hover:text-zinc-900"
            }`}
          >
            Projects ({projects.length})
          </button>
        </div>
      </div>

      {loading ? (
        <div className="rounded-xl border border-zinc-200 bg-white p-8 text-center text-sm text-zinc-500">
          Loading mentors &amp; projects...
        </div>
      ) : tab === "mentors" ? (
        <div className="space-y-6">
          {/* 0. Mentor Role Accounts (Admin RBAC) */}
          <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/40 p-5">
            <div>
              <h2 className="text-base font-semibold text-zinc-900">
                Mentor Portal Accounts ({mentorRoleAccounts.length})
              </h2>
              <p className="text-xs text-zinc-600">
                Promote a registered Gmail account to the <strong>Mentor</strong> role so they can sign in to
                the Mentor Workspace (manage appointments, assign mentee tasks, and publish projects).
              </p>
            </div>
            <form onSubmit={promoteMentorAccount} className="flex flex-col gap-2 sm:flex-row">
              <input
                required
                type="email"
                value={promoteEmail}
                onChange={(e) => setPromoteEmail(e.target.value)}
                placeholder="Registered Gmail address to promote to Mentor..."
                className="flex-1 rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm"
              />
              <button
                type="submit"
                disabled={promoteBusy}
                className="rounded-md bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
              >
                {promoteBusy ? "Promoting..." : "+ Assign Mentor Role"}
              </button>
            </form>
            {mentorRoleAccounts.length > 0 && (
              <div className="divide-y divide-zinc-200/70 rounded-md border border-zinc-200 bg-white text-xs">
                {mentorRoleAccounts.map((acc) => (
                  <div key={acc.id} className="flex items-center justify-between px-3 py-2">
                    <div>
                      <span className="font-medium text-zinc-900">{acc.email}</span>
                      {acc.full_name && <span className="ml-2 text-zinc-500">({acc.full_name})</span>}
                    </div>
                    <button
                      type="button"
                      disabled={promoteBusy}
                      onClick={() => demoteMentorAccount(acc)}
                      className="text-red-600 hover:underline"
                    >
                      Revoke
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 1. Create Mentor Profile */}
          <form onSubmit={createMentor} className="space-y-3 rounded-xl border border-zinc-200 bg-white p-5">
            <h2 className="text-base font-semibold text-zinc-900">Add Mentor Profile</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                required
                value={mentorName}
                onChange={(e) => setMentorName(e.target.value)}
                placeholder="Mentor Full Name (e.g. Dr. Helal Uddin)"
                className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
              />
              <input
                value={mentorTitle}
                onChange={(e) => setMentorTitle(e.target.value)}
                placeholder="Title / Dept (e.g. Research Advisor, CSE)"
                className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
              />
              <input
                value={mentorEmail}
                onChange={(e) => setMentorEmail(e.target.value)}
                placeholder="Mentor Email"
                className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
              />
              <input
                value={mentorContact}
                onChange={(e) => setMentorContact(e.target.value)}
                placeholder="Contact / Google Scholar / Meet URL (optional)"
                className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
              />
            </div>
            <textarea
              rows={2}
              value={mentorBio}
              onChange={(e) => setMentorBio(e.target.value)}
              placeholder="Short research focus / bio..."
              className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={busy}
              className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
            >
              + Add Mentor
            </button>

            {mentors.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-2 border-t border-zinc-100 pt-3">
                {mentors.map((m) => (
                  <span
                    key={m.id}
                    className="inline-flex items-center gap-2 rounded-full border border-zinc-200 bg-zinc-50 px-3 py-1 text-xs text-zinc-800"
                  >
                    <strong>{m.name}</strong>
                    {m.title && <span className="text-zinc-500">· {m.title}</span>}
                    <button
                      type="button"
                      onClick={() => deleteMentor(m)}
                      className="text-red-500 hover:text-red-700"
                      title="Delete mentor"
                    >
                      ✕
                    </button>
                  </span>
                ))}
              </div>
            )}
          </form>

          {/* 2. Assign Mentor to Students */}
          <form
            onSubmit={assignMentorToStudents}
            className="space-y-4 rounded-xl border border-zinc-200 bg-white p-5"
          >
            <h2 className="text-base font-semibold text-zinc-900">Assign Mentor to Students</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <select
                required
                value={selectedMentorId}
                onChange={(e) => setSelectedMentorId(e.target.value)}
                className="rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">Select a mentor...</option>
                {mentors.map((m) => (
                  <option key={m.id} value={String(m.id)}>
                    {m.name} {m.title ? `— ${m.title}` : ""}
                  </option>
                ))}
              </select>
              <input
                value={mentorNote}
                onChange={(e) => setMentorNote(e.target.value)}
                placeholder="Role / Note (e.g. Thesis Supervisor, Weekly Check-in)"
                className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="space-y-2 rounded-lg border border-zinc-200 bg-zinc-50 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <input
                  value={mentorStudentSearch}
                  onChange={(e) => setMentorStudentSearch(e.target.value)}
                  placeholder="Search registered student Gmail or name..."
                  className="w-full max-w-xs rounded border border-zinc-300 bg-white px-2.5 py-1.5 text-xs"
                />
                <span className="text-xs font-medium text-zinc-600">
                  Selected: {mentorStudentIds.size}
                </span>
              </div>
              <div className="max-h-48 divide-y divide-zinc-100 overflow-y-auto rounded border border-zinc-200 bg-white text-xs">
                {filteredMentorStudents.map((s) => (
                  <label
                    key={s.id}
                    className="flex cursor-pointer items-center justify-between gap-2 px-3 py-2 hover:bg-zinc-50"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={mentorStudentIds.has(s.id)}
                        onChange={() => toggleSet(setMentorStudentIds, s.id)}
                        className="h-4 w-4 rounded border-zinc-300 accent-zinc-900"
                      />
                      <span className="truncate font-medium text-zinc-900">{s.email}</span>
                      {s.full_name && (
                        <span className="truncate text-zinc-500">({s.full_name})</span>
                      )}
                    </span>
                  </label>
                ))}
                {filteredMentorStudents.length === 0 && (
                  <p className="p-3 text-center text-zinc-400">No matching accounts.</p>
                )}
              </div>
            </div>

            <button
              type="submit"
              disabled={busy || !selectedMentorId || mentorStudentIds.size === 0}
              className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-40"
            >
              Assign Mentor to Selected ({mentorStudentIds.size})
            </button>
          </form>

          {/* 3. Current Mentor Assignments */}
          <div className="rounded-xl border border-zinc-200 bg-white p-5">
            <h2 className="mb-3 text-base font-semibold text-zinc-900">
              Active Mentor Assignments ({assignments.length})
            </h2>
            <div className="divide-y divide-zinc-100 text-sm">
              {assignments.map((a) => (
                <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div>
                    <span className="font-medium text-zinc-900">
                      {a.profiles?.full_name || a.profiles?.email}
                    </span>{" "}
                    <span className="text-xs text-zinc-500">({a.profiles?.email})</span>
                    <span className="mx-2 text-zinc-400">→</span>
                    <span className="font-semibold text-emerald-700">{a.mentors?.name}</span>
                    {a.note && (
                      <span className="ml-2 rounded bg-zinc-100 px-2 py-0.5 text-xs text-zinc-600">
                        {a.note}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => removeAssignment(a.id)}
                    className="text-xs text-red-600 hover:underline"
                  >
                    Remove
                  </button>
                </div>
              ))}
              {assignments.length === 0 && (
                <p className="py-4 text-center text-xs text-zinc-500">No mentor assignments yet.</p>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* 1. Create & Assign Project */}
          <form
            onSubmit={createAndAssignProjects}
            className="space-y-4 rounded-xl border border-zinc-200 bg-white p-5"
          >
            <h2 className="text-base font-semibold text-zinc-900">Assign Research Project</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                required
                value={projTitle}
                onChange={(e) => setProjTitle(e.target.value)}
                placeholder="Project Title"
                className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
              />
              <select
                value={projMentorId}
                onChange={(e) => setProjMentorId(e.target.value)}
                className="rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">Optional supervising mentor...</option>
                {mentors.map((m) => (
                  <option key={m.id} value={String(m.id)}>
                    {m.name}
                  </option>
                ))}
              </select>
              <div>
                <label className="mb-1 block text-xs text-zinc-500">Due Date (optional)</label>
                <input
                  type="date"
                  value={projDueDate}
                  onChange={(e) => setProjDueDate(e.target.value)}
                  className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-zinc-500">Initial Status</label>
                <select
                  value={projStatus}
                  onChange={(e) => setProjStatus(e.target.value as StudentProjectRow["status"])}
                  className="w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="assigned">Assigned</option>
                  <option value="in_progress">In Progress</option>
                  <option value="under_review">Under Review</option>
                  <option value="completed">Completed</option>
                </select>
              </div>
            </div>

            <input
              value={projResourceUrl}
              onChange={(e) => setProjResourceUrl(e.target.value)}
              placeholder="Project Brief / Drive / GitHub URL (optional)"
              className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm"
            />
            <textarea
              rows={2}
              value={projDesc}
              onChange={(e) => setProjDesc(e.target.value)}
              placeholder="Project scope, deliverables, and instructions..."
              className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm"
            />

            <div className="space-y-2 rounded-lg border border-zinc-200 bg-zinc-50 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <input
                  value={projStudentSearch}
                  onChange={(e) => setProjStudentSearch(e.target.value)}
                  placeholder="Search registered student Gmail or name..."
                  className="w-full max-w-xs rounded border border-zinc-300 bg-white px-2.5 py-1.5 text-xs"
                />
                <span className="text-xs font-medium text-zinc-600">
                  Selected: {projStudentIds.size}
                </span>
              </div>
              <div className="max-h-48 divide-y divide-zinc-100 overflow-y-auto rounded border border-zinc-200 bg-white text-xs">
                {filteredProjStudents.map((s) => (
                  <label
                    key={s.id}
                    className="flex cursor-pointer items-center justify-between gap-2 px-3 py-2 hover:bg-zinc-50"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={projStudentIds.has(s.id)}
                        onChange={() => toggleSet(setProjStudentIds, s.id)}
                        className="h-4 w-4 rounded border-zinc-300 accent-zinc-900"
                      />
                      <span className="truncate font-medium text-zinc-900">{s.email}</span>
                      {s.full_name && (
                        <span className="truncate text-zinc-500">({s.full_name})</span>
                      )}
                    </span>
                  </label>
                ))}
                {filteredProjStudents.length === 0 && (
                  <p className="p-3 text-center text-zinc-400">No matching accounts.</p>
                )}
              </div>
            </div>

            <button
              type="submit"
              disabled={busy || !projTitle.trim() || projStudentIds.size === 0}
              className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-40"
            >
              Assign Project to Selected ({projStudentIds.size})
            </button>
          </form>

          {/* 2. Assigned Projects List */}
          <div className="rounded-xl border border-zinc-200 bg-white p-5">
            <h2 className="mb-3 text-base font-semibold text-zinc-900">
              Assigned Projects ({projects.length})
            </h2>
            <div className="divide-y divide-zinc-100 text-sm">
              {projects.map((p) => (
                <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-zinc-900">{p.title}</p>
                    <p className="text-xs text-zinc-500">
                      Student: {p.profiles?.full_name || p.profiles?.email} ({p.profiles?.email})
                      {p.mentors?.name ? ` · Mentor: ${p.mentors.name}` : ""}
                      {p.due_date ? ` · Due: ${p.due_date}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={p.status}
                      onChange={(e) =>
                        updateProjectStatus(p.id, e.target.value as StudentProjectRow["status"])
                      }
                      className="rounded border border-zinc-300 bg-white px-2.5 py-1 text-xs"
                    >
                      <option value="assigned">Assigned</option>
                      <option value="in_progress">In Progress</option>
                      <option value="under_review">Under Review</option>
                      <option value="completed">Completed</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => deleteProject(p.id)}
                      className="text-xs text-red-600 hover:underline"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
              {projects.length === 0 && (
                <p className="py-4 text-center text-xs text-zinc-500">No assigned projects yet.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
