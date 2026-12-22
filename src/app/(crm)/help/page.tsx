"use client";

import { useState } from "react";
import {
  Search, Users, Kanban, TrendingUp, Mail, Zap, CheckSquare, LifeBuoy,
  Settings, Download, Upload, Merge, Trash2, Bookmark, Filter, Sparkles,
  ChevronDown, ChevronUp, Keyboard, Globe, Clock, Shield, Tag, Share2, Calendar,
  Trophy, AlertCircle, Briefcase, Building2, Bot, Receipt,
} from "lucide-react";

interface Section {
  id: string;
  icon: React.ElementType;
  title: string;
  color: string;
  items: { title: string; desc: string; tip?: string }[];
}

const sections: Section[] = [
  {
    id: "ask-claude",
    icon: Sparkles,
    title: "Ask Claude",
    color: "text-violet-600 bg-violet-50",
    items: [
      { title: "What it is", desc: "An AI assistant wired directly into the CRM database. Go to Ask Claude in the sidebar (CRM section) and ask in plain English — it can look up any student, read their application, pre-work, and assignments, and list who's missing work.", tip: "Admin only" },
      { title: "Example questions", desc: "\"Who hasn't submitted Module 1 pre-work?\" · \"Summarize Rodrigo's application\" · \"Which students look at risk?\" — the suggestion chips on the page are one-click starters." },
      { title: "Saving notes", desc: "Ask Claude can write notes to a student's record for you: say \"Add a note to Julia's record that…\" and choose lead activity (visible on the lead timeline) or private coach note (only coaches see it)." },
      { title: "Partnership deals", desc: "Say \"open a deal for Wake Forest, three-credit spring pilot\" and Claude creates it under that organisation, or \"move the Syracuse deal to proposal sent\" to advance it — which stamps the date and writes the change to the deal's timeline. \"Show me the partnerships pipeline\" lists the board.", tip: "The organisation has to exist first" },
      { title: "Why deals are never automatic", desc: "Nothing in the CRM infers a deal. A deal only exists because a person said so, here or in the Deals board, so every card on the partnerships pipeline is one you can vouch for. Claude will also refuse to open a second live deal on an organisation that already has one unless you confirm." },
    ],
  },
  {
    id: "email-playbook",
    icon: Mail,
    title: "Email Playbook",
    color: "text-orange-600 bg-orange-50",
    items: [
      { title: "What it is", desc: "Every automated student email lives in Automation → Email Playbook: application confirmation, LMS invite, pre-work reminder, session reminder, assignment reminder, re-engagement, plus switch-only sends (morning-of session brief, weekly digest, coach digest).", tip: "Admin only" },
      { title: "Edit any template", desc: "Click a template card to open the editor. Change the subject or body — edits autosave, and the live preview on the right shows exactly what the student receives. Use {{firstName}}-style placeholders listed under the editor." },
      { title: "Turn emails on/off", desc: "Each template has its own toggle. OFF means that email silently skips — nothing is queued or sent. Turn Student Invite ON before publishing a cohort, or invite emails won't go out." },
      { title: "Test before enabling", desc: "Click \"Email me a test\" in any editor to send yourself that template with sample data, marked [TEST] in the subject." },
      { title: "The master switch", desc: "No student emails send at all until their cohort is Published in Cohorts. Publish is the master switch; template toggles are the fine-grained control on top of it." },
    ],
  },
  {
    id: "students",
    icon: Users,
    title: "Students & Cohorts",
    color: "text-green-700 bg-green-50",
    items: [
      { title: "Who shows under Students", desc: "Anyone converted from the pipeline with lead type Student, merged with their live LMS progress (pre-work, assignments, last activity)." },
      { title: "Filter by cohort & status", desc: "Use the two dropdowns at the top of Students: pick a cohort, and switch between Active and Graduated. The header shows honest counts for each." },
      { title: "Graduated stage", desc: "When a cohort finishes, move its students to the Graduated stage — they stay under Students for history and outcomes, but leave the active pipeline and all counts. The founding cohort lives there now." },
      { title: "Closing out a cohort", desc: "Archive a finished cohort with the power icon on its card in Cohorts. (The Graduate button is different — it emails certificates.)" },
      { title: "Building a cohort's schedule", desc: "Cohorts → a cohort → Schedule → \"Build the whole schedule from the first session\". Give it the first date and a cadence and it lays out every session, with content opening 6 days before, pre-work due 2 nights before, the kick-off email 4 days before, and the assignment due the Friday of that week. \"Start with orientation\" treats the date you typed as orientation, session one, and puts Module 1 one cadence after it — nine sessions in all. It is on by default for a cohort that has no orientation date yet, and off for one that already has it set, so regenerating dates on a running cohort never pushes the modules a week. Nothing is saved until you press Apply, and a kick-off that has already gone out is never moved.", tip: "Admin only" },
      { title: "Orientation", desc: "Orientation is session one, so everything about it lives on the Schedule tab: its date, Zoom link and deck, and the button that previews and sends the orientation email. It used to sit on Setup, which split the schedule across two tabs. The Schedule tab opens with the Orientation card, and orientation then appears again as the first row in the session list above M1 so you can read the whole run in order — that row is read-only, because two places to change one date is how the two end up disagreeing. Orientation has no pre-work, assignment or kick-off of its own; its email is sent by hand.", tip: "Admin only" },
      { title: "Changing one date by hand", desc: "Under the builder, every module has its own row, M1 to M8. Press Edit on any of them to move that one date without regenerating the rest. Orientation is changed in the Orientation card at the top of the same tab.", tip: "Admin only" },
      { title: "Building the Zoom meetings and calendar invites", desc: "Cohorts → a cohort → Schedule → \"Build sessions in Zoom and Calendar\". One press creates a real Zoom meeting for every session, puts each one on a Vantage calendar with every enrolled Fellow invited, and writes the Zoom link back onto the schedule. Google sends the calendar invitations itself, exactly as if you had built the event by hand, so Fellows get the same invite they always did. The link then appears automatically in the LMS: the session-day email's join button and the Fellow's calendar feed both already read it.", tip: "Admin only" },
      { title: "What it shows you before it does anything", desc: "The panel lists which calendar it will use, who will be invited by name, and for each of the eight sessions whether it will be created, updated or skipped. Eight calendar invitations cannot be unsent, so check the calendar in the dropdown is the one you mean before pressing." },
      { title: "Safe to press twice", desc: "Each session remembers the Zoom meeting and calendar event it owns. Pressing again moves them rather than making duplicates, so when a session shifts for a holiday the meeting number and join link stay the same. That matters because the old link is already in a sent email and in everyone's calendar by then. Press it again after any date change." },
      { title: "It will not overwrite a link you pasted", desc: "A module with a link but no meeting behind it belongs to a Zoom meeting somebody made by hand, so it is skipped and shown as \"skip\". Replacing those needs the explicit tickbox, because anyone already holding one of those links would lose it. Fellowship 2 and Private: Nick are in exactly this state." },
      { title: "If the panel shows a warning instead", desc: "It names the fix in the sentence. \"Zoom is not configured\" means the three ZOOM_ variables are missing from the CRM project. \"Your Google connection predates calendar access\" means you need to disconnect and reconnect Google in Settings once, to grant the calendar scope that was added for this. Neither is something you can press through." },
      { title: "Who hosts the Zoom session", desc: "Meetings are created under the Career Accelerator Zoom account, so that account owns them, and whoever is set as SESSION_HOST_EMAIL is added as an alternative host so they can start and record the session. That person is also invited to the calendar event. Without it, only the Career Accelerator account can start the meeting." },
      { title: "Module kick-off emails", desc: "In Cohorts → a cohort → Schedule, each module row can send its kick-off (the week-ahead preamble). Set a date to auto-send at 9am ET, or press \"Send kick-off now\" to send today. The copy lives in Automation → Email Playbook as module-preamble-1…8. It confirms the exact recipient list before sending, and won't send the same module's batch twice.", tip: "Admin only" },
      { title: "Resend to one Fellow", desc: "If a send drops someone (an email provider rate-limits the batch), the sent row shows a \"Resend to one…\" dropdown. Pick that Fellow by name to re-send just to them — the rest of the cohort is not re-mailed." },
      { title: "Coaching notes on a Fellow", desc: "Cohorts → a cohort → Roster → \"Coaching notes\" next to the Fellow, which opens their page in the LMS. Notes are per Fellow, not per module, so a 1:1 that happens before their module opens still has somewhere to go. Each note takes what it was (1:1, check-in, email, note), WHEN IT HAPPENED rather than when you typed it, and a recording link (Fathom, Zoom, Drive) that stays clickable. The timeline sorts by when the conversation happened, so a write-up done two days late still sits in the right week.", tip: "Admin only" },
      { title: "Coaching notes are private", desc: "They are for you and the other coaches. The Fellow is never notified and never sees them. That is now true: a note used to raise a notification carrying its first 80 characters to the Fellow, under a box labelled \"private\". To deliberately send a Fellow a write-up, use the 1-on-1 session write-up, which is a separate action and links them to their 1-on-1 Sessions page.", tip: "Admin only" },
      { title: "The cohort board", desc: "The top of Cohorts is a board with four columns: Building, Preparing, Ready, Launched. Every cohort sits in the column its data puts it in, and the card shows the single most pressing thing rather than a progress bar. You cannot drag a card - a board you move by hand is right the day you set it up and wrong a week later, so cards move themselves as the work gets done. Click a card to see every step and where it stands; click a step to jump straight to the tab where you do it. Launched is the last column: a running cohort stays there, and the card keeps showing what needs you this week, like a session held with no recording posted.", tip: "Admin only" },
      { title: "Content versions", desc: "Content → a version is a named package of module content, and a cohort enrols into one. Many cohorts can share a version, so fixing a typo is one edit rather than one per cohort, and a cohort keeps the version it started on however much the next one is rewritten. Pick the version on the cohort's Setup tab when you launch. \"Latest code\" means what is deployed, which is how every cohort worked before versions existed.", tip: "Admin only" },
      { title: "Paths: private, university, and others", desc: "A path is a CHILD version, not a second copy. Give it a parent and it stores only the modules that genuinely differ, inheriting the rest, so a new path is a handful of rows instead of eight modules restated, and fixing something in the parent fixes it everywhere downstream. The path name is free text, so adding UNIVERSITY or an age-specific variant needs no code change.", tip: "Admin only" },
      { title: "Which content is live, and where it comes from", desc: "Open a version under Content and each module shows all five pieces as: this version, inherited from a parent, or from code. \"From code\" means nothing in the chain defines it and the LMS TypeScript is still in charge, so editing that file still works. Once a version defines a piece, editing the TypeScript does nothing for cohorts on that version, which is why the three states are labelled differently.", tip: "Admin only" },
      { title: "Different email copy for one cohort", desc: "Cohorts → that cohort → Emails. Every automated email uses the shared copy from Automation → Email Playbook; override one here and only that cohort gets the different version. Leave a box blank to keep the shared one, so changing just the subject still picks up later edits to the shared body. You can also switch an email on or off for one cohort without touching the shared toggle. Clearing both boxes and choosing \"Follow the shared setting\" puts the cohort back on the shared email.", tip: "Admin only" },
      { title: "Posting a deck and recording", desc: "After a session, open Cohorts → that cohort → Schedule → Edit on the module, and paste the slide deck and recording links under \"After the session\". They go straight into the LMS for that cohort only, so two cohorts covering the same module keep their own. Paste the normal Google share link — it is converted automatically so it plays inside the LMS instead of opening a sign-in page. Clear a box to remove it. The collapsed row shows \"Deck posted\" / \"Recording posted\" at a glance.", tip: "Admin only" },
    ],
  },
  {
    id: "booking-links",
    icon: Calendar,
    title: "Booking Links (1-on-1s & Office Hours)",
    color: "text-cyan-700 bg-cyan-50",
    items: [
      { title: "Where to set them", desc: "Settings → Profile → Booking Links. Two fields: your Calendly URL (coaching 1-on-1s — shows on the LMS 1-on-1 page) and your Office Hours URL (quick unstick sessions — shows on the LMS Office Hours page).", tip: "Per coach" },
      { title: "If students see no booking option", desc: "The LMS hides a booking lane when its link is empty — set both URLs here and the buttons appear immediately." },
      { title: "Your sessions at a glance", desc: "Booked 1-on-1s appear in the My 1-on-1s card on the CRM Home, with links to each student's call sheet." },
    ],
  },
  {
    id: "leads",
    icon: Users,
    title: "Contacts & Leads",
    color: "text-blue-600 bg-blue-50",
    items: [
      { title: "Add a lead", desc: "Click \"Add Lead\" in the header, or press N anywhere on the Contacts page to open the form instantly.", tip: "Shortcut: N" },
      { title: "Inline stage change", desc: "Click any stage badge in the table (or on a mobile card) to change the stage without opening the lead. Changes save immediately." },
      { title: "Lead scoring", desc: "Every lead gets an automatic score (0–100) based on stage, priority, deal value, and recent activity. Higher score = closer to enrolled." },
      { title: "Automatic owner", desc: "New leads arrive with an owner already set: applications and consultation bookings go to Dan, program-info and waitlist enquiries go to David. The lead's timeline records the routing, and Dan, Caleb and David all get the alert email whoever owns it. Setting an owner by hand from the Owner dropdown always overrides the routing." },
      { title: "Cold lead warning", desc: "A ⚠️ icon appears on any open deal not touched in 14+ days. People who graduated, withdrew, were declined or asked to keep in touch are never called stale." },
      { title: "Bulk actions", desc: "Check multiple leads then use the action bar to move stage, set priority, add a tag, or delete — all at once." },
      { title: "Saved views", desc: "Apply filters, then click \"Save view\" to pin that combo as a one-click chip above the table. Great for \"Hot Leads\" or \"This Week's Calls\"." },
      { title: "Duplicate detection", desc: "The system scans for leads with matching names or emails and shows an alert. Use the Merge button to combine duplicate records without losing history." },
      { title: "Recycle bin", desc: "Deleted leads go to the Recycle Bin (not permanent). Restore or permanently purge from the bin — only Admins can purge.", tip: "Admin only: purge" },
    ],
  },
  {
    id: "pipeline",
    icon: Kanban,
    title: "Pipeline",
    color: "text-indigo-600 bg-indigo-50",
    items: [
      { title: "Kanban board", desc: "Drag a lead card straight into another column: Waitlist → Lead → Consultation → Application → Interview → Offer, or off to Denied or Lost. The column lights up when it will accept the card. Each column shows its count and total deal value. On a phone, use the Move menu on the card instead — dragging needs a mouse." },
      { title: "Stage order", desc: "Stages represent your enrollment funnel. Moving a lead right means progress; moving left means re-engagement." },
      { title: "Source filter", desc: "Use the Source dropdown in the Pipeline toolbar to view only Event leads, Referral leads, LinkedIn leads, etc. — perfect for comparing which channel is moving fastest." },
      { title: "Color-coded source badges", desc: "Each lead card shows a colored badge for its acquisition channel: amber = Event, blue = Referral, indigo = LinkedIn. Spot the source at a glance without opening the lead." },
    ],
  },
  {
    id: "search",
    icon: Search,
    title: "Global Search",
    color: "text-slate-600 bg-slate-100",
    items: [
      { title: "⌘K search", desc: "Press ⌘K (Mac) or Ctrl+K (Windows), or click \"Find anything\" at the top of the menu. It finds people, organizations, deals, cohorts, pages, and how to do common things. Not sure what something is called? Type what you want to do, like \"recording\" or \"notes\"." },
      { title: "Inline filter search", desc: "Use the search bar on the Contacts page to filter the current list in real time." },
      { title: "Whose turn it is", desc: "Contacts sorts everyone by where things stand: Your turn (they wrote last), Waiting on them (we wrote last, no reply), In conversation, Gone quiet (30 days or more), and Nothing logged. It works this out from the emails, calls and notes on each record, so there is nothing to drag or update. LinkedIn messages count once they are logged as a note, for example by telling Claude." },
      { title: "Where did a page go?", desc: "The menu follows the work: what needs you, schools and partners, students, then course and email. Pipeline is now Applicants, with Leads as its List tab. Tasks is Follow-ups. Email Blast is Send an email. Automation is Automatic emails. Events, Sequences, Referrals and Promo codes are under Growth. Analytics, Support, Product requests and Team are under More." },
    ],
  },
  {
    id: "import",
    icon: Upload,
    title: "Import & Export",
    color: "text-emerald-600 bg-emerald-50",
    items: [
      { title: "CSV Import", desc: "Click \"Import CSV\" to bulk-upload leads. Map your columns (firstName, lastName, email, company, stage, etc.) in the preview step before committing." },
      { title: "CSV Export", desc: "Click \"Export CSV\" to download all visible leads (respects active filters). Use this for reporting or hand-offs.", tip: "Admin only" },
      { title: "Public intake API", desc: "POST to /api/intake to create leads from your website form automatically. Set INTAKE_API_KEY in Vercel env vars to secure it. New submissions trigger a Slack ping and a confirmation email to the prospect." },
    ],
  },
  {
    id: "email",
    icon: Zap,
    title: "Email Blast",
    color: "text-orange-600 bg-orange-50",
    items: [
      { title: "Send to a segment", desc: "Go to Email Blast, filter by stage/source/tags, write your subject and HTML body, then send to everyone matching. Requires Resend API key.", tip: "Admin only" },
      { title: "Open tracking", desc: "Every blast email includes an invisible tracking pixel. Open rates, per-email stats, and a 6-month trend chart are in Analytics → Email tab." },
    ],
  },
  {
    id: "sequences",
    icon: Mail,
    title: "Sequences",
    color: "text-violet-600 bg-violet-50",
    items: [
      { title: "Automated follow-ups", desc: "Build multi-step email sequences with day delays (e.g. Day 1, Day 3, Day 7). Enroll leads individually or in bulk." },
      { title: "Step types", desc: "Each step is an email with a subject, body, and delay. Steps send automatically via the daily cron at 8 AM UTC." },
      { title: "Unsubscribe handling", desc: "Leads marked Lost are automatically skipped by sequences." },
    ],
  },
  {
    id: "tasks",
    icon: CheckSquare,
    title: "Tasks",
    color: "text-teal-600 bg-teal-50",
    items: [
      { title: "Personal task list", desc: "Create tasks for yourself or assign to team members. Each task can link to a specific lead for context." },
      { title: "Due dates", desc: "Overdue tasks show a red indicator. Tasks due today, or up to a week late, are in the morning brief email of whoever they are assigned to. Later than that they wait on this page, with a reminder on Mondays, because a follow-up that old needs a new date or closing." },
    ],
  },
  {
    id: "analytics",
    icon: TrendingUp,
    title: "Analytics",
    color: "text-pink-600 bg-pink-50",
    items: [
      { title: "Funnel report", desc: "See how many leads are at each stage and how they convert. Spot where leads are stalling." },
      { title: "Source breakdown", desc: "Which channels (Website, Referral, LinkedIn, etc.) produce the most leads and the most enrollments." },
      { title: "Email open rates", desc: "Open rate, unique opens, 30-day snapshot, and 6-month bar chart — all in the Email tab." },
      { title: "Growth tab", desc: "The 📈 Growth tab compares all acquisition channels side-by-side: Events, Referrals, Promo Codes, and Website/Direct. Each channel card shows total leads, apply rate, and enroll rate. Sub-tabs break down individual event performance, referral leaderboard, and promo code conversion — the same view you'd find in Salesforce or HubSpot.", tip: "Admin only" },
      { title: "Events sub-tab", desc: "See every event ranked by enrollment efficiency: Registered → Attended → Applied → Enrolled with conversion percentages. Identify which dinners and webinars are your best pipeline sources." },
      { title: "Weekly leadership report", desc: "Every Monday at 8 AM UTC an automated digest email goes to all Admins. It covers new leads, enrollments, funnel health, and the top 5 leads to focus on that week." },
    ],
  },
  {
    id: "support",
    icon: LifeBuoy,
    title: "Support Tickets",
    color: "text-amber-600 bg-amber-50",
    items: [
      { title: "Student-submitted tickets", desc: "Students submit support requests from the LMS portal. They appear here in real time." },
      { title: "Reply & resolve", desc: "Reply directly from the ticket thread. Mark tickets resolved or reopen them. Replies send an email to the student." },
    ],
  },
  {
    id: "settings",
    icon: Settings,
    title: "Settings & Team",
    color: "text-slate-600 bg-slate-100",
    items: [
      { title: "Invite team members", desc: "Go to Settings → Team to invite someone by email. Choose their CRM role: Admin (full access) or Member (read + create, no bulk delete or export).", tip: "Admin only" },
      { title: "Slack integration", desc: "Paste your Slack incoming webhook URL in Settings → Integrations. New leads, enrollments, and cold-lead alerts will ping your channel." },
      { title: "Email from address", desc: "Set RESEND_FROM_EMAIL in Vercel env vars to use your own verified domain (e.g. team@yourcompany.com) instead of the default sender." },
      { title: "Email to CRM (the Cc address)", desc: "Settings → Integrations shows an address you can Cc or forward to. Anything sent there is matched to a lead by every address on the From, To and Cc lines (and, on a forward, by the addresses inside the forwarded block) and filed on that lead's timeline. It captures replies from a Fellow, parent or partner, which the Gmail sync cannot see. Forwarding something that matches no lead raises a notification rather than disappearing." },
      { title: "Gmail connection health", desc: "The Gmail card reports the last sync's outcome, not just whether a token is stored. \"Not syncing\" means Google has revoked the connection or no sync has succeeded in two days — press Reconnect. The green badge only appears when email is actually being logged." },
      { title: "Connecting more than one mailbox", desc: "Settings → Integrations → Gmail → Add another mailbox, then sign in with the other Google account. Useful if you still send from an older address: each mailbox syncs separately with its own status and its own Sync button, so one going stale never hides the other. The first mailbox you connect is also the account calendar invites are created from, and if you disconnect it another takes over automatically." },
      { title: "Gmail failure alerts", desc: "You no longer have to open Settings to find out the sync broke. A failed run, a connection that has not synced in three days, or the sync job not running at all each raise a CRM notification and a Slack message — once per outage, not daily. Set the Slack webhook in Settings → Integrations to get the Slack half; the bell works either way." },
    ],
  },
  {
    id: "access",
    icon: Shield,
    title: "Roles & Permissions",
    color: "text-red-600 bg-red-50",
    items: [
      { title: "Admin", desc: "Full access: invite users, delete leads, export CSV, send blasts, purge recycle bin, and manage all settings." },
      { title: "Member", desc: "Can view, create, and update leads. Cannot delete, export, blast email, or manage team members." },
      { title: "Existing users", desc: "All users created before roles were added default to Admin so nothing breaks. Only newly invited Members are restricted." },
    ],
  },
  {
    id: "intake",
    icon: Globe,
    title: "Public Intake Form",
    color: "text-cyan-600 bg-cyan-50",
    items: [
      { title: "Endpoint", desc: "POST /api/intake — accepts firstName, lastName, email, phone, company, jobTitle, linkedinUrl, source, notes, tags." },
      { title: "Auto-enrichment", desc: "If no company is provided, the system attempts to infer it from the email domain." },
      { title: "Deduplication", desc: "Submitting the same email twice won't create a duplicate — it logs a note on the existing lead instead." },
      { title: "Side effects", desc: "On a new lead: sends a confirmation email to the prospect and a Slack ping to your team (if configured). Both are non-fatal — a failure won't break the submission." },
    ],
  },
  {
    id: "events",
    icon: Calendar,
    title: "Events",
    color: "text-indigo-600 bg-indigo-50",
    items: [
      { title: "Events dashboard", desc: "Growth → Events is your Events home page — shows KPI cards (Total Registered, Attendance Rate, Applied, Enrolled), upcoming events list with inline copy-link and manage buttons, an aggregate registration pipeline funnel with conversion rates, and a past-events log. It's your single glance to see everything in motion." },
      { title: "Create an event", desc: "Go to Growth → Events → New event. Choose In-Person or Zoom, fill in the title, slug, date/time, and optional speaker info. The public registration page lives at crm.vantagecareer.co/public/events/your-slug.", tip: "Admin only: create/edit/delete" },
      { title: "In-Person vs. Zoom", desc: "In-Person events show venue name + address. Zoom events show 'Join link sent in confirmation email' on the public page — the actual link is only revealed after registration." },
      { title: "Speaker card", desc: "Add a speaker name, title, bio, and headshot URL to display a speaker card on the public event page. Great for Dan speaking at dinners or webinars." },
      { title: "Parent / Student toggle", desc: "The registration form has a Student / Parent toggle. Parents are tracked separately in the registrant list — open any event to see the Parents and Students tabs and a breakdown count." },
      { title: "Lead capture", desc: "Every new registrant is automatically added to the CRM as a lead (source: EVENT). If the email already exists, a note is logged on the existing lead instead. leadId links the registration to the lead for funnel tracking." },
      { title: "UTM capture", desc: "UTM parameters (utm_source, utm_medium, utm_campaign) are captured from the registration page URL and stored on both the EventRegistration and the Lead. Use tagged links to track which ad or email drove attendance." },
      { title: "Funnel analytics", desc: "Each event card shows a live funnel: Registered → Attended → Applied → Enrolled with conversion percentages. Open the event detail page for a full funnel panel with attendance %, apply rate, and enroll rate." },
      { title: "Post-create success screen", desc: "After saving a new event, you land on a 'Your event is live!' screen with the shareable registration link front and center. Click 'Show QR code for printing' to get a scannable QR code — perfect for placing at a dinner table so guests can register on the spot.", tip: "Print the QR at the event" },
      { title: "Bulk attendance marking", desc: "On the event detail page, the registrant table has a 'Mark all attended' button. Use it after the dinner is over to check everyone in at once. You can still toggle individuals on or off row-by-row." },
      { title: "Auto-enroll in sequence", desc: "The 'Auto-Enroll in Sequence' panel on the event detail page lets you pick any email sequence and enroll all attendees (or all registrants) in one click. Leads already in the sequence are skipped. This closes the loop from event → follow-up without manual work." },
      { title: "Reminder emails", desc: "From the event detail page, click Send on any of the three reminder cards: 7-Day Reminder, 24-Hour Reminder, or Post-Event Follow-Up. Reminders are also sent automatically by the daily cron (7d and 24h). Post-event emails go only to attendees." },
      { title: "Confirmation email + calendar", desc: "Every registrant gets an automatic confirmation email with event details and a .ics calendar file attached — works with Google Calendar, Apple Calendar, and Outlook." },
      { title: "Capacity", desc: "Set a max capacity to cap registrations. The form blocks new sign-ups when full." },
      { title: "View page / share", desc: "Click the external link icon on any event card to open the public registration page. Click the copy icon to copy the link directly to clipboard." },
      { title: "Activate / deactivate", desc: "Toggle an event inactive to hide it from the public page without deleting. Registrations already collected are preserved." },
    ],
  },
  {
    id: "referrals",
    icon: Share2,
    title: "Student Referrals",
    color: "text-orange-600 bg-orange-50",
    items: [
      { title: "How it works", desc: "Each student has a unique referral link (e.g. ?ref=ABCD1234). When someone applies using that link, the lead is tagged with the student's referral code and the referral is tracked here.", tip: "Admin only: view leaderboard" },
      { title: "Where students find their link", desc: "Students copy their link from LMS → Settings → Refer a Classmate. The code is generated automatically the first time they visit that page." },
      { title: "Referrals leaderboard", desc: "Go to Growth → Referrals to see a ranked table of all students who have referred applicants — plus how many have converted to enrolled. The Analytics → Growth tab shows referral conversion rate vs. other channels.", tip: "Admin only" },
      { title: "Seeing it on a lead", desc: "Open any lead and look for the 'Referred By' badge above the UTM section. The badge shows the student's referral code. Leads without a referral won't show the section." },
      { title: "Unknown student codes", desc: "If a code appears on a lead but has no student attached, it means the code was shared before that student's account was fully created, or the account was deleted. The referral is still recorded." },
    ],
  },
  {
    id: "promo-codes",
    icon: Tag,
    title: "Promo Codes",
    color: "text-teal-600 bg-teal-50",
    items: [
      { title: "What promo codes do", desc: "Codes let you track applicants from specific campaigns, partners, or events — and optionally attach a discount percentage. When a code is applied, it shows on the lead detail page in the CRM.", tip: "Admin only" },
      { title: "Create a code", desc: "Go to Admin → Promo Codes → New Code. Enter the code (auto-uppercased), an optional internal label, discount %, max uses, and expiry date. Most fields are optional — a code with no discount is useful for tracking only.", tip: "Admin only" },
      { title: "Share a code", desc: "Click the copy icon next to any code to get the pre-filled landing page URL (e.g. ?promo=EARLYBIRD). Share that link in an email, social post, or partner page — the code is captured automatically when someone applies.", tip: "Admin only" },
      { title: "Activate / deactivate", desc: "Toggle a code on or off at any time. Deactivated codes still show on leads that used them, but new intake submissions won't increment the usage count.", tip: "Admin only" },
      { title: "Usage tracking", desc: "The Uses column shows how many times a code has been used vs. its max (if set). When max is hit, the code is automatically treated as inactive — no further increments.", tip: "Admin only" },
      { title: "Seeing it on a lead", desc: "Open any lead and look for the Promo Code badge above the UTM section. Leads without a code won't show the section at all." },
    ],
  },
  {
    id: "outcomes",
    icon: Trophy,
    title: "Outcomes & Proof",
    color: "text-yellow-600 bg-yellow-50",
    items: [
      { title: "Two tabs, one question", desc: "Placements is the hard result: where a student landed, in what role, for what money. Proof is what they said about the program in their own words. Marketing needs both for the same story, so they sit on one page.", tip: "Admin only" },
      { title: "What Placements tracks", desc: "Results for every enrolled and graduated student, including the founding cohort, who never had LMS accounts: outcome status, company, role, salary, start date and cohort. Filter by cohort to compare results across program generations." },
      { title: "Outcome statuses", desc: "Students move through statuses: Pending → Still Searching → Placed, or Not Looking. A Placed outcome records company, role, salary and start date. Open any row and press \"Log outcome\" in the Outcome box on their page. No LMS account is needed." },
      { title: "Where the quotes come from", desc: "The Module 8 finale survey already asks every Fellow for the one sentence they would use on a friend on the fence, what they would tell a parent, their before-and-after, and the caveat they would whisper. Those answers sit in the LMS. Press \"Gather from finale surveys\" on the Proof tab to pull them in. Nothing is sent to anyone and nothing is published." },
      { title: "Gathering is safe to repeat", desc: "Each quote is matched to the exact survey answer it came from, so running it again only adds what is new. Approvals, trims and \"in use\" notes are never overwritten. Press it whenever a Fellow finishes Module 8." },
      { title: "The two gates", desc: "A quote can only be used publicly when both are true: Dan has approved the wording, and the Fellow has given permission. The coloured bar on every card names whichever one is still open, so nobody has to remember which they checked." },
      { title: "Recording a release", desc: "Press \"Record release\" on a quote to log what that Fellow agreed to: Granted, Declined or Asked-and-waiting, plus what specifically they cleared. Use my name, quote me anonymously, name where I landed and use my photo are separate permissions because they are separate questions. The date is stamped automatically and cannot be edited by hand." },
      { title: "Why permission is asked separately", desc: "Every finale answer in the database was given to a coaching survey, not to marketing. Nobody agreed to be quoted publicly by filling it in. Treat a blank release as a no, and ask before anything runs." },
      { title: "Trimming a quote", desc: "\"Trim for use\" saves a shortened version for marketing. The Fellow's original words are kept alongside it and shown under \"Their words as submitted\", so a trim can always be checked against what they actually wrote." },
      { title: "Handing quotes to marketing", desc: "\"Copy all cleared\" copies every quote in the current view that has passed both gates, with the right attribution applied: their name if they cleared it, \"a Vantage Career Fellow\" if they only cleared an anonymous quote, and where they landed only if they cleared that too." },
      { title: "What is never in here", desc: "Weekly check-ins, 1:1 pulses, coaching notes, intervention flags and 360 responses are private to the student and their coaches, and are deliberately not a source for this page. The sources are an allowlist, not a sweep of all feedback." },
      { title: "Adding one by hand", desc: "Quotes that arrive in a Slack message or get said on a call can be added against a lead. They start in Needs review like every other quote: typing it in is not the same as Dan clearing it." },
    ],
  },
  {
    id: "issues",
    icon: AlertCircle,
    title: "Issues",
    color: "text-red-600 bg-red-50",
    items: [
      { title: "What the task board is", desc: "Everything the team has committed to build or chase, in one place — work that comes out of calls, not student support tickets (those are in Support Tickets). Every card carries a category: LMS Build, CRM Build, Content, Marketing, Sales, Partnerships, Legal & Finance, Student Success or Ops.", tip: "Admin only" },
      { title: "Adding a task", desc: "Use New Task, or the quick-add box at the bottom of the Backlog column. Set a category, a priority, who owns it and when it is needed by." },
      { title: "Moving a task", desc: "Drag the card into the next column: Backlog → To Do → In Progress → Done. The column lights up when it will take the card, and the move saves on drop — if the save fails the card goes back where it was. The Move menu on the card does the same thing, and is the way to do it on a phone. Done collapses by default; click the column header to open it." },
      { title: "Closing a task out", desc: "Write what you actually did in the \"What we did\" box, then press Save & close out. It marks the task Done and drops a notification in the CRM for everyone on Keep informed, with the solution in it, so nobody has to be told by hand. No email — this is a tool you are in every day. The note stays on the card, which is what you want weeks later when the same question comes back. Closing without a note is still possible by dragging the card — nobody is notified in that case." },
      { title: "Owners and who to tell", desc: "Assign a task to any Admin. Assigned tasks show on that person's Home dashboard. 'Keep informed' records who else is waiting on it — it is a note to yourself about who to tell, not an automatic notification." },
    ],
  },
  {
    id: "automation",
    icon: Bot,
    title: "Automation Rules",
    color: "text-purple-600 bg-purple-50",
    items: [
      { title: "What automation rules do", desc: "Automation rules are background jobs that trigger on CRM events (like a lead moving to Applied) or run on a daily cron. They remove the most repetitive manual tasks.", tip: "Admin only" },
      { title: "Accessing rules", desc: "Go to Admin → Automation. Rules are pre-built and listed with an on/off toggle — flip the toggle to pause any rule without losing its config. Changes take effect immediately." },
      { title: "Rule triggers", desc: "Stage-change rules fire the moment a lead is updated (e.g. 'Move to Enrolled → send welcome email'). Cron rules fire on their daily schedules — see the Automated Jobs section below for exact times." },
      { title: "Outbound webhooks", desc: "The Webhooks section lets you register any HTTPS endpoint to receive a POST payload when CRM events happen — new lead, stage change, enrollment. Use this to connect the CRM to Zapier, Make, or your own backend." },
      { title: "Webhook payload", desc: "Each webhook POST sends { event, timestamp, data } with the full lead or enrollment object in data. Verify the X-CRM-Secret header against your secret to confirm the source." },
    ],
  },
  {
    id: "ignition",
    icon: Receipt,
    title: "Ignition (Agreements & Tuition)",
    color: "text-emerald-700 bg-emerald-50",
    items: [
      { title: "What Ignition handles", desc: "Enrollment agreements and tuition. A Fellow opens one Ignition proposal, reads the scope and terms, signs, and enters a payment method in the same flow. Ignition then raises the invoice, collects instalments from the saved method, and pushes all of it to QuickBooks.", tip: "Admin only" },
      { title: "What reaches the CRM", desc: "Two facts, and only two: they signed, and they paid. Ignition owns the agreement and the money, QuickBooks owns the books, the CRM owns the pipeline. Nothing else crosses the line — and the CRM never writes to QuickBooks." },
      { title: "What it changes on a lead", desc: "Proposal sent → stage Offer Sent. Signed → stage Enrolled, deal value set to the accepted total, lead type Student. Marked lost → stage Lost with the reason on the timeline. Invoice paid → a payment row, and payment status recalculated from what has actually been collected." },
      { title: "Setting up the Zaps", desc: "In Zapier: trigger on an Ignition proposal event, then a Webhooks by Zapier POST to /api/public/ignition-event?key=<INTERNAL_API_SECRET> with JSON fields: event (proposal.sent / proposal.accepted / proposal.lost), email, name, amount, proposal_slug. Zapier exposes proposal triggers only — invoice and payment events arrive once Ignition's own webhook is connected.", tip: "Admin only" },
      { title: "Admitting a Fellow hands off to Ignition", desc: "Moving a lead to Admitted fires the lead.admitted webhook — point a Zap at it to create their Ignition client, mapping leadId into the client's external reference. It also raises a task, \"Send the Ignition proposal\", on the lead owner. The handoff stops there deliberately: sending a tuition agreement and a request for payment details is not something a drag on the pipeline board should do by itself." },
      { title: "Unmatched clients", desc: "If someone signs and no CRM lead matches their email, the lead is created rather than dropped, tagged ignition-unmatched, assigned to Dan, and pushed to the notification bell. Check those for duplicates of an existing record." },
      { title: "Payments can't double-count", desc: "Each payment row is keyed to its Ignition invoice, so the same event delivered twice updates the row instead of collecting the money again. Rows synced from Ignition are marked Ignition in the payment panel and carry exact cents; hand-entered rows stay whole dollars." },
      { title: "What it deliberately leaves alone", desc: "Lost category stays a human call — the charts count a fixed list, and no Ignition field maps onto it cleanly. Scholarship and Paid Partner are decisions, not sums, so no webhook overwrites them. A Fellow who has already signed is never moved backwards by a late event." },
    ],
  },
  {
    id: "partnerships-deals",
    icon: Briefcase,
    title: "Partnerships — Deals",
    color: "text-teal-700 bg-teal-50",
    items: [
      { title: "What Deals tracks", desc: "Deals are partnership opportunities — university relationships, corporate sponsors, co-marketing agreements. Each deal has a stage, value, and contact. It's a lightweight CRM within the CRM for B2B.", tip: "Admin only" },
      { title: "Deal stages", desc: "Stages mirror the lead pipeline: Prospect → Outreach → Proposal → Negotiation → Closed Won / Closed Lost. Move a deal by editing it and changing the stage." },
      { title: "Creating a deal", desc: "Go to Partnerships → Deals → New Deal. Set a title, partner company, deal value, expected close date, and link to a partnership contact." },
      { title: "Deal notes & activity", desc: "Add notes to a deal after every touchpoint — a call, email, or meeting. Notes timestamp automatically and form a running log." },
    ],
  },
  {
    id: "partnerships-contacts",
    icon: Building2,
    title: "Partnerships — Contacts",
    color: "text-teal-700 bg-teal-50",
    items: [
      { title: "What Partnership Contacts are", desc: "Partnership contacts are external people at universities, companies, or organizations — not students or leads. They're linked to Deals to track who you're working with at each partner org.", tip: "Admin only" },
      { title: "Creating a contact", desc: "Go to Partnerships → Contacts → New Contact. Add their name, title, org, email, phone, and LinkedIn URL. You can link them to any Deal from the contact detail page." },
      { title: "Linked deals", desc: "Each contact shows which deals they're tied to. Open a contact to see the full list and navigate directly to any linked deal." },
      { title: "Notes", desc: "Add contact-level notes for relationship context that doesn't belong on a specific deal — like their communication style or org role." },
    ],
  },
  {
    id: "shortcuts",
    icon: Keyboard,
    title: "Keyboard Shortcuts",
    color: "text-slate-600 bg-slate-100",
    items: [
      { title: "N", desc: "Open the Add Lead form (from the Contacts page, when not focused on an input)." },
      { title: "⌘K / Ctrl+K", desc: "Open global search from anywhere in the CRM." },
      { title: "Esc", desc: "Close any open modal or dialog." },
    ],
  },
  {
    id: "cron",
    icon: Clock,
    title: "Automated Jobs",
    color: "text-slate-600 bg-slate-100",
    items: [
      { title: "Daily sequences", desc: "Runs at 1 PM UTC — sends the next pending email in each active sequence enrollment." },
      { title: "Daily notifications", desc: "Runs at 12 PM UTC — checks for overdue tasks, cold leads and stale offers. Overdue tasks are one line in the bell that stays current, not a new alert each day." },
      { title: "Event reminders", desc: "Runs at 2 PM UTC daily — finds events 7 days out (sends 7-day reminder) and events 24 hours out (sends 24-hour reminder). Each reminder is sent once and flagged so it doesn't duplicate. Requires CRON_SECRET env var on Vercel.", tip: "Vercel cron" },
      { title: "Weekly report", desc: "Runs Monday at 8 AM UTC — sends the leadership digest to all Admins via email." },
      { title: "Gmail sync", desc: "Runs at 9 AM UTC — reads each connected admin's SENT mail and files anything addressed to a lead onto that lead's timeline. It does not see replies; use the Cc address for those. If it fails, the Settings card says \"Not syncing\" instead of showing a green badge." },
    ],
  },
];

export default function HelpPage() {
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState<Set<string>>(new Set(sections.map(s => s.id)));

  const q = search.toLowerCase().trim();
  const filtered = sections
    .map(s => ({
      ...s,
      items: q
        ? s.items.filter(i => i.title.toLowerCase().includes(q) || i.desc.toLowerCase().includes(q))
        : s.items,
    }))
    .filter(s => !q || s.items.length > 0 || s.title.toLowerCase().includes(q));

  function toggle(id: string) {
    setExpanded(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  return (
    <div className="p-6 max-w-3xl mx-auto">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-slate-900">Help & Features</h1>
        <p className="text-sm text-slate-500 mt-1">Everything you can do in the Vantage Career Accelerator CRM.</p>
      </div>

      {/* Search */}
      <div className="relative mb-6">
        <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Search features…"
          className="w-full pl-10 pr-4 py-2.5 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      </div>

      {/* Sections */}
      <div className="space-y-3">
        {filtered.map(section => {
          const Icon = section.icon;
          const open = expanded.has(section.id);
          return (
            <div key={section.id} className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
              <button
                onClick={() => toggle(section.id)}
                className="w-full flex items-center gap-3 px-5 py-4 hover:bg-slate-50 transition text-left"
              >
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${section.color}`}>
                  <Icon size={15} />
                </div>
                <span className="font-semibold text-slate-900 flex-1">{section.title}</span>
                <span className="text-xs text-slate-400 mr-2">{section.items.length} feature{section.items.length !== 1 ? "s" : ""}</span>
                {open ? <ChevronUp size={15} className="text-slate-400" /> : <ChevronDown size={15} className="text-slate-400" />}
              </button>

              {open && (
                <div className="border-t border-slate-100 divide-y divide-slate-50">
                  {section.items.map((item, i) => (
                    <div key={i} className="px-5 py-3.5 flex items-start gap-3">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-slate-800">{item.title}</p>
                        <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">{item.desc}</p>
                      </div>
                      {item.tip && (
                        <span className="shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 mt-0.5">
                          {item.tip}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}

        {filtered.length === 0 && (
          <div className="text-center py-16 text-slate-400 text-sm">
            No features match &ldquo;{search}&rdquo;
          </div>
        )}
      </div>

      <p className="text-center text-xs text-slate-300 mt-10">Vantage Career Accelerator CRM · Built for your team</p>
    </div>
  );
}
