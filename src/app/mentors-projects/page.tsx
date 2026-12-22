"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

interface StudentProfile {
  id: string;
  email: string;
  full_name: string | null;
  role: string;
}

interface Mentor {
  id: number;
  user_id: string | null;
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

export default function MentorsAdminPage() {
  const supabase = createClient();
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [students, setStudents] = useState<StudentProfile[]>([]);
  const [mentors, setMentors] = useState<Mentor[]>([]);
  const [assignments, setAssignments] = useState<StudentMentorRow[]>([]);

  // Promote Registered Gmail Accounts to Mentor Role
  const [promoteEmail, setPromoteEmail] = useState("");
  const [regMentorSearch, setRegMentorSearch] = useState("");
  const [selectedPromoteIds, setSelectedPromoteIds] = useState<Set<string>>(new Set());
  const [promoteBusy, setPromoteBusy] = useState(false);

  // Create External Mentor Profile state
  const [mentorName, setMentorName] = useState("");
  const [mentorTitle, setMentorTitle] = useState("");
  const [mentorEmail, setMentorEmail] = useState("");
  const [mentorContact, setMentorContact] = useState("");
  const [mentorBio, setMentorBio] = useState("");

  // Assign Mentor to Student(s) state
  const [selectedMentorId, setSelectedMentorId] = useState("");
  const [mentorNote, setMentorNote] = useState("");
  const [mentorStudentSearch, setMentorStudentSearch] = useState("");
  const [mentorStudentIds, setMentorStudentIds] = useState<Set<string>>(new Set());

  async function loadAll() {
    setLoading(true);
    const [{ data: profileRows }, { data: mentorRows }, { data: assignRows }] = await Promise.all([
      supabase.from("profiles").select("id, email, full_name, role").order("email"),
      supabase.from("mentors").select("*").order("created_at", { ascending: false }),
      supabase
        .from("student_mentors")
        .select("*, profiles(email, full_name), mentors(name, title, email)")
        .order("assigned_at", { ascending: false })
    ]);

    setStudents(((profileRows as StudentProfile[]) ?? []).filter((p) => Boolean(p.email)));
    setMentors((mentorRows as Mentor[]) ?? []);
    setAssignments((assignRows as unknown as StudentMentorRow[]) ?? []);
    setLoading(false);
  }

  useEffect(() => {
    void loadAll();
  }, []);

  const mentorRoleAccounts = useMemo(
    () => students.filter((s) => s.role === "mentor"),
    [students]
  );

  const filteredRegisteredForMentor = useMemo(() => {
    const q = regMentorSearch.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) => s.email.toLowerCase().includes(q) || (s.full_name ?? "").toLowerCase().includes(q)
    );
  }, [students, regMentorSearch]);

  const filteredMentorStudents = useMemo(() => {
    const q = mentorStudentSearch.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) => s.email.toLowerCase().includes(q) || (s.full_name ?? "").toLowerCase().includes(q)
    );
  }, [students, mentorStudentSearch]);

  async function promoteMentorByEmailInput(e: React.FormEvent) {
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

  async function promoteSelectedAccountsToMentor() {
    const targets = students.filter(
      (s) => selectedPromoteIds.has(s.id) && s.role !== "mentor"
    );
    if (targets.length === 0) return;

    setPromoteBusy(true);
    for (const acc of targets) {
      const { error } = await supabase.rpc("promote_mentor_by_email", {
        target_email: acc.email.toLowerCase()
      });
      if (error) {
        alert(`Failed for ${acc.email}: ${error.message}`);
        break;
      }
    }
    setPromoteBusy(false);
    setSelectedPromoteIds(new Set());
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
    setMentorNote("");
    setMentorStudentIds(new Set());
    void loadAll();
  }

  async function removeAssignment(id: number) {
    setBusy(true);
    await supabase.from("student_mentors").delete().eq("id", id);
    setBusy(false);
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
          <h1 className="text-2xl font-bold text-zinc-900">Mentors</h1>
          <p className="text-sm text-zinc-500">
            Promote registered Gmail accounts to the Mentor role, manage mentor profiles, and assign
            mentors to students.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/mentor"
            className="rounded-md border border-zinc-300 bg-white px-3.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
          >
            Appointments &amp; Tasks →
          </Link>
          <Link
            href="/projects"
            className="rounded-md bg-zinc-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-zinc-800"
          >
            Manage Projects →
          </Link>
        </div>
      </div>

      {loading ? (
        <div className="rounded-xl border border-zinc-200 bg-white p-8 text-center text-sm text-zinc-500">
          Loading mentors...
        </div>
      ) : (
        <div className="space-y-6">
          {/* 1. REGISTERED GMAIL ACCOUNTS -> PROMOTE TO MENTOR ROLE */}
          <div className="space-y-4 rounded-xl border border-emerald-200 bg-emerald-50/40 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-zinc-900">
                  Add / Promote Registered LMS Accounts as Mentors ({mentorRoleAccounts.length} active)
                </h2>
                <p className="text-xs text-zinc-600">
                  Select any registered Gmail account below to promote them to the{" "}
                  <strong>Mentor</strong> role and automatically create their mentor profile, or
                  enter an email manually.
                </p>
              </div>
              <button
                type="button"
                onClick={promoteSelectedAccountsToMentor}
                disabled={selectedPromoteIds.size === 0 || promoteBusy}
                className="rounded-md bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-40"
              >
                {promoteBusy
                  ? "Promoting..."
                  : `+ Promote Selected to Mentor (${selectedPromoteIds.size})`}
              </button>
            </div>

            {/* Manual email promotion bar */}
            <form onSubmit={promoteMentorByEmailInput} className="flex flex-col gap-2 sm:flex-row">
              <input
                required
                type="email"
                value={promoteEmail}
                onChange={(e) => setPromoteEmail(e.target.value)}
                placeholder="Or enter a registered Gmail address manually..."
                className="flex-1 rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm"
              />
              <button
                type="submit"
                disabled={promoteBusy}
                className="rounded-md bg-zinc-900 px-4 py-2 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-50"
              >
                + Assign Mentor Role
              </button>
            </form>

            {/* Searchable Registered Gmail Picker */}
            <div className="space-y-2">
              <input
                value={regMentorSearch}
                onChange={(e) => setRegMentorSearch(e.target.value)}
                placeholder="Search all registered Gmail accounts or names..."
                className="w-full rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-xs"
              />
              <div className="max-h-60 divide-y divide-zinc-100 overflow-y-auto rounded-md border border-zinc-200 bg-white text-xs">
                {filteredRegisteredForMentor.map((acc) => {
                  const isMentor = acc.role === "mentor";
                  const checked = isMentor || selectedPromoteIds.has(acc.id);
                  return (
                    <div
                      key={acc.id}
                      className={`flex items-center justify-between gap-3 px-3 py-2 ${
                        isMentor ? "bg-emerald-50/40" : "hover:bg-zinc-50"
                      }`}
                    >
                      <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={isMentor}
                          onChange={() => toggleSet(setSelectedPromoteIds, acc.id)}
                          className="h-4 w-4 shrink-0 rounded border-zinc-300 accent-emerald-700"
                        />
                        <div className="min-w-0">
                          <p className="truncate font-medium text-zinc-900">{acc.email}</p>
                          {acc.full_name && (
                            <p className="truncate text-[11px] text-zinc-500">{acc.full_name}</p>
                          )}
                        </div>
                      </label>
                      <div className="flex shrink-0 items-center gap-2">
                        {isMentor ? (
                          <>
                            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-emerald-800">
                              Mentor
                            </span>
                            <button
                              type="button"
                              disabled={promoteBusy}
                              onClick={() => demoteMentorAccount(acc)}
                              className="text-red-600 hover:underline"
                            >
                              Revoke
                            </button>
                          </>
                        ) : (
                          <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] uppercase text-zinc-600">
                            {acc.role || "student"}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
                {filteredRegisteredForMentor.length === 0 && (
                  <p className="px-4 py-4 text-center text-zinc-500">
                    No registered accounts match your search.
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* 2. ASSIGN MENTOR TO STUDENT(S) */}
          <form
            onSubmit={assignMentorToStudents}
            className="space-y-3 rounded-xl border border-zinc-200 bg-white p-5"
          >
            <h2 className="text-base font-semibold text-zinc-900">Assign Mentor to Student(s)</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <select
                required
                value={selectedMentorId}
                onChange={(e) => setSelectedMentorId(e.target.value)}
                className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
              >
                <option value="">Select a mentor...</option>
                {mentors.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} {m.email ? `(${m.email})` : ""}
                  </option>
                ))}
              </select>
              <input
                value={mentorNote}
                onChange={(e) => setMentorNote(e.target.value)}
                placeholder="Optional note (e.g. Thesis guidance, Weekly check-in)"
                className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="space-y-2">
              <input
                value={mentorStudentSearch}
                onChange={(e) => setMentorStudentSearch(e.target.value)}
                placeholder="Search registered students by Gmail or name..."
                className="w-full rounded-md border border-zinc-300 px-3 py-1.5 text-xs"
              />
              <div className="max-h-48 divide-y divide-zinc-100 overflow-y-auto rounded-md border border-zinc-200 text-xs">
                {filteredMentorStudents.map((s) => (
                  <label
                    key={s.id}
                    className="flex cursor-pointer items-center gap-2.5 px-3 py-2 hover:bg-zinc-50"
                  >
                    <input
                      type="checkbox"
                      checked={mentorStudentIds.has(s.id)}
                      onChange={() => toggleSet(setMentorStudentIds, s.id)}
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
              disabled={busy || !selectedMentorId || mentorStudentIds.size === 0}
              className="rounded-md bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-40"
            >
              Assign Mentor ({mentorStudentIds.size} selected)
            </button>
          </form>

          {/* 3. CURRENT MENTOR <-> STUDENT ASSIGNMENTS */}
          <div className="space-y-2 rounded-xl border border-zinc-200 bg-white p-5">
            <h2 className="text-base font-semibold text-zinc-900">
              Current Mentor Assignments ({assignments.length})
            </h2>
            <div className="divide-y divide-zinc-100 text-sm">
              {assignments.map((a) => (
                <div key={a.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                  <div>
                    <p className="font-medium text-zinc-900">
                      {a.profiles?.email}{" "}
                      <span className="text-zinc-400">→</span>{" "}
                      <span className="text-emerald-800">{a.mentors?.name}</span>
                    </p>
                    {a.note && <p className="text-xs text-zinc-500">{a.note}</p>}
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
                <p className="py-4 text-xs text-zinc-500">No mentor assignments yet.</p>
              )}
            </div>
          </div>

          {/* 4. ADD EXTERNAL / MANUAL MENTOR PROFILE */}
          <form onSubmit={createMentor} className="space-y-3 rounded-xl border border-zinc-200 bg-white p-5">
            <h2 className="text-base font-semibold text-zinc-900">Add External Mentor Profile</h2>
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
                placeholder="Contact Email"
                className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
              />
              <input
                value={mentorContact}
                onChange={(e) => setMentorContact(e.target.value)}
                placeholder="Contact / LinkedIn / Scholar URL"
                className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
              />
            </div>
            <textarea
              rows={2}
              value={mentorBio}
              onChange={(e) => setMentorBio(e.target.value)}
              placeholder="Short bio & research interests..."
              className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={busy}
              className="rounded-md bg-zinc-900 px-4 py-2 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-50"
            >
              + Add Mentor Profile
            </button>

            {mentors.length > 0 && (
              <div className="divide-y divide-zinc-100 border-t border-zinc-100 pt-3 text-xs">
                {mentors.map((m) => (
                  <div key={m.id} className="flex items-center justify-between py-2">
                    <div>
                      <span className="font-semibold text-zinc-900">{m.name}</span>
                      {m.title && <span className="ml-2 text-zinc-500">· {m.title}</span>}
                      {m.email && <span className="ml-2 text-zinc-400">({m.email})</span>}
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteMentor(m)}
                      className="text-red-600 hover:underline"
                    >
                      Delete
                    </button>
                  </div>
                ))}
              </div>
            )}
          </form>
        </div>
      )}
    </div>
  );
}
