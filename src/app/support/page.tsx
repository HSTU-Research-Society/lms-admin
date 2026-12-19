"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { MarkdownKatexPreview } from "@/components/MarkdownKatexPreview";

interface SupportTopic {
  id: string;
  title: string;
  email: string;
  description: string;
}

const DEFAULT_TOPICS: SupportTopic[] = [
  {
    id: "enrollment",
    title: "Course Access & Enrollment",
    email: "hstu.rs@gmail.com",
    description: "Cohort invitations, missing courses, or Google Sign-In issues."
  },
  {
    id: "academic",
    title: "Lessons, Quizzes & Assignments",
    email: "hstu.rs@gmail.com",
    description: "Questions about readings, formulas, Google Forms scores, or Telegram submissions."
  },
  {
    id: "certificates",
    title: "Certificates & Verification",
    email: "hstu.rs@gmail.com",
    description: "Issues with downloading or verifying a completion certificate."
  }
];

export default function AdminSupportEditorPage() {
  const supabase = createClient();

  const [pageTitle, setPageTitle] = useState("Contact Support");
  const [responseTime, setResponseTime] = useState("We typically respond within 24 hours.");
  const [introMarkdown, setIntroMarkdown] = useState(
    "Need help with a course, quiz, assignment, or certificate? Choose a topic below and send us a message directly via Gmail. You can also format equations using LaTeX (e.g. $E = mc^2$)."
  );
  const [topics, setTopics] = useState<SupportTopic[]>(DEFAULT_TOPICS);
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      const {
        data: { user }
      } = await supabase.auth.getUser();
      if (user) {
        const { data: profile } = await supabase
          .from("profiles")
          .select("role")
          .eq("id", user.id)
          .maybeSingle();
        if (profile?.role !== "admin") {
          setIsAdmin(false);
          setLoading(false);
          return;
        }
        setIsAdmin(true);
      }

      const { data } = await supabase
        .from("support_settings")
        .select("*")
        .eq("id", 1)
        .maybeSingle();

      if (data) {
        if (data.page_title) setPageTitle(data.page_title);
        if (data.response_time) setResponseTime(data.response_time);
        if (data.intro_markdown) setIntroMarkdown(data.intro_markdown);
        if (Array.isArray(data.topics) && data.topics.length > 0) {
          setTopics(data.topics as SupportTopic[]);
        }
      }
      setLoading(false);
    }
    void load();
  }, []);

  function updateTopic(idx: number, field: keyof SupportTopic, value: string) {
    setTopics((prev) => prev.map((t, i) => (i === idx ? { ...t, [field]: value } : t)));
  }

  function addTopic() {
    setTopics((prev) => [
      ...prev,
      {
        id: `topic-${Date.now()}`,
        title: "",
        email: "hstu.rs@gmail.com",
        description: ""
      }
    ]);
  }

  function removeTopic(idx: number) {
    if (topics.length <= 1) {
      alert("Keep at least one subject header topic.");
      return;
    }
    setTopics((prev) => prev.filter((_, i) => i !== idx));
  }

  function moveTopic(idx: number, dir: -1 | 1) {
    const target = idx + dir;
    if (target < 0 || target >= topics.length) return;
    setTopics((prev) => {
      const copy = prev.slice();
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  }

  async function saveAll(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);

    const cleanTopics = topics
      .map((t, idx) => ({
        id: t.id || `topic-${idx + 1}`,
        title: t.title.trim(),
        email: t.email.trim(),
        description: t.description.trim()
      }))
      .filter((t) => t.title && t.email);

    const { error } = await supabase.from("support_settings").upsert(
      {
        id: 1,
        page_title: pageTitle.trim() || "Contact Support",
        response_time: responseTime.trim(),
        intro_markdown: introMarkdown,
        topics: cleanTopics,
        updated_at: new Date().toISOString()
      },
      { onConflict: "id" }
    );

    setSaving(false);
    if (error) {
      alert(error.message);
    } else {
      setSavedMsg("Support page updated!");
      setTimeout(() => setSavedMsg(null), 3000);
    }
  }

  if (loading) {
    return <p className="py-12 text-center text-sm text-zinc-500">Loading support settings...</p>;
  }

  if (!isAdmin) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">
        Only global admins can edit the Contact Support page.
      </div>
    );
  }

  return (
    <form onSubmit={saveAll} className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200 pb-5">
        <div>
          <h1 className="text-2xl font-semibold text-zinc-900">Contact Support Page Editor</h1>
          <p className="mt-1 text-xs text-zinc-500">
            Edit the public /support page title, KaTeX intro text, response time, and all subject
            headers &amp; recipient emails.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {savedMsg && <span className="text-xs font-semibold text-emerald-700">{savedMsg}</span>}
          <button
            type="submit"
            disabled={saving}
            className="rounded-md bg-zinc-900 px-5 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save Support Page"}
          </button>
        </div>
      </div>

      {/* General Fields */}
      <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-6">
        <h2 className="text-base font-semibold text-zinc-900">Header &amp; Intro (KaTeX Supported)</h2>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-600">Page Title</label>
            <input
              required
              value={pageTitle}
              onChange={(e) => setPageTitle(e.target.value)}
              className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-600">
              Response Time Notice
            </label>
            <input
              value={responseTime}
              onChange={(e) => setResponseTime(e.target.value)}
              placeholder="e.g. We typically respond within 24 hours."
              className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-zinc-600">
            Intro Text (Markdown + LaTeX / KaTeX)
          </label>
          <div className="grid gap-3 md:grid-cols-2">
            <textarea
              rows={6}
              value={introMarkdown}
              onChange={(e) => setIntroMarkdown(e.target.value)}
              placeholder="Write support instructions with optional KaTeX (e.g. $E = mc^2$)..."
              className="rounded-md border border-zinc-300 p-3 font-mono text-xs"
            />
            <MarkdownKatexPreview content={introMarkdown} />
          </div>
        </div>
      </div>

      {/* Subject Headers & Recipient Emails */}
      <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-zinc-900">
              Subject Headers &amp; Recipient Emails ({topics.length})
            </h2>
            <p className="text-xs text-zinc-500">
              Students pick one of these cards on /support; clicking Send opens Gmail pre-addressed
              to that topic&apos;s email.
            </p>
          </div>
          <button
            type="button"
            onClick={addTopic}
            className="rounded-md border border-zinc-300 px-3.5 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-50"
          >
            + Add Subject Header
          </button>
        </div>

        <div className="space-y-3">
          {topics.map((topic, idx) => (
            <div
              key={topic.id}
              className="space-y-3 rounded-lg border border-zinc-200 bg-zinc-50/70 p-4"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-semibold text-zinc-500">
                  TOPIC #{idx + 1}
                </span>
                <div className="flex items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => moveTopic(idx, -1)}
                    disabled={idx === 0}
                    className="rounded border border-zinc-200 bg-white px-2 py-0.5 text-zinc-600 disabled:opacity-30"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    onClick={() => moveTopic(idx, 1)}
                    disabled={idx === topics.length - 1}
                    className="rounded border border-zinc-200 bg-white px-2 py-0.5 text-zinc-600 disabled:opacity-30"
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    onClick={() => removeTopic(idx)}
                    className="text-red-600 hover:underline"
                  >
                    Remove
                  </button>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-zinc-600">
                    Subject Header Title
                  </label>
                  <input
                    required
                    value={topic.title}
                    onChange={(e) => updateTopic(idx, "title", e.target.value)}
                    placeholder="e.g. Course Access & Enrollment"
                    className="w-full rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-zinc-600">
                    Recipient Email
                  </label>
                  <input
                    required
                    type="email"
                    value={topic.email}
                    onChange={(e) => updateTopic(idx, "email", e.target.value)}
                    placeholder="e.g. support@hsturs.me"
                    className="w-full rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-zinc-600">
                  Short Description
                </label>
                <input
                  value={topic.description}
                  onChange={(e) => updateTopic(idx, "description", e.target.value)}
                  placeholder="Briefly explain when students should pick this subject..."
                  className="w-full rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm"
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </form>
  );
}
