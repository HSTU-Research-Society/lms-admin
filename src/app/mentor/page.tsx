"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";

interface MentorProfile {
  id: number;
  user_id: string | null;
  name: string;
  title: string;
  email: string;
  bio: string;
  contact_url: string;
  availability_note: string;
}

interface StudentProfile {
  id: string;
  email: string;
  full_name: string | null;
}

interface MenteeRow {
  id: number;
  student_id: string;
  mentor_id: number;
  note: string;
  profiles: { email: string; full_name: string | null } | null;
}

interface AppointmentRow {
  id: number;
  mentor_id: number;
  student_id: string;
  appointment_date: string;
  time_slot: string;
  topic: string;
  notes: string;
  status: "pending" | "confirmed" | "completed" | "cancelled";
  meeting_url: string;
  profiles: { email: string; full_name: string | null } | null;
  mentors: { name: string } | null;
}

interface TaskRow {
  id: number;
  mentor_id: number;
  student_id: string;
  title: string;
  description: string;
  due_date: string | null;
  status: "todo" | "in_progress" | "done";
  submission_url: string;
  profiles: { email: string; full_name: string | null } | null;
  mentors: { name: string } | null;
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

export default function MentorWorkspacePage() {
  const supabase = createClient();
  const [tab, setTab] = useState<"profile" | "appointments" | "tasks" | "projects">("appointments");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [role, setRole] = useState<"admin" | "mentor" | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string>("");
  const [mentors, setMentors] = useState<MentorProfile[]>([]);
  const [activeMentorId, setActiveMentorId] = useState<number>(0);
  const [students, setStudents] = useState<StudentProfile[]>([]);
  const [mentees, setMentees] = useState<MenteeRow[]>([]);
  const [appointments, setAppointments] = useState<AppointmentRow[]>([]);
  const [tasks, setTasks] = useState<TaskRow[]>([]);
  const [projects, setProjects] = useState<PublicProjectRow[]>([]);

  // Edit mentor profile fields
  const [mName, setMName] = useState("");
  const [mTitle, setMTitle] = useState("");
  const [mEmail, setMEmail] = useState("");
  const [mContact, setMContact] = useState("");
  const [mAvail, setMAvail] = useState("");
  const [mBio, setMBio] = useState("");
  const [profileSaved, setProfileSaved] = useState(false);

  // Appointment meeting URL drafts
  const [meetDrafts, setMeetDrafts] = useState<Record<number, string>>({});

  // Create Task state
  const [taskTitle, setTaskTitle] = useState("");
  const [taskDesc, setTaskDesc] = useState("");
  const [taskDue, setTaskDue] = useState("");
  const [taskSearch, setTaskSearch] = useState("");
  const [taskStudentIds, setTaskStudentIds] = useState<Set<string>>(new Set());

  // Create Public Project (Recruiting / Completed) state
  const [projTitle, setProjTitle] = useState("");
  const [projSummary, setProjSummary] = useState("");
  const [projCategory, setProjCategory] = useState("");
  const [projStatus, setProjStatus] = useState<PublicProjectRow["status"]>("recruiting");
  const [projLead, setProjLead] = useState("");
  const [projTeamSize, setProjTeamSize] = useState("");
  const [projApplyUrl, setProjApplyUrl] = useState("");
  const [projResourceUrl, setProjResourceUrl] = useState("");
  const [projStartDate, setProjStartDate] = useState("");
  const [projEndDate, setProjEndDate] = useState("");

  async function loadAll() {
    setLoading(true);
    const { data: authData } = await supabase.auth.getUser();
    const uid = authData.user?.id ?? "";
    setCurrentUserId(uid);

    const [
      { data: myProfile },
      { data: mentorRows },
      { data: profileRows },
      { data: menteeRows },
      { data: apptRows },
      { data: taskRows },
      { data: projRows }
    ] = await Promise.all([
      supabase.from("profiles").select("role").eq("id", uid).maybeSingle(),
      supabase.from("mentors").select("*").order("name", { ascending: true }),
      supabase.from("profiles").select("id, email, full_name").order("email", { ascending: true }),
      supabase
        .from("student_mentors")
        .select("id, student_id, mentor_id, note, profiles(email, full_name)")
        .order("assigned_at", { ascending: false }),
      supabase
        .from("mentor_appointments")
        .select("*, profiles(email, full_name), mentors(name)")
        .order("appointment_date", { ascending: true }),
      supabase
        .from("mentor_tasks")
        .select("*, profiles(email, full_name), mentors(name)")
        .order("created_at", { ascending: false }),
      supabase
        .from("projects")
        .select("*, mentors(name)")
        .order("created_at", { ascending: false })
    ]);

    const userRole = myProfile?.role === "admin" || myProfile?.role === "mentor" ? myProfile.role : null;
    setRole(userRole);

    const mentorList = (mentorRows as MentorProfile[]) ?? [];
    setMentors(mentorList);

    const ownMentor = mentorList.find((m) => m.user_id === uid);
    const chosenMentor = ownMentor ?? mentorList[0] ?? null;
    if (chosenMentor && activeMentorId === 0) {
      setActiveMentorId(chosenMentor.id);
      hydrateProfileForm(chosenMentor);
    } else if (activeMentorId > 0) {
      const match = mentorList.find((m) => m.id === activeMentorId);
      if (match) hydrateProfileForm(match);
    }

    setStudents((profileRows as StudentProfile[]) ?? []);
    setMentees((menteeRows as unknown as MenteeRow[]) ?? []);
    const appts = (apptRows as unknown as AppointmentRow[]) ?? [];
    setAppointments(appts);
    const drafts: Record<number, string> = {};
    appts.forEach((a) => {
      drafts[a.id] = a.meeting_url ?? "";
    });
    setMeetDrafts(drafts);

    setTasks((taskRows as unknown as TaskRow[]) ?? []);
    setProjects((projRows as unknown as PublicProjectRow[]) ?? []);
    setLoading(false);
  }

  function hydrateProfileForm(m: MentorProfile) {
    setMName(m.name ?? "");
    setMTitle(m.title ?? "");
    setMEmail(m.email ?? "");
    setMContact(m.contact_url ?? "");
    setMAvail(m.availability_note ?? "");
    setMBio(m.bio ?? "");
  }

  useEffect(() => {
    void loadAll();
  }, []);

  const activeMentor = useMemo(
    () => mentors.find((m) => m.id === activeMentorId) ?? null,
    [mentors, activeMentorId]
  );

  const visibleMentees = useMemo(() => {
    if (!activeMentorId) return mentees;
    return mentees.filter((m) => m.mentor_id === activeMentorId);
  }, [mentees, activeMentorId]);

  const filteredStudentsForTask = useMemo(() => {
    const q = taskSearch.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) => s.email.toLowerCase().includes(q) || (s.full_name ?? "").toLowerCase().includes(q)
    );
  }, [students, taskSearch]);

  async function saveMentorProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!activeMentor) return;
    setBusy(true);
    setProfileSaved(false);
    const { error } = await supabase
      .from("mentors")
      .update({
        name: mName.trim(),
        title: mTitle.trim(),
        email: mEmail.trim(),
        contact_url: mContact.trim(),
        availability_note: mAvail.trim(),
        bio: mBio.trim()
      })
      .eq("id", activeMentor.id);
    setBusy(false);
    if (error) {
      alert(error.message);
      return;
    }
    setProfileSaved(true);
    setTimeout(() => setProfileSaved(false), 2500);
    void loadAll();
  }

  async function updateAppointment(
    id: number,
    status: AppointmentRow["status"]
  ) {
    setBusy(true);
    const { error } = await supabase
      .from("mentor_appointments")
      .update({
        status,
        meeting_url: (meetDrafts[id] ?? "").trim()
      })
      .eq("id", id);
    setBusy(false);
    if (error) {
      alert(error.message);
      return;
    }
    void loadAll();
  }

  async function assignTask(e: React.FormEvent) {
    e.preventDefault();
    if (!activeMentor || !taskTitle.trim() || taskStudentIds.size === 0) return;
    setBusy(true);
    const rows = Array.from(taskStudentIds).map((sid) => ({
      mentor_id: activeMentor.id,
      student_id: sid,
      title: taskTitle.trim(),
      description: taskDesc.trim(),
      due_date: taskDue || null,
      status: "todo" as const
    }));
    const { error } = await supabase.from("mentor_tasks").insert(rows);
    setBusy(false);
    if (error) {
      alert(error.message);
      return;
    }
    setTaskTitle("");
    setTaskDesc("");
    setTaskDue("");
    setTaskStudentIds(new Set());
    void loadAll();
  }

  async function deleteTask(id: number) {
    setBusy(true);
    await supabase.from("mentor_tasks").delete().eq("id", id);
    setBusy(false);
    void loadAll();
  }

  async function createPublicProject(e: React.FormEvent) {
    e.preventDefault();
    if (!projTitle.trim()) return;
    setBusy(true);
    const { error } = await supabase.from("projects").insert({
      title: projTitle.trim(),
      summary: projSummary.trim(),
      category: projCategory.trim(),
      status: projStatus,
      mentor_id: activeMentor?.id ?? null,
      lead_name: projLead.trim() || activeMentor?.name || "",
      team_size: projTeamSize.trim(),
      apply_url: projApplyUrl.trim(),
      resource_url: projResourceUrl.trim(),
      start_date: projStartDate || null,
      end_date: projEndDate || null,
      created_by: currentUserId || null
    });
    setBusy(false);
    if (error) {
      alert(error.message);
      return;
    }
    setProjTitle("");
    setProjSummary("");
    setProjCategory("");
    setProjLead("");
    setProjTeamSize("");
    setProjApplyUrl("");
    setProjResourceUrl("");
    setProjStartDate("");
    setProjEndDate("");
    void loadAll();
  }

  async function updateProjectStatus(id: number, status: PublicProjectRow["status"]) {
    setBusy(true);
    await supabase.from("projects").update({ status }).eq("id", id);
    setBusy(false);
    void loadAll();
  }

  async function deletePublicProject(id: number) {
    if (!confirm("Delete this project from the public Projects directory?")) return;
    setBusy(true);
    await supabase.from("projects").delete().eq("id", id);
    setBusy(false);
    void loadAll();
  }

  function toggleTaskStudent(id: string) {
    setTaskStudentIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  if (loading) {
    return <p className="text-sm text-zinc-500">Loading mentor workspace...</p>;
  }

  if (!role) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">
        This workspace is available to Admins and Mentors.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-zinc-900">Mentor Workspace</h1>
          <p className="text-xs text-zinc-500">
            Manage appointments, assign mentee tasks, edit mentor contact info, and publish
            recruiting &amp; completed projects.
          </p>
        </div>

        {role === "admin" && mentors.length > 0 && (
          <select
            value={activeMentorId}
            onChange={(e) => {
              const id = Number(e.target.value);
              setActiveMentorId(id);
              const found = mentors.find((m) => m.id === id);
              if (found) hydrateProfileForm(found);
            }}
            className="rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800"
          >
            {mentors.map((m) => (
              <option key={m.id} value={m.id}>
                Viewing Mentor: {m.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-zinc-200 pb-3">
        {(
          [
            ["appointments", `Appointments (${appointments.length})`],
            ["tasks", `Mentee Tasks (${tasks.length})`],
            ["projects", `All Projects (${projects.length})`],
            ["profile", `Profile & Mentees (${visibleMentees.length})`]
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={
              tab === key
                ? "rounded-md bg-zinc-900 px-3.5 py-1.5 text-xs font-semibold text-white"
                : "rounded-md border border-zinc-300 bg-white px-3.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
            }
          >
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: APPOINTMENTS */}
      {tab === "appointments" && (
        <div className="space-y-3 rounded-xl border border-zinc-200 bg-white p-5">
          <h2 className="text-base font-semibold text-zinc-900">Student Appointment Requests</h2>
          {appointments.length === 0 ? (
            <p className="text-sm text-zinc-500">No appointments requested yet.</p>
          ) : (
            <div className="divide-y divide-zinc-100">
              {appointments.map((appt) => (
                <div key={appt.id} className="space-y-2.5 py-4 text-sm">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold text-zinc-900">
                        {appt.topic || "Mentorship Session"}{" "}
                        <span className="font-normal text-zinc-500">
                          · {appt.profiles?.full_name || appt.profiles?.email} ({appt.profiles?.email})
                        </span>
                      </p>
                      <p className="text-xs text-zinc-500">
                        {appt.appointment_date} at {appt.time_slot}
                        {appt.mentors?.name ? ` · Mentor: ${appt.mentors.name}` : ""}
                      </p>
                      {appt.notes && <p className="mt-1 text-xs text-zinc-600">{appt.notes}</p>}
                    </div>
                    <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-[11px] font-semibold uppercase text-zinc-700">
                      {appt.status}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      value={meetDrafts[appt.id] ?? ""}
                      onChange={(e) =>
                        setMeetDrafts((prev) => ({ ...prev, [appt.id]: e.target.value }))
                      }
                      placeholder="Google Meet / Zoom link..."
                      className="min-w-[220px] flex-1 rounded-md border border-zinc-300 px-3 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => updateAppointment(appt.id, "confirmed")}
                      className="rounded-md bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => updateAppointment(appt.id, "completed")}
                      className="rounded-md border border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                    >
                      Complete
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => updateAppointment(appt.id, "cancelled")}
                      className="rounded-md border border-red-200 px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: MENTEE TASKS */}
      {tab === "tasks" && (
        <div className="space-y-6">
          <form onSubmit={assignTask} className="space-y-3 rounded-xl border border-zinc-200 bg-white p-5">
            <h2 className="text-base font-semibold text-zinc-900">Assign Task to Student(s)</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                required
                value={taskTitle}
                onChange={(e) => setTaskTitle(e.target.value)}
                placeholder="Task title (e.g. Draft 5-paper literature matrix)"
                className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
              />
              <input
                type="date"
                value={taskDue}
                onChange={(e) => setTaskDue(e.target.value)}
                className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
              />
            </div>
            <textarea
              rows={2}
              value={taskDesc}
              onChange={(e) => setTaskDesc(e.target.value)}
              placeholder="Instructions or expected deliverables..."
              className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm"
            />
            <div className="space-y-2">
              <input
                value={taskSearch}
                onChange={(e) => setTaskSearch(e.target.value)}
                placeholder="Search students by Gmail or name..."
                className="w-full rounded-md border border-zinc-300 px-3 py-1.5 text-xs"
              />
              <div className="max-h-40 divide-y divide-zinc-100 overflow-y-auto rounded-md border border-zinc-200 text-xs">
                {filteredStudentsForTask.map((s) => (
                  <label key={s.id} className="flex cursor-pointer items-center gap-2.5 px-3 py-2 hover:bg-zinc-50">
                    <input
                      type="checkbox"
                      checked={taskStudentIds.has(s.id)}
                      onChange={() => toggleTaskStudent(s.id)}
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
              disabled={busy || !activeMentor || taskStudentIds.size === 0}
              className="rounded-md bg-zinc-900 px-4 py-2 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-40"
            >
              Assign Task ({taskStudentIds.size} selected)
            </button>
          </form>

          <div className="space-y-2 rounded-xl border border-zinc-200 bg-white p-5">
            <h2 className="text-base font-semibold text-zinc-900">Assigned Tasks ({tasks.length})</h2>
            <div className="divide-y divide-zinc-100 text-sm">
              {tasks.map((t) => (
                <div key={t.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <p className="font-semibold text-zinc-900">{t.title}</p>
                    <p className="text-xs text-zinc-500">
                      Student: {t.profiles?.email} {t.due_date ? `· Due ${t.due_date}` : ""} · Status:{" "}
                      <strong className="uppercase">{t.status.replace("_", " ")}</strong>
                    </p>
                    {t.submission_url && (
                      <a
                        href={t.submission_url}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-1 inline-block text-xs font-medium text-emerald-700 underline"
                      >
                        View Student Submission →
                      </a>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteTask(t.id)}
                    className="text-xs text-red-600 hover:underline"
                  >
                    Delete
                  </button>
                </div>
              ))}
              {tasks.length === 0 && <p className="py-4 text-xs text-zinc-500">No tasks assigned yet.</p>}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: PUBLIC PROJECTS (RECRUITING & COMPLETED) */}
      {tab === "projects" && (
        <div className="space-y-6">
          <form onSubmit={createPublicProject} className="space-y-3 rounded-xl border border-zinc-200 bg-white p-5">
            <h2 className="text-base font-semibold text-zinc-900">
              Publish Project to Directory (Recruiting / Completed)
            </h2>
            <div className="grid gap-3 sm:grid-cols-3">
              <input
                required
                value={projTitle}
                onChange={(e) => setProjTitle(e.target.value)}
                placeholder="Project title"
                className="rounded-md border border-zinc-300 px-3 py-2 text-sm sm:col-span-2"
              />
              <select
                value={projStatus}
                onChange={(e) => setProjStatus(e.target.value as PublicProjectRow["status"])}
                className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
              >
                <option value="recruiting">Recruiting</option>
                <option value="in_progress">In Progress</option>
                <option value="completed">Completed</option>
              </select>
              <input
                value={projCategory}
                onChange={(e) => setProjCategory(e.target.value)}
                placeholder="Category (e.g. AI / ML, AgriTech)"
                className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
              />
              <input
                value={projLead}
                onChange={(e) => setProjLead(e.target.value)}
                placeholder="Lead / Mentor name"
                className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
              />
              <input
                value={projTeamSize}
                onChange={(e) => setProjTeamSize(e.target.value)}
                placeholder="Team size (e.g. 4–6 researchers)"
                className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
              />
              <input
                value={projApplyUrl}
                onChange={(e) => setProjApplyUrl(e.target.value)}
                placeholder="Application Form URL (for Recruiting)"
                className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
              />
              <input
                value={projResourceUrl}
                onChange={(e) => setProjResourceUrl(e.target.value)}
                placeholder="Brief / Paper / GitHub URL"
                className="rounded-md border border-zinc-300 px-3 py-2 text-sm sm:col-span-2"
              />
              <input
                type="date"
                value={projStartDate}
                onChange={(e) => setProjStartDate(e.target.value)}
                className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
              />
              <input
                type="date"
                value={projEndDate}
                onChange={(e) => setProjEndDate(e.target.value)}
                className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
              />
            </div>
            <textarea
              rows={2}
              value={projSummary}
              onChange={(e) => setProjSummary(e.target.value)}
              placeholder="Project summary, goals, or outcomes..."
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

          <div className="space-y-2 rounded-xl border border-zinc-200 bg-white p-5">
            <h2 className="text-base font-semibold text-zinc-900">
              Published Projects ({projects.length})
            </h2>
            <div className="divide-y divide-zinc-100 text-sm">
              {projects.map((p) => (
                <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <p className="font-semibold text-zinc-900">{p.title}</p>
                    <p className="text-xs text-zinc-500">
                      {[p.category, p.lead_name || p.mentors?.name, p.team_size].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={p.status}
                      onChange={(e) =>
                        updateProjectStatus(p.id, e.target.value as PublicProjectRow["status"])
                      }
                      className="rounded border border-zinc-300 bg-white px-2 py-1 text-xs"
                    >
                      <option value="recruiting">Recruiting</option>
                      <option value="in_progress">In Progress</option>
                      <option value="completed">Completed</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => deletePublicProject(p.id)}
                      className="text-xs text-red-600 hover:underline"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
              {projects.length === 0 && (
                <p className="py-4 text-xs text-zinc-500">No projects published yet.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: PROFILE & MENTEES */}
      {tab === "profile" && (
        <div className="space-y-6">
          {activeMentor ? (
            <form onSubmit={saveMentorProfile} className="space-y-3 rounded-xl border border-zinc-200 bg-white p-5">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-zinc-900">Mentor Contact &amp; Info</h2>
                {profileSaved && <span className="text-xs font-medium text-emerald-700">Saved!</span>}
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  required
                  value={mName}
                  onChange={(e) => setMName(e.target.value)}
                  placeholder="Full name"
                  className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
                />
                <input
                  value={mTitle}
                  onChange={(e) => setMTitle(e.target.value)}
                  placeholder="Title / Affiliation"
                  className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
                />
                <input
                  value={mEmail}
                  onChange={(e) => setMEmail(e.target.value)}
                  placeholder="Contact email"
                  className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
                />
                <input
                  value={mContact}
                  onChange={(e) => setMContact(e.target.value)}
                  placeholder="LinkedIn / Scholar / Telegram URL"
                  className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
                />
              </div>
              <input
                value={mAvail}
                onChange={(e) => setMAvail(e.target.value)}
                placeholder="Office hours / availability note (e.g. Sun & Tue 4–6 PM BST)"
                className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm"
              />
              <textarea
                rows={3}
                value={mBio}
                onChange={(e) => setMBio(e.target.value)}
                placeholder="Short research bio..."
                className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                disabled={busy}
                className="rounded-md bg-zinc-900 px-4 py-2 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-50"
              >
                Save Mentor Info
              </button>
            </form>
          ) : (
            <p className="text-sm text-zinc-500">No mentor profile linked yet.</p>
          )}

          <div className="space-y-2 rounded-xl border border-zinc-200 bg-white p-5">
            <h2 className="text-base font-semibold text-zinc-900">
              Assigned Mentees ({visibleMentees.length})
            </h2>
            <div className="divide-y divide-zinc-100 text-sm">
              {visibleMentees.map((row) => (
                <div key={row.id} className="py-2.5">
                  <p className="font-medium text-zinc-900">
                    {row.profiles?.full_name || row.profiles?.email}{" "}
                    <span className="text-xs text-zinc-500">({row.profiles?.email})</span>
                  </p>
                  {row.note && <p className="text-xs text-zinc-600">{row.note}</p>}
                </div>
              ))}
              {visibleMentees.length === 0 && (
                <p className="py-3 text-xs text-zinc-500">No mentees assigned yet.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
