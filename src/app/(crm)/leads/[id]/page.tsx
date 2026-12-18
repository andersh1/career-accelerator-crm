"use client";

import React, { useEffect, useState, useCallback } from "react";
import EndReasonModal from "@/components/crm/EndReasonModal";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft, Mail, Phone, Building2, Briefcase, Linkedin, Tag,
  Loader2, CheckCircle2, Trash2, Edit2, MessageSquare, Send,
  ChevronDown, UserCheck, Sparkles, FileText, PenLine, ExternalLink, X, Plus,
} from "lucide-react";
import { STAGES, ACTIVITY_TYPES, ACTIVITY_META, LEAD_TYPES, NEXTGEN_SUB_SOURCES, stageInfo, sourceLabel, nextgenSubSourceLabel, leadTypeInfo, END_STAGES } from "@/components/crm/constants";
import LeadForm from "@/components/crm/LeadForm";
import StudentProgressPanel from "@/components/crm/StudentProgressPanel";
import TaskPanel from "@/components/crm/TaskPanel";
import OutcomePanel from "@/components/crm/OutcomePanel";
import EmailTemplateMenu from "@/components/crm/EmailTemplates";
import SequenceEnrollPanel from "@/components/crm/SequenceEnrollPanel";
import EmailComposer from "@/components/crm/EmailComposer";
import PaymentPanel from "@/components/crm/PaymentPanel";
import TranscriptParser from "@/components/crm/TranscriptParser";
import NoteContent from "@/components/crm/NoteContent";
import { useToast } from "@/lib/toast";

interface Activity {
  id: string; type: string; content: string | null;
  metadata: string | null; createdBy: string | null; createdAt: string;
  subject?: string | null; emailTo?: string | null; source?: string | null;
  openedAt?: string | null;
  /** Set for anything that happened inside a module — lets the record be read a module at a time. */
  moduleNumber?: number | null;
  /** PRIVATE = coach-only. On the record, but never said back to the participant. */
  visibility?: string | null;
}

interface Lead {
  id: string; firstName: string; lastName: string; email: string;
  phone: string | null; company: string | null; jobTitle: string | null;
  linkedinUrl: string | null; stage: string; source: string | null; subSource: string | null; leadType: string | null;
  priority: string; paymentStatus: string | null; dealValue: number | null; assignedTo: string | null; tags: string[]; notes: string | null; lostReason: string | null;
  utmSource: string | null; utmMedium: string | null; utmCampaign: string | null; utmContent: string | null; utmTerm: string | null;
  landingPage: string | null;
  academicYear: string | null;
  school: string | null;
  promoCode: string | null;
  referralCode: string | null;
  personaRole: string | null;
  zip: string | null; city: string | null; state: string | null;
  studentFirstName: string | null; studentLastName: string | null;
  studentEmail: string | null; studentPhone: string | null;
  outcomeStatus: string | null; outcomeCompany: string | null; outcomeRole: string | null; outcomeSalary: number | null;
  outcomeStartDate: string | null; outcomeNotes: string | null; outcomeUpdatedAt: string | null;
  enrolledUserId: string | null;
  enrolledUser: { id: string; name: string; email: string; cohort: string | null } | null;
  activities: Activity[];
  createdAt: string; updatedAt: string;
}

interface Cohort { id: string; name: string; isActive: boolean; capacity: number | null; enrolled: number; spotsLeft: number | null; }

export default function LeadDetailPage() {
  const { id }   = useParams<{ id: string }>();
  const router   = useRouter();
  const { success, error: toastError } = useToast();

  const [lead,          setLead]          = useState<Lead | null>(null);
  const [loading,       setLoading]       = useState(true);
  const [showEdit,      setShowEdit]      = useState(false);
  const [showConvert,   setShowConvert]   = useState(false);
  const [cohorts,       setCohorts]       = useState<Cohort[]>([]);
  const [actType,       setActType]       = useState("NOTE");
  const [actContent,    setActContent]    = useState("");
  const [addingAct,     setAddingAct]     = useState(false);
  const [showStageMenu, setShowStageMenu] = useState(false);
  const [movingStage,   setMovingStage]   = useState(false);
  const [lostReasonPrompt, setLostReasonPrompt] = useState<string | null>(null);
  const [crmUsers, setCrmUsers] = useState<{ id: string; name: string | null; email: string }[]>([]);
  const [showFollowUpNudge, setShowFollowUpNudge] = useState(false);
  const [draftingFollowUp,  setDraftingFollowUp]  = useState(false);
  const [draft, setDraft] = useState<{ subject: string; body: string } | null>(null);
  useEffect(() => {
    fetch("/api/crm/users").then(r => r.json()).then(d => { if (Array.isArray(d)) setCrmUsers(d); }).catch(() => {});
  }, []);
  const [lostReasonInput,  setLostReasonInput]  = useState("");
  const [convertCohortId, setConvertCohortId] = useState("");
  const [sendInvite,    setSendInvite]    = useState(true);
  const [converting,    setConverting]    = useState(false);
  const [deleting,      setDeleting]      = useState(false);
  const [enriching,     setEnriching]     = useState(false);
  const [showComposer,  setShowComposer]  = useState(false);
  const [showTranscript, setShowTranscript] = useState(false);
  const [showAllActs, setShowAllActs] = useState(false);
  const [actFilter,   setActFilter]   = useState<"ALL" | "EMAIL" | "NOTE" | "CALL">("ALL");
  // null = the whole record; a number = just that module, the way you would read
  // a participant before a 1-on-1.
  const [actModule,   setActModule]   = useState<number | null>(null);
  const [tagInput,    setTagInput]    = useState("");
  const [savingTag,   setSavingTag]   = useState(false);

  const load = useCallback(async () => {
    const res = await fetch(`/api/crm/leads/${id}`);
    if (!res.ok) { router.push("/pipeline"); return; }
    setLead(await res.json());
    setLoading(false);
  }, [id, router]);

  useEffect(() => { load(); }, [load]);

  // Background refresh every 30s, paused when tab is hidden
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | null = null;
    function start() { if (!timer) timer = setInterval(load, 30_000); }
    function stop()  { if (timer) { clearInterval(timer); timer = null; } }
    function onVisibility() { document.hidden ? stop() : start(); }
    start();
    document.addEventListener("visibilitychange", onVisibility);
    return () => { stop(); document.removeEventListener("visibilitychange", onVisibility); };
  }, [load]);
  useEffect(() => {
    fetch("/api/cohorts").then(r => r.json()).then((data: Cohort[]) => {
      if (Array.isArray(data)) setCohorts(data);
    });
  }, []);

  async function moveStage(newStage: string, ended?: { category: string; note: string }) {
    if (!lead) return;
    // Both terminal stages ask why. Denied used to slip through unrecorded,
    // which made "why we lose" a chart about half the endings.
    if (END_STAGES.includes(newStage) && !ended) {
      setShowStageMenu(false);
      setLostReasonPrompt(newStage);
      return;
    }
    setMovingStage(true);
    setShowStageMenu(false);
    const res = await fetch(`/api/crm/leads/${id}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        stage: newStage,
        ...(ended ? { lostCategory: ended.category, lostReason: ended.note || ended.category } : {}),
      }),
    });
    if (res.ok) {
      await load();
      success(`Moved to ${stageInfo(newStage).label}`);
    }
    setMovingStage(false);
    setLostReasonPrompt(null);
    setLostReasonInput("");
  }

  async function addActivity() {
    if (!actContent.trim()) return;
    setAddingAct(true);
    const res = await fetch(`/api/crm/leads/${id}/activity`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: actType, content: actContent }),
    });
    if (res.ok) {
      setActContent("");
      await load();
      success("Activity logged.");
      if (actType === "CALL" || actType === "MEETING") setShowFollowUpNudge(true);
    } else {
      toastError("Failed to log activity");
    }
    setAddingAct(false);
  }

  async function draftFollowUp() {
    setDraftingFollowUp(true);
    try {
      const res = await fetch(`/api/crm/leads/${id}/draft-followup`, { method: "POST" });
      const d = await res.json().catch(() => ({}));
      if (res.ok && d.subject) {
        setDraft({ subject: d.subject, body: d.body });
        setShowFollowUpNudge(false);
        setShowComposer(true);
      } else {
        toastError(d.error === "notConfigured" ? "AI drafting isn't configured." : "Couldn't draft the email — try again.");
      }
    } finally {
      setDraftingFollowUp(false);
    }
  }

  async function convertLead() {
    setConverting(true);
    const res = await fetch(`/api/crm/leads/${id}/convert`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cohortId: convertCohortId || null, sendInvite }),
    });
    const data = await res.json();
    if (res.ok) {
      success(data.alreadyExisted ? "Linked to existing student account." : "Student account created! Invite email sent.");
      setShowConvert(false);
      await load();
    } else {
      toastError(data.error ?? "Conversion failed");
    }
    setConverting(false);
  }

  async function removeTag(tag: string) {
    if (!lead) return;
    const newTags = lead.tags.filter(t => t !== tag);
    const res = await fetch(`/api/crm/leads/${id}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tags: newTags }),
    });
    if (res.ok) setLead(l => l ? { ...l, tags: newTags } : l);
  }

  async function addTag() {
    const tag = tagInput.trim().toLowerCase().replace(/\s+/g, "-");
    if (!tag || !lead || lead.tags.includes(tag)) { setTagInput(""); return; }
    setSavingTag(true);
    const newTags = [...lead.tags, tag];
    const res = await fetch(`/api/crm/leads/${id}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tags: newTags }),
    });
    if (res.ok) { setLead(l => l ? { ...l, tags: newTags } : l); setTagInput(""); }
    setSavingTag(false);
  }

  async function deleteLead() {
    if (!confirm("Delete this lead? This cannot be undone.")) return;
    setDeleting(true);
    const res = await fetch(`/api/crm/leads/${id}`, { method: "DELETE" });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      toastError(data.error ?? "Failed to delete lead. Please try again.");
      setDeleting(false);
      return;
    }
    success("Lead deleted.");
    router.push("/pipeline");
  }

  if (loading) return (
    <div className="flex items-center justify-center h-64">
      <Loader2 size={24} className="animate-spin" style={{ color: "#c9c4b8" }} />
    </div>
  );

  if (!lead) return null;

  const stage = stageInfo(lead.stage);

  /**
   * Whether an LMS account actually exists for this lead.
   *
   * This used to be `lead.stage === "ENROLLED" || !!lead.enrolledUserId`, which
   * let the pipeline stage decide whether provisioning had happened. Moving a
   * lead to Enrolled by hand — the obvious thing to do once payment lands — then
   * hid the Convert button, which is the only way to create the account. The
   * record claimed the student was enrolled while nothing had been created: no
   * account, no cohort, no invite. Two leads reached that state before anyone
   * noticed, and from the lead page there was no way out of it.
   *
   * The stage is what somebody asserts. `enrolledUserId` is what actually
   * happened. Gate on the second. Converting sets the stage to ENROLLED itself,
   * so nothing is lost by letting the button show on a lead already marked so,
   * and /api/crm/leads/[id]/convert refuses a lead that already has an account
   * and links rather than duplicates when one exists under the same email.
   */
  const hasStudentAccount = !!lead.enrolledUserId;

  return (
    <div className="max-w-6xl mx-auto p-6 space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <Link href="/pipeline" className="flex items-center gap-1.5 text-sm transition hover:opacity-70" style={{ color: "#949598" }}>
          <ArrowLeft size={15} /> Back to Pipeline
        </Link>
        <div className="flex items-center gap-2 flex-wrap">
          <button onClick={async () => {
              if (!lead) return;
              setEnriching(true);
              const res  = await fetch("/api/crm/leads/enrich", {
                method: "POST", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ leadId: lead.id }),
              });
              const data = await res.json() as { enriched: boolean; message?: string; updated?: Record<string, string> };
              if (data.enriched && Object.keys(data.updated ?? {}).length > 0) {
                success("Lead enriched ✓"); load();
              } else { success(data.message ?? "Already up to date"); }
              setEnriching(false);
            }}
            disabled={enriching}
            className="flex items-center gap-1.5 text-sm font-medium text-violet-600 hover:text-violet-800 px-3 py-1.5 rounded-lg hover:bg-violet-50 border border-violet-200 transition disabled:opacity-50">
            {enriching ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
            Enrich
          </button>
          <button onClick={() => setShowComposer(v => !v)}
            className={`flex items-center gap-1.5 text-sm font-medium px-3 py-1.5 rounded-lg border transition ${
              showComposer
                ? "text-white border-[#086c64]"
                : "hover:bg-[#edf5f4] border-[#086c64]"
            }`}
            style={showComposer
              ? { background: "#086c64", color: "#ffffff" }
              : { color: "#086c64" }}>
            <PenLine size={13} /> Compose Email
          </button>
          <button onClick={() => setShowTranscript(true)}
            className="flex items-center gap-1.5 text-sm font-medium text-violet-600 hover:text-violet-800 px-3 py-1.5 rounded-lg hover:bg-violet-50 border border-violet-200 transition">
            <FileText size={13} /> Parse Transcript
          </button>
          <Link href={`/leads/${id}/proposal`}
            className="flex items-center gap-1.5 text-sm font-medium px-3 py-1.5 rounded-lg hover:bg-emerald-50 border border-emerald-200 transition text-emerald-600 hover:text-emerald-800">
            <FileText size={13} /> Proposal
          </Link>
          <button onClick={() => setShowEdit(true)}
            className="flex items-center gap-1.5 text-sm font-medium px-3 py-1.5 rounded-lg border transition hover:bg-[#f8f6f1] border-[#e4e0d6]"
            style={{ color: "#5a6663" }}>
            <Edit2 size={13} /> Edit
          </button>
          <button onClick={deleteLead} disabled={deleting}
            className="flex items-center gap-1.5 text-sm font-medium text-red-500 hover:text-red-700 px-3 py-1.5 rounded-lg hover:bg-red-50 border border-red-200 transition disabled:opacity-50">
            {deleting ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
            Delete
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Left: contact card */}
        <div className="lg:col-span-1 space-y-4">
          <div className="card shadow-sm p-6">
            <div className="flex items-start gap-4 mb-5">
              <div className="w-14 h-14 rounded-2xl flex items-center justify-center shadow-sm flex-shrink-0" style={{ background: "#086c64" }}>
                <span className="text-white text-xl font-bold">
                  {lead.firstName[0]}{lead.lastName[0]}
                </span>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest mb-1" style={{ color: "#949598" }}>Vantage Career Accelerator</p>
                <h1 className="text-xl font-display font-semibold leading-tight" style={{ color: "#14211f" }}>
                  {lead.firstName} {lead.lastName}
                </h1>
                {(lead.jobTitle || lead.company) && (
                  <p className="text-sm mt-0.5" style={{ color: "#949598" }}>
                    {lead.jobTitle}{lead.jobTitle && lead.company ? " at " : ""}{lead.company}
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-2.5">
              <a href={`mailto:${lead.email}`}
                className="flex items-center gap-2.5 text-sm transition group hover:opacity-70"
                style={{ color: "#5a6663" }}>
                <div className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0" style={{ background: "#edf5f4" }}>
                  <Mail size={13} style={{ color: "#086c64" }} />
                </div>
                <span className="truncate">{lead.email}</span>
              </a>
              {lead.phone && (
                <a href={`tel:${lead.phone}`}
                  className="flex items-center gap-2.5 text-sm transition group hover:opacity-70"
                  style={{ color: "#5a6663" }}>
                  <div className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0" style={{ background: "#edf5f4" }}>
                    <Phone size={13} style={{ color: "#086c64" }} />
                  </div>
                  {lead.phone}
                </a>
              )}
              {lead.company && (
                <div className="flex items-center gap-2.5 text-sm" style={{ color: "#5a6663" }}>
                  <div className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0" style={{ background: "#f1efe8" }}>
                    <Building2 size={13} style={{ color: "#949598" }} />
                  </div>
                  {lead.company}
                </div>
              )}
              {lead.jobTitle && (
                <div className="flex items-center gap-2.5 text-sm" style={{ color: "#5a6663" }}>
                  <div className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0" style={{ background: "#f1efe8" }}>
                    <Briefcase size={13} style={{ color: "#949598" }} />
                  </div>
                  {lead.jobTitle}
                </div>
              )}
              {lead.linkedinUrl && (
                <a href={lead.linkedinUrl} target="_blank" rel="noopener noreferrer"
                  className="flex items-center gap-2.5 text-sm transition group hover:opacity-70"
                  style={{ color: "#5a6663" }}>
                  <div className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0" style={{ background: "#edf5f4" }}>
                    <Linkedin size={13} style={{ color: "#086c64" }} />
                  </div>
                  LinkedIn Profile ↗
                </a>
              )}
              {lead.personaRole && (
                <div className="flex items-center gap-2.5 text-sm" style={{ color: "#5a6663" }}>
                  <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${lead.personaRole === "PARENT" ? "bg-orange-100 text-orange-700" : "bg-emerald-100 text-emerald-700"}`}>
                    {lead.personaRole === "PARENT" ? "Parent (submitted for their student)" : "Student"}
                  </span>
                </div>
              )}
              {(lead.zip || lead.city) && (
                <div className="flex items-center gap-2.5 text-sm" style={{ color: "#5a6663" }}>
                  <div className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0" style={{ background: "#f1efe8" }}>
                    📍
                  </div>
                  {[lead.city, lead.state].filter(Boolean).join(", ")}{lead.city ? " " : ""}{lead.zip}
                </div>
              )}
            </div>

            {lead.personaRole === "PARENT" && (lead.studentFirstName || lead.studentEmail) && (
              <div className="mt-4 pt-4 border-t" style={{ borderColor: "#e4e0d6" }}>
                <p className="text-xs font-bold uppercase tracking-wide mb-2" style={{ color: "#949598" }}>Their Student</p>
                <p className="text-sm font-semibold" style={{ color: "#14211f" }}>
                  {[lead.studentFirstName, lead.studentLastName].filter(Boolean).join(" ") || "Name not provided"}
                </p>
                {lead.studentEmail && (
                  <a href={`mailto:${lead.studentEmail}`} className="block text-sm mt-1 hover:opacity-70" style={{ color: "#086c64" }}>{lead.studentEmail}</a>
                )}
                {lead.studentPhone && (
                  <a href={`tel:${lead.studentPhone}`} className="block text-sm mt-0.5 hover:opacity-70" style={{ color: "#5a6663" }}>{lead.studentPhone}</a>
                )}
              </div>
            )}
          </div>

          {/* Pipeline card */}
          <div className="card shadow-sm p-5">
            <p className="text-xs font-bold uppercase tracking-wide mb-3" style={{ color: "#949598" }}>Pipeline</p>

            <div className="relative mb-4">
              <button onClick={() => setShowStageMenu(v => !v)} disabled={movingStage}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border text-sm font-semibold transition ${stage.color}`}>
                <div className="flex items-center gap-2">
                  {movingStage ? <Loader2 size={13} className="animate-spin" /> : <div className={`w-2 h-2 rounded-full ${stage.dot}`} />}
                  {stage.label}
                </div>
                <ChevronDown size={13} />
              </button>
              {showStageMenu && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setShowStageMenu(false)} />
                  <div className="absolute left-0 right-0 top-full mt-1 z-20 bg-white border rounded-xl shadow-lg py-1" style={{ borderColor: "#e4e0d6" }}>
                    {STAGES.map(s => (
                      <button key={s.key}
                        onClick={() => moveStage(s.key)}
                        disabled={s.key === lead.stage}
                        className="w-full text-left px-3 py-2 text-sm transition flex items-center gap-2 disabled:opacity-40 hover:bg-[#f8f6f1]">
                        <div className={`w-2 h-2 rounded-full ${s.dot}`} />
                        {s.label}
                        {s.key === lead.stage && <span className="ml-auto text-[10px]" style={{ color: "#949598" }}>current</span>}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>

            <div className="space-y-2 text-sm">
              <div className="flex items-center justify-between">
                <span style={{ color: "#949598" }}>Type</span>
                <select
                  value={lead.leadType ?? "WAITLIST"}
                  onChange={async e => {
                    const newType = e.target.value;
                    await fetch(`/api/crm/leads/${id}`, {
                      method: "PATCH", headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ leadType: newType }),
                    });
                    await load();
                  }}
                  className={`text-xs font-semibold px-2 py-0.5 rounded-full border-0 cursor-pointer ${leadTypeInfo(lead.leadType).color}`}
                  style={{ appearance: "none", WebkitAppearance: "none" }}>
                  {LEAD_TYPES.map(t => (
                    <option key={t.key} value={t.key}>{t.label}</option>
                  ))}
                </select>
              </div>
              <div className="flex items-center justify-between">
                <span style={{ color: "#949598" }}>Owner</span>
                <select
                  value={lead.assignedTo ?? ""}
                  onChange={async e => {
                    await fetch(`/api/crm/leads/${id}`, {
                      method: "PATCH", headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ assignedTo: e.target.value || null }),
                    });
                    await load();
                  }}
                  className="text-xs font-semibold cursor-pointer border-0 bg-transparent focus:outline-none text-right"
                  style={{ color: lead.assignedTo ? "#086c64" : "#949598", appearance: "none", WebkitAppearance: "none" }}>
                  <option value="">— Unassigned —</option>
                  {crmUsers.map(u => (
                    <option key={u.id} value={u.email}>{u.name ?? u.email}</option>
                  ))}
                </select>
              </div>
              <div className="flex items-center justify-between">
                <span style={{ color: "#949598" }}>Source</span>
                <span className="font-medium" style={{ color: "#5a6663" }}>{sourceLabel(lead.source ?? "")}</span>
              </div>
              {lead.source === "3I_NEXTGEN" && (
                <div className="flex items-center justify-between">
                  <span style={{ color: "#949598" }}>Member type</span>
                  <select
                    value={lead.subSource ?? ""}
                    onChange={async e => {
                      const val = e.target.value || null;
                      await fetch(`/api/crm/leads/${lead.id}`, {
                        method: "PATCH", headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ subSource: val }),
                      });
                      await load();
                    }}
                    className="text-xs font-semibold cursor-pointer border-0 bg-transparent focus:outline-none"
                    style={{ color: lead.subSource === "NON_MEMBER_REFERRAL" ? "#c2410c" : lead.subSource === "MEMBER" ? "#086c64" : "#949598", appearance: "none", WebkitAppearance: "none" }}>
                    <option value="">— unset —</option>
                    {NEXTGEN_SUB_SOURCES.map(s => (
                      <option key={s.key} value={s.key}>{s.label}</option>
                    ))}
                  </select>
                </div>
              )}
              {/* Promo code */}
              {lead.promoCode && (
                <div className="pt-2 mt-1 border-t" style={{ borderColor: "#f0ede7" }}>
                  <p className="text-[10px] font-bold uppercase tracking-wide mb-1" style={{ color: "#949598" }}>Promo Code</p>
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold px-2 py-0.5 rounded" style={{ background: "#f0fdf4", color: "#086c64" }}>{lead.promoCode}</span>
                  </div>
                </div>
              )}
              {/* Referral code */}
              {lead.referralCode && (
                <div className="pt-2 mt-1 border-t" style={{ borderColor: "#f0ede7" }}>
                  <p className="text-[10px] font-bold uppercase tracking-wide mb-1" style={{ color: "#949598" }}>Referred By</p>
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold px-2 py-0.5 rounded" style={{ background: "#fdf4f0", color: "#9a3412" }}>{lead.referralCode}</span>
                  </div>
                </div>
              )}
              {lead.school && (
                <div className="flex items-center justify-between">
                  <span className="text-xs" style={{ color: "#949598" }}>School</span>
                  <span className="text-xs font-medium truncate max-w-[150px]" style={{ color: "#5a6663" }}>{lead.school}</span>
                </div>
              )}
              {lead.academicYear && (
                <div className="flex items-center justify-between">
                  <span className="text-xs" style={{ color: "#949598" }}>Academic year</span>
                  <span className="text-xs font-medium" style={{ color: "#5a6663" }}>{lead.academicYear}</span>
                </div>
              )}
              {/* Which landing page brought them. Shown separately from UTM because
                  custom pages (/frankel, /scarsdale) are handed out as bare URLs
                  with no utm_* params — these leads have a landing page and
                  nothing else, so it must not hide inside the UTM block. */}
              {lead.landingPage && lead.landingPage !== "/" && (
                <div className="pt-2 mt-1 border-t" style={{ borderColor: "#f0ede7" }}>
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-wide" style={{ color: "#949598" }}>Landing Page</span>
                    <span className="font-mono text-xs font-bold px-2 py-0.5 rounded" style={{ background: "#eef6f5", color: "#086c64" }}>{lead.landingPage}</span>
                  </div>
                </div>
              )}
              {/* UTM attribution */}
              {(lead.utmSource || lead.utmMedium || lead.utmCampaign) && (
                <div className="pt-2 mt-1 border-t" style={{ borderColor: "#f0ede7" }}>
                  <p className="text-[10px] font-bold uppercase tracking-wide mb-1" style={{ color: "#949598" }}>UTM Attribution</p>
                  {[
                    ["Source",   lead.utmSource],
                    ["Medium",   lead.utmMedium],
                    ["Campaign", lead.utmCampaign],
                    ["Content",  lead.utmContent],
                    ["Term",     lead.utmTerm],
                  ].filter(([, v]) => v).map(([label, val]) => (
                    <div key={label as string} className="flex items-center justify-between mt-0.5">
                      <span className="text-xs" style={{ color: "#949598" }}>{label}</span>
                      <span className="text-xs font-medium truncate max-w-[140px]" style={{ color: "#5a6663" }}>{val}</span>
                    </div>
                  ))}
                </div>
              )}
              <div className="flex items-center justify-between">
                <span style={{ color: "#949598" }}>Priority</span>
                <span className={`font-semibold ${lead.priority === "HIGH" || lead.priority === "URGENT" ? "text-red-600" : lead.priority === "LOW" ? "text-slate-400" : ""}`}
                  style={lead.priority !== "HIGH" && lead.priority !== "URGENT" && lead.priority !== "LOW" ? { color: "#086c64" } : undefined}>
                  {lead.priority}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span style={{ color: "#949598" }}>Payment</span>
                <PaymentBadge status={lead.paymentStatus} />
              </div>
              <div className="flex items-center justify-between">
                <span style={{ color: "#949598" }}>Added</span>
                <span className="font-medium" style={{ color: "#5a6663" }}>
                  {new Date(lead.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                </span>
              </div>
            </div>

            <div className="mt-4 pt-4 border-t" style={{ borderColor: "#e4e0d6" }}>
              <div className="flex items-center gap-1 flex-wrap">
                <Tag size={11} className="mr-0.5 flex-shrink-0" style={{ color: "#949598" }} />
                {lead.tags.map(t => (
                  <span key={t} className="group/tag inline-flex items-center gap-0.5 text-[11px] font-medium bg-indigo-50 text-indigo-600 pl-2 pr-1 py-0.5 rounded-full">
                    {t}
                    <button onClick={() => removeTag(t)}
                      className="opacity-0 group-hover/tag:opacity-100 transition hover:text-red-500 leading-none">
                      <X size={10} />
                    </button>
                  </span>
                ))}
                {/* Inline add tag */}
                <form onSubmit={e => { e.preventDefault(); addTag(); }} className="inline-flex items-center">
                  <input
                    value={tagInput} onChange={e => setTagInput(e.target.value)}
                    onKeyDown={e => { if (e.key === "Escape") setTagInput(""); }}
                    placeholder="+ tag"
                    className="text-[11px] w-14 focus:w-24 transition-all bg-transparent border-b focus:outline-none placeholder:text-slate-300"
                    style={{ borderColor: tagInput ? "#6366f1" : "#e4e0d6", color: "#6366f1" }}
                  />
                  {tagInput && (
                    <button type="submit" disabled={savingTag}
                      className="ml-1 text-indigo-600 hover:text-indigo-800 transition">
                      {savingTag ? <Loader2 size={10} className="animate-spin" /> : <Plus size={10} />}
                    </button>
                  )}
                </form>
              </div>
            </div>

            {lead.notes && (
              <div className="mt-4 pt-4 border-t" style={{ borderColor: "#e4e0d6" }}>
                <p className="text-xs font-bold uppercase tracking-wide mb-1.5" style={{ color: "#949598" }}>Notes</p>
                <NoteContent text={lead.notes} clamp={4} />
              </div>
            )}
          </div>

          {/* Payment Panel */}
          <PaymentPanel
            leadId={id}
            dealValue={lead.dealValue ?? null}
            paymentStatus={lead.paymentStatus ?? null}
            onStatusChange={async (status) => {
              await fetch(`/api/crm/leads/${id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ paymentStatus: status }),
              });
              await load();
            }}
          />

          {lead.enrolledUser && (
            <div className="bg-green-50 border border-green-200 rounded-2xl shadow-sm p-5">
              <div className="flex items-center gap-2 mb-2">
                <CheckCircle2 size={15} className="text-green-600" />
                <p className="text-sm font-bold text-green-800">Enrolled Student</p>
              </div>
              <p className="text-sm text-green-700">{lead.enrolledUser.name}</p>
              <p className="text-xs text-green-600">{lead.enrolledUser.email}</p>
              {lead.enrolledUser.cohort && (
                <p className="text-xs text-green-600 mt-0.5">Cohort: {lead.enrolledUser.cohort}</p>
              )}
            </div>
          )}

          {!hasStudentAccount && (
            <button onClick={() => setShowConvert(true)}
              className="w-full flex items-center justify-center gap-2 px-4 py-3 text-white text-sm font-bold rounded-xl shadow-sm transition hover:opacity-90"
              style={{ background: "#086c64" }}>
              <UserCheck size={16} /> Convert to Student
            </button>
          )}

          {/* LMS Progress Panel — shown once enrolled */}
          {hasStudentAccount && (
            <>
              <button
                onClick={async () => {
                  try {
                    const res = await fetch("/api/crm/lms-bridge", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ targetUrl: lead.enrolledUserId ? `/admin/students/${lead.enrolledUserId}` : "/admin" }),
                    });
                    const { url } = await res.json();
                    window.open(url, "_blank");
                  } catch { /* silent */ }
                }}
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-semibold transition-all"
                style={{ background: "#edf5f4", color: "#086c64", border: "1px solid #d8efec" }}
                onMouseEnter={e => { e.currentTarget.style.background = "#086c64"; e.currentTarget.style.color = "white"; }}
                onMouseLeave={e => { e.currentTarget.style.background = "#edf5f4"; e.currentTarget.style.color = "#086c64"; }}
              >
                <ExternalLink size={14} /> View in LMS
              </button>
              <StudentProgressPanel leadId={id} />
            </>
          )}

          {/* Keyed on finishing or being in the program, not on an LMS account:
              the founding cohort ran before the LMS existed and never had one. */}
          {(hasStudentAccount || lead.stage === "ENROLLED" || lead.stage === "GRADUATED" || !!lead.outcomeStatus) && (
            <OutcomePanel
              leadId={id}
              outcome={{
                outcomeStatus:    lead.outcomeStatus,
                outcomeCompany:   lead.outcomeCompany,
                outcomeRole:      lead.outcomeRole,
                outcomeSalary:    lead.outcomeSalary,
                outcomeStartDate: lead.outcomeStartDate,
                outcomeNotes:     lead.outcomeNotes,
                outcomeUpdatedAt: lead.outcomeUpdatedAt,
              }}
              onSave={load}
            />
          )}
        </div>

        {/* Right: activity feed */}
        <div className="lg:col-span-2 space-y-4">

          {/* Email Composer */}
          {showComposer && (
            <EmailComposer
              key={draft ? draft.subject : "blank"}
              leadId={id}
              leadName={`${lead.firstName} ${lead.lastName}`}
              leadEmail={lead.email}
              initialSubject={draft?.subject}
              initialBody={draft?.body}
              onSent={async () => { setDraft(null); await load(); success("Email sent and logged to timeline."); }}
              onClose={() => { setDraft(null); setShowComposer(false); }}
            />
          )}

          {/* Follow-up nudge after logging a call/meeting */}
          {showFollowUpNudge && !showComposer && (
            <div className="flex items-center gap-3 rounded-2xl border px-4 py-3" style={{ borderColor: "#d0e8e6", background: "#edf5f4" }}>
              <Sparkles size={15} style={{ color: "#086c64" }} className="flex-shrink-0" />
              <p className="text-sm flex-1" style={{ color: "#084f4a" }}>
                Nice — want Claude to draft the follow-up email from your notes?
              </p>
              <button onClick={draftFollowUp} disabled={draftingFollowUp}
                className="text-xs font-semibold text-white px-3 py-1.5 rounded-lg transition disabled:opacity-60"
                style={{ background: "#086c64" }}>
                {draftingFollowUp ? "Drafting…" : "Draft follow-up"}
              </button>
              <button onClick={() => setShowFollowUpNudge(false)} className="text-xs font-medium" style={{ color: "#949598" }}>
                Dismiss
              </button>
            </div>
          )}

          <div className="card shadow-sm p-5">
            <p className="text-xs font-bold uppercase tracking-wide mb-3" style={{ color: "#949598" }}>Log Activity</p>
            <div className="flex gap-2 mb-3 flex-wrap items-center">
              {ACTIVITY_TYPES.map(t => (
                <button key={t.key} onClick={() => setActType(t.key)}
                  className={`flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-xl border transition ${
                    actType === t.key
                      ? "text-white border-[#14211f]"
                      : "border-[#e4e0d6] hover:bg-[#f8f6f1]"
                  }`}
                  style={actType === t.key
                    ? { background: "#14211f", color: "#ffffff" }
                    : { color: "#949598" }}>
                  {t.icon} {t.label}
                </button>
              ))}
              <div className="ml-auto">
                <EmailTemplateMenu
                  leadName={`${lead.firstName} ${lead.lastName}`}
                  onSelect={(body) => { setActType("EMAIL"); setActContent(body); }}
                />
              </div>
            </div>
            <div className="flex gap-2">
              <textarea
                value={actContent}
                onChange={e => setActContent(e.target.value)}
                onKeyDown={e => { if ((e.metaKey || e.ctrlKey) && e.key === "Enter") addActivity(); }}
                placeholder={`${actType === "NOTE" ? "Add a note…" : actType === "EMAIL" ? "What did you send?" : actType === "CALL" ? "Call notes…" : "Meeting notes…"} (⌘↵ to save)`}
                rows={3}
                className="flex-1 px-3 py-2.5 rounded-xl border text-sm focus:outline-none focus:ring-2 focus:ring-teal-600 resize-none leading-relaxed"
                style={{ borderColor: "#e4e0d6", color: "#5a6663", background: "#f8f6f1" }}
              />
              <button onClick={addActivity} disabled={addingAct || !actContent.trim()}
                className="flex items-center gap-1.5 disabled:opacity-50 text-white text-sm font-semibold px-3 py-2.5 rounded-xl transition flex-shrink-0 self-end hover:opacity-90"
                style={{ background: "#086c64" }}>
                {addingAct ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                Log
              </button>
            </div>
          </div>

          <TaskPanel leadId={id} />
          <SequenceEnrollPanel leadId={id} />

          {/* Application Answers — shown for 3i NextGen applications */}
          {lead.source === "3I_NEXTGEN" && lead.notes && (() => {
            const blocks = lead.notes.split(/\n\n+/).filter(Boolean);
            const rows = blocks.map(block => {
              const colonNewline = block.indexOf(":\n");
              if (colonNewline !== -1) {
                return { label: block.slice(0, colonNewline), value: block.slice(colonNewline + 2).trim() };
              }
              const colonSpace = block.indexOf(": ");
              if (colonSpace !== -1) {
                return { label: block.slice(0, colonSpace), value: block.slice(colonSpace + 2) };
              }
              return { label: "", value: block };
            });
            return (
              <div className="card shadow-sm overflow-hidden">
                <div className="px-5 py-3.5 border-b flex items-center gap-2" style={{ borderColor: "#e4e0d6" }}>
                  <FileText size={14} style={{ color: "#086c64" }} />
                  <p className="text-xs font-bold uppercase tracking-wide" style={{ color: "#949598" }}>
                    Application Answers
                  </p>
                  <span className="ml-auto text-xs font-semibold px-2 py-0.5 rounded-full" style={{ background: "#f0faf8", color: "#086c64" }}>
                    3i NextGen
                  </span>
                </div>
                <div className="divide-y divide-[#f1efe8]">
                  {rows.map((row, i) => (
                    <div key={i} className="px-5 py-3.5">
                      {row.label && (
                        <p className="text-xs font-bold mb-1" style={{ color: "#949598", textTransform: "uppercase", letterSpacing: "0.5px" }}>
                          {row.label}
                        </p>
                      )}
                      <NoteContent text={row.value} clamp={6} />
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}

          <div className="card shadow-sm overflow-hidden">
            {(() => {
              const byType = actFilter === "ALL"
                ? lead.activities
                : lead.activities.filter(a =>
                    actFilter === "EMAIL" ? a.type === "EMAIL"
                    : actFilter === "NOTE" ? ["NOTE","CREATED"].includes(a.type)
                    : ["CALL","MEETING"].includes(a.type)
                  );
              // Which modules this participant actually has history in.
              const modulesPresent = Array.from(new Set(
                lead.activities.map(a => a.moduleNumber).filter((n): n is number => !!n)
              )).sort((a, b) => a - b);
              const filtered = actModule === null
                ? byType
                : byType.filter(a => a.moduleNumber === actModule);
              const visible = showAllActs ? filtered : filtered.slice(0, 5);
              return (<>
            <div className="px-5 py-3.5 border-b flex items-center justify-between gap-3 flex-wrap" style={{ borderColor: "#e4e0d6" }}>
              <p className="text-xs font-bold uppercase tracking-wide" style={{ color: "#949598" }}>
                Activity Timeline · {actFilter === "ALL" ? `${lead.activities.length} events` : `${filtered.length} of ${lead.activities.length}`}
              </p>
              <div className="flex items-center gap-1">
                {(["ALL", "EMAIL", "NOTE", "CALL"] as const).map(f => (
                  <button
                    key={f}
                    onClick={() => { setActFilter(f); setShowAllActs(false); }}
                    className="text-[11px] font-semibold px-2.5 py-1 rounded-lg transition"
                    style={actFilter === f
                      ? { background: "#086c64", color: "#fff" }
                      : { background: "#f1efe8", color: "#949598" }}
                  >
                    {f === "ALL" ? "All" : f === "EMAIL" ? "Emails" : f === "NOTE" ? "Notes" : "Calls"}
                  </button>
                ))}
              </div>
            </div>
            {modulesPresent.length > 0 && (
              <div className="px-5 py-2.5 border-b flex items-center gap-2 flex-wrap" style={{ borderColor: "#e4e0d6", background: "#faf9f5" }}>
                <span className="text-[10px] font-bold uppercase tracking-wide" style={{ color: "#c9c4b8" }}>By module</span>
                <button
                  onClick={() => { setActModule(null); setShowAllActs(false); }}
                  className="text-[11px] font-semibold px-2.5 py-1 rounded-lg transition"
                  style={actModule === null ? { background: "#086c64", color: "#fff" } : { background: "#f1efe8", color: "#949598" }}
                >
                  Whole record
                </button>
                {modulesPresent.map(n => (
                  <button
                    key={n}
                    onClick={() => { setActModule(n); setShowAllActs(true); }}
                    className="text-[11px] font-semibold px-2.5 py-1 rounded-lg transition"
                    style={actModule === n ? { background: "#086c64", color: "#fff" } : { background: "#f1efe8", color: "#949598" }}
                  >
                    Module {n}
                    <span className="ml-1 opacity-60">
                      {lead.activities.filter(a => a.moduleNumber === n).length}
                    </span>
                  </button>
                ))}
              </div>
            )}
            {lead.activities.length === 0 ? (
              <div className="p-10 text-center">
                <MessageSquare size={24} className="mx-auto mb-2" style={{ color: "#c9c4b8" }} />
                <p className="text-sm" style={{ color: "#949598" }}>No activity yet. Log a note, call, or email above.</p>
              </div>
            ) : filtered.length === 0 ? (
              <div className="p-10 text-center">
                <MessageSquare size={24} className="mx-auto mb-2" style={{ color: "#c9c4b8" }} />
                <p className="text-sm" style={{ color: "#949598" }}>
                  No {actFilter === "EMAIL" ? "emails" : actFilter === "NOTE" ? "notes" : "calls"} logged yet.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#e4e0d6]">
                {visible.map(act => {
                  const meta = ACTIVITY_META[act.type] ?? ACTIVITY_META.NOTE;
                  let stageFrom = "", stageTo = "";
                  let recordingUrl = "";
                  // Which way a CC'd email was going. The one thing the Gmail
                  // sync could never show, because it only ever read our
                  // sent mail — so it is worth saying on the badge.
                  let ccDirection = "";
                  if (act.metadata) {
                    try {
                      const parsed = JSON.parse(act.metadata);
                      if (act.type === "STAGE_CHANGE") {
                        stageFrom = stageInfo(parsed.from)?.label ?? parsed.from;
                        stageTo   = stageInfo(parsed.to)?.label   ?? parsed.to;
                      }
                      if (parsed.recordingUrl) recordingUrl = parsed.recordingUrl;
                      if (parsed.direction) ccDirection = parsed.direction;
                    } catch { /* ignore */ }
                  }
                  const isEmail = act.type === "EMAIL";
                  const sourceBadge =
                    act.source === "COMPOSER"   ? { label: "Sent via CRM",  cls: "bg-blue-50 text-blue-600" }
                    : act.source === "EMAIL_CC"   ? (ccDirection === "INBOUND"
                        ? { label: "Received",      cls: "bg-teal-50 text-teal-700" }
                        : { label: "Cc'd to CRM",   cls: "bg-teal-50 text-teal-700" })
                    : act.source === "GMAIL_SYNC" ? { label: "Gmail",         cls: "bg-red-50 text-red-600" }
                    : act.source === "SEQUENCE"   ? { label: "Sequence",      cls: "bg-violet-50 text-violet-600" }
                    : act.source === "TEMPLATE"   ? { label: "Template",      cls: "bg-emerald-50 text-emerald-600" }
                    : act.source === "BLAST"      ? { label: "Email Blast",   cls: "bg-amber-50 text-amber-600" }
                    : null;

                  return (
                    <div key={act.id} className="px-5 py-4 flex items-start gap-3">
                      <div className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 text-sm" style={{ background: "#f1efe8" }}>
                        {meta.icon}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-0.5 flex-wrap">
                          <span className="text-xs font-bold" style={{ color: "#5a6663" }}>{meta.label}</span>
                          {sourceBadge && (
                            <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${sourceBadge.cls}`}>
                              {sourceBadge.label}
                            </span>
                          )}
                          {isEmail && act.openedAt && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 flex items-center gap-0.5">
                              👁 Opened {new Date(act.openedAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                            </span>
                          )}
                          <span className="text-[11px]" style={{ color: "#949598" }}>
                            {new Date(act.createdAt).toLocaleDateString("en-US", {
                              month: "short", day: "numeric",
                              hour: "numeric", minute: "2-digit",
                            })}
                          </span>
                        </div>
                        {isEmail && act.subject && (
                          <p className="text-sm font-semibold mb-0.5 truncate" style={{ color: "#14211f" }}>{act.subject}</p>
                        )}
                        {isEmail && act.emailTo && (
                          <p className="text-[11px] mb-1" style={{ color: "#949598" }}>To: {act.emailTo}</p>
                        )}
                        {act.type === "STAGE_CHANGE" ? (
                          <p className="text-sm" style={{ color: "#5a6663" }}>
                            <span className="line-through" style={{ color: "#949598" }}>{stageFrom}</span>
                            {" → "}
                            <span className="font-semibold" style={{ color: "#14211f" }}>{stageTo}</span>
                          </p>
                        ) : act.content ? (
                          act.visibility === "PRIVATE" ? (
                            // Coach-only. On the record because the record is the
                            // truth, boxed because it must never be read back to
                            // the participant as though they had already seen it.
                            <div className="rounded-xl border px-3 py-2.5" style={{ borderColor: "#f0d9a8", background: "#fdf8ec" }}>
                              <p className="text-[10px] font-bold uppercase tracking-wide mb-1.5" style={{ color: "#a97b1f" }}>
                                🔒 Private — coach eyes only, never shared with the participant
                              </p>
                              <NoteContent text={act.content} />
                            </div>
                          ) : (
                            <NoteContent text={act.content} />
                          )
                        ) : null}
                        {recordingUrl && (
                          <a
                            href={recordingUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 mt-2 text-xs font-semibold text-violet-600 hover:text-violet-800 bg-violet-50 hover:bg-violet-100 border border-violet-200 px-2.5 py-1 rounded-lg transition"
                          >
                            📹 Watch Recording
                          </a>
                        )}
                      </div>
                    </div>
                  );
                  })}
              </div>
            )}
            {filtered.length > 5 && (
              <div className="px-5 py-3 border-t" style={{ borderColor: "#e4e0d6" }}>
                <button
                  onClick={() => setShowAllActs(v => !v)}
                  className="w-full text-xs font-semibold transition py-1 hover:opacity-70"
                  style={{ color: "#949598" }}
                >
                  {showAllActs
                    ? "Show less"
                    : `Show ${filtered.length - 5} more event${filtered.length - 5 !== 1 ? "s" : ""}`}
                </button>
              </div>
            )}
          </>);
        })()}
          </div>
        </div>
      </div>

      {lostReasonPrompt && (
        <EndReasonModal
          stage={lostReasonPrompt}
          name={`${lead.firstName} ${lead.lastName}`}
          busy={movingStage}
          onCancel={() => { setLostReasonPrompt(null); setLostReasonInput(""); }}
          onConfirm={(category, note) => moveStage(lostReasonPrompt, { category, note })}
        />
      )}

      {showEdit && (
        <LeadForm
          editId={id}
          onClose={() => setShowEdit(false)}
          onSaved={async () => { await load(); }}
          initial={{
            firstName: lead.firstName, lastName: lead.lastName,
            email: lead.email, phone: lead.phone ?? "",
            company: lead.company ?? "", jobTitle: lead.jobTitle ?? "",
            linkedinUrl: lead.linkedinUrl ?? "",
            stage: lead.stage, source: lead.source ?? "",
            leadType: lead.leadType ?? "WAITLIST",
            priority: lead.priority, paymentStatus: lead.paymentStatus ?? "UNPAID",
            dealValue: lead.dealValue != null ? String(lead.dealValue) : "",
            assignedTo: lead.assignedTo ?? "",
            tags: lead.tags.join(", "), notes: lead.notes ?? "",
          }}
        />
      )}

      {showTranscript && (
        <TranscriptParser
          leadId={id}
          currentStage={lead.stage}
          leadName={`${lead.firstName} ${lead.lastName}`}
          onApplied={() => { load(); success("Transcript applied to CRM ✓"); }}
          onClose={() => setShowTranscript(false)}
        />
      )}

      {showConvert && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md p-8">
            <div className="flex items-center gap-3 mb-6">
              <div className="w-12 h-12 rounded-2xl flex items-center justify-center" style={{ background: "#edf5f4" }}>
                <UserCheck size={22} style={{ color: "#086c64" }} />
              </div>
              <div>
                <h2 className="text-lg font-bold" style={{ color: "#14211f" }}>Convert to Student</h2>
                <p className="text-sm" style={{ color: "#949598" }}>{lead.firstName} {lead.lastName}</p>
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <label className="text-sm font-semibold mb-1.5 block" style={{ color: "#5a6663" }}>Assign to Cohort</label>
                <select value={convertCohortId} onChange={e => setConvertCohortId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                  style={{ borderColor: "#e4e0d6", color: "#5a6663" }}>
                  <option value="">— No cohort yet —</option>
                  {cohorts.filter(c => c.isActive).map(c => (
                    <option key={c.id} value={c.id} disabled={c.spotsLeft === 0}>
                      {c.name}
                      {c.spotsLeft !== null
                        ? ` — ${c.spotsLeft === 0 ? "FULL" : `${c.spotsLeft} spot${c.spotsLeft === 1 ? "" : "s"} left`}`
                        : ` (${c.enrolled} enrolled)`}
                    </option>
                  ))}
                </select>
              </div>

              <label className="flex items-start gap-3 cursor-pointer">
                <div onClick={() => setSendInvite(v => !v)}
                  className={`mt-0.5 w-10 h-6 rounded-full transition-colors flex-shrink-0 relative`}
                  style={{ background: sendInvite ? "#086c64" : "#e4e0d6" }}>
                  <div className={`absolute top-1 w-4 h-4 rounded-full bg-white shadow transition-transform ${sendInvite ? "translate-x-5" : "translate-x-1"}`} />
                </div>
                <div>
                  <p className="text-sm font-semibold" style={{ color: "#5a6663" }}>Send invite email</p>
                  <p className="text-xs" style={{ color: "#949598" }}>Student gets an email with a link to set their password and access the portal.</p>
                </div>
              </label>

              <div className="rounded-xl p-4 text-sm border" style={{ background: "#edf5f4", borderColor: "rgba(10,107,100,0.25)" }}>
                <p className="font-semibold mb-1" style={{ color: "#086c64" }}>What happens:</p>
                <ul className="space-y-1 text-xs list-disc list-inside" style={{ color: "#086c64" }}>
                  <li>An LMS student account is created for <strong>{lead.email}</strong></li>
                  <li>Lead stage is set to Enrolled</li>
                  {sendInvite && <li>An invite email is sent with a password setup link</li>}
                </ul>
              </div>

              <div className="flex gap-2 pt-1">
                <button onClick={convertLead} disabled={converting}
                  className="flex items-center gap-2 disabled:opacity-50 text-white text-sm font-semibold px-4 py-2.5 rounded-xl transition hover:opacity-90"
                  style={{ background: "#086c64" }}>
                  {converting ? <Loader2 size={14} className="animate-spin" /> : <UserCheck size={14} />}
                  {converting ? "Converting…" : "Create Student Account"}
                </button>
                <button onClick={() => setShowConvert(false)}
                  className="px-4 py-2.5 text-sm font-semibold border rounded-xl transition hover:bg-[#f8f6f1]"
                  style={{ color: "#5a6663", borderColor: "#e4e0d6" }}>
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── PaymentBadge ─────────────────────────────────────────────────────────────
// Render activity note content with clickable URLs

const PAYMENT_STYLES: Record<string, string> = {
  PAID_FULL:     "bg-emerald-100 text-emerald-700",
  PAYMENT_PLAN:  "bg-blue-100 text-blue-700",
  SCHOLARSHIP:   "bg-violet-100 text-violet-700",
  OUTSTANDING:   "bg-red-100 text-red-700",
  UNPAID:        "bg-slate-100 text-slate-500",
};
const PAYMENT_LABELS: Record<string, string> = {
  PAID_FULL:    "Paid in Full",
  PAYMENT_PLAN: "Payment Plan",
  SCHOLARSHIP:  "Scholarship",
  OUTSTANDING:  "Outstanding",
  UNPAID:       "Unpaid",
};

function PaymentBadge({ status }: { status: string | null }) {
  const key = status ?? "UNPAID";
  return (
    <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${PAYMENT_STYLES[key] ?? PAYMENT_STYLES.UNPAID}`}>
      {PAYMENT_LABELS[key] ?? key}
    </span>
  );
}
