/**
 * Reading one connected mailbox and filing what it finds onto lead timelines.
 *
 * This lived twice, once in the daily cron and once behind the Sync Now
 * button, as two near-identical copies. They had already drifted: the cron
 * recorded a failure reason and the manual route did not. One copy now, so a
 * fix to how a sync behaves is a fix to both.
 *
 * A sync reads SENT mail only. Replies from a Fellow, a parent or a partner
 * have never been visible to it; that is what the Cc address is for.
 */
import { CHASEABLE } from "@/lib/chaseable";
import { NON_PARTICIPANT_TYPES } from "@/components/crm/constants";
import { prisma } from "@/lib/prisma";
import { alertGmailBroken } from "@/lib/gmail-health";

const CLIENT_ID     = process.env.GOOGLE_CLIENT_ID     ?? "";
const CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET ?? "";

/** How far back a brand new connection looks on its first run. */
const FIRST_RUN_DAYS = 30;

export interface SyncableAccount {
  id: string;
  userId: string;
  email: string;
  refreshToken: string;
  syncedAt: Date | null;
  isPrimary: boolean;
}

export interface SyncResult {
  mailbox: string;
  synced: number;
  skipped: number;
  error?: string;
}

async function getAccessToken(refreshToken: string): Promise<string | null> {
  try {
    const res = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id:     CLIENT_ID,
        client_secret: CLIENT_SECRET,
        refresh_token: refreshToken,
        grant_type:    "refresh_token",
      }),
    });
    const data = await res.json() as { access_token?: string };
    return data.access_token ?? null;
  } catch {
    return null;
  }
}

function decodeBase64(str: string) {
  return Buffer.from(str.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf-8");
}

function getHeader(headers: { name: string; value: string }[], name: string) {
  return headers.find(h => h.name.toLowerCase() === name.toLowerCase())?.value ?? "";
}

interface GmailPayload {
  mimeType?: string;
  body?:     { data?: string };
  parts?:    GmailPayload[];
  headers?:  { name: string; value: string }[];
}

interface GmailMessage {
  id:      string;
  payload: GmailPayload;
}

function extractBody(payload: GmailPayload): string {
  if (payload.mimeType === "text/plain" && payload.body?.data) {
    return decodeBase64(payload.body.data);
  }
  for (const part of payload.parts ?? []) {
    const text = extractBody(part);
    if (text) return text;
  }
  return "";
}

/**
 * Write the outcome of a run to the mailbox, and to the user row when this is
 * their primary.
 *
 * The User columns are not dead: session provisioning reads
 * `gmailRefreshToken` to create calendar events as that person. Mirroring the
 * primary's state keeps that path working exactly as it did, so adding a
 * second mailbox changes nothing about the calendar.
 */
async function recordOutcome(
  account: SyncableAccount,
  data: { syncedAt?: Date; syncError: string | null },
): Promise<void> {
  await prisma.gmailAccount.update({
    where: { id: account.id },
    data:  { ...(data.syncedAt ? { syncedAt: data.syncedAt } : {}), syncError: data.syncError },
  }).catch(() => {});

  if (!account.isPrimary) return;
  await prisma.user.update({
    where: { id: account.userId },
    data:  {
      ...(data.syncedAt ? { gmailSyncedAt: data.syncedAt } : {}),
      gmailSyncError: data.syncError,
    },
  }).catch(() => {});
}

/**
 * Sync one mailbox.
 *
 * `leads` is passed in rather than loaded here so a run over several mailboxes
 * reads the lead table once.
 */
export async function syncGmailAccount(
  account: SyncableAccount,
  leads: { id: string; email: string }[],
): Promise<SyncResult> {
  const accessToken = await getAccessToken(account.refreshToken);
  if (!accessToken) {
    // Recorded, not swallowed. This is the failure that ran silently from
    // September 2026: it returned without touching any row, so the timestamp
    // froze, Settings kept showing a green badge, and nothing was logged for
    // two months.
    await recordOutcome(account, { syncError: "token_refresh_failed" });
    await alertGmailBroken({
      email: account.email,
      gmailSyncError: "token_refresh_failed",
      gmailSyncedAt: account.syncedAt,
    });
    return { mailbox: account.email, synced: 0, skipped: 0, error: "token_refresh_failed" };
  }

  const syncStart = new Date();
  const after = account.syncedAt
    ? Math.floor(account.syncedAt.getTime() / 1000)
    : Math.floor((Date.now() - FIRST_RUN_DAYS * 86400000) / 1000);

  const query = encodeURIComponent(`in:sent after:${after}`);
  const listRes = await fetch(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages?q=${query}&maxResults=100`,
    { headers: { Authorization: `Bearer ${accessToken}` } },
  );

  if (!listRes.ok) {
    const code = `gmail_list_failed_${listRes.status}`;
    await recordOutcome(account, { syncedAt: syncStart, syncError: code });
    await alertGmailBroken({
      email: account.email, gmailSyncError: code, gmailSyncedAt: account.syncedAt,
    });
    return { mailbox: account.email, synced: 0, skipped: 0, error: code };
  }

  // Before the early return below: a day with nothing sent can still have replies.
  const replies = await repliesOn() ? await runReplies(account, accessToken, after) : 0;

  const listData = await listRes.json() as { messages?: { id: string }[] };
  const messageIds = listData.messages ?? [];

  if (messageIds.length === 0) {
    await recordOutcome(account, { syncedAt: syncStart, syncError: null });
    return { mailbox: account.email, synced: replies, skipped: 0 };
  }

  const emailToLeadId = new Map(leads.map(l => [l.email.toLowerCase(), l.id]));
  let synced = replies;
  let skipped = 0;

  for (const { id: msgId } of messageIds) {
    try {
      const msgRes = await fetch(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${msgId}?format=full`,
        { headers: { Authorization: `Bearer ${accessToken}` } },
      );
      if (!msgRes.ok) { skipped++; continue; }

      const msg = await msgRes.json() as GmailMessage;
      const headers = msg.payload.headers ?? [];
      const to      = getHeader(headers, "To");
      const subject = getHeader(headers, "Subject");
      const dateStr = getHeader(headers, "Date");
      const sentAt  = dateStr ? new Date(dateStr) : new Date();

      const toEmails = to
        .split(/[,;]/)
        .map(s => {
          const match = s.match(/<([^>]+)>/);
          return (match ? match[1] : s).trim().toLowerCase();
        })
        .filter(Boolean);

      for (const recipientEmail of toEmails) {
        const leadId = emailToLeadId.get(recipientEmail);
        if (!leadId) continue;

        // Gmail message ids are per mailbox, so two connected mailboxes cannot
        // collide here even on the same conversation.
        const exists = await prisma.leadActivity.findFirst({
          where: { leadId, source: "GMAIL_SYNC", metadata: { contains: msgId } },
          select: { id: true },
        });
        if (exists) { skipped++; continue; }

        const bodyText = extractBody(msg.payload);
        await prisma.leadActivity.create({
          data: {
            leadId,
            type:      "EMAIL",
            subject:   subject || "(no subject)",
            emailTo:   recipientEmail,
            content:   bodyText.slice(0, 4000),
            source:    "GMAIL_SYNC",
            createdBy: account.userId,
            // `mailbox` so a timeline can say which of someone's addresses an
            // email was sent from, now that a person can have more than one.
            metadata:  JSON.stringify({ gmailMessageId: msgId, mailbox: account.email }),
            createdAt: sentAt,
          },
        });
        synced++;
      }
    } catch {
      skipped++;
    }
  }

  // Cleared, so a connection that recovers stops being reported as broken.
  await recordOutcome(account, { syncedAt: syncStart, syncError: null });
  return { mailbox: account.email, synced, skipped };
}

/**
 * REPLIES.
 *
 * The sync only ever read "in:sent", so the CRM knew every email we wrote and
 * not one that came back. "No reply from Dean Strawser?" had to be checked by
 * hand, thirteen times over.
 *
 * It reads other people's mail to a teammate, so it is off until the team
 * agrees (AppSetting "gmail.sync-replies" = "true"), and it is narrow by
 * construction: Gmail is asked for mail FROM named partner contacts and open
 * applicants, so nothing else in the inbox is ever fetched. Enrolled Fellows
 * are left out on purpose; what they write to their coach is not CRM data.
 */
export const REPLIES_KEY = "gmail.sync-replies";
const SENDERS_PER_QUERY = 25;

async function repliesOn(): Promise<boolean> {
  return (await prisma.appSetting.findUnique({ where: { key: REPLIES_KEY } }))?.value === "true";
}

/**
 * A mailbox's first reply run looks back sixty days, so whoever has already
 * written back is not shown as silent. After that it follows the sync.
 */
const FIRST_REPLY_DAYS = 60;
async function runReplies(account: SyncableAccount, accessToken: string, after: number): Promise<number> {
  const key = `${REPLIES_KEY}.started.${account.id}`;
  const started = await prisma.appSetting.findUnique({ where: { key } });
  const from = started ? after : Math.min(after, Math.floor((Date.now() - FIRST_REPLY_DAYS * 86_400_000) / 1000));
  const { added, ok } = await syncReplies(account, accessToken, from);
  // Only once it has worked, or a failed first run would lose the sixty days.
  // Running it twice is harmless: each message is stored once.
  if (ok && !started) await prisma.appSetting.create({ data: { key, value: new Date().toISOString() } }).catch(() => {});
  return added;
}

export async function syncReplies(account: SyncableAccount, accessToken: string, after: number): Promise<{ added: number; ok: boolean }> {
  const people = await prisma.lead.findMany({
    where: { deletedAt: null, OR: [{ leadType: { in: Array.from(NON_PARTICIPANT_TYPES) } }, CHASEABLE] },
    select: { id: true, email: true },
  });
  // A malformed address would widen the search rather than narrow it.
  const byEmail = new Map(people.map(p => [p.email.trim().toLowerCase(), p.id] as const).filter(([e]) => /^[^\s@"(){}]+@[^\s@"(){}]+\.[^\s@"(){}]+$/.test(e)));
  const senders = Array.from(byEmail.keys());
  let added = 0;
  let ok = true;

  for (let i = 0; i < senders.length; i += SENDERS_PER_QUERY) {
    const from = senders.slice(i, i + SENDERS_PER_QUERY).join(" OR ");
    const q = encodeURIComponent(`from:(${from}) -in:sent -in:drafts -in:spam -in:trash after:${after}`);
    const headers = { Authorization: `Bearer ${accessToken}` };
    try {
      const list = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages?q=${q}&maxResults=100`, { headers });
      if (!list.ok) { console.error("[gmail-replies] list failed", account.email, list.status); ok = false; continue; }
      for (const { id } of ((await list.json()) as { messages?: { id: string }[] }).messages ?? []) {
        const res = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages/${id}?format=full`, { headers });
        if (!res.ok) { ok = false; continue; }
        const msg = await res.json() as GmailMessage;
        const h = msg.payload.headers ?? [];
        const raw = getHeader(h, "From");
        const sender = (raw.match(/<([^>]+)>/)?.[1] ?? raw).trim().toLowerCase();
        // Gmail's from: also matches display names. Only the real address counts.
        const leadId = byEmail.get(sender);
        if (!leadId) continue;
        const subject = getHeader(h, "Subject") || "(no subject)";
        const at = new Date(getHeader(h, "Date") || Date.now());
        // The same reply can reach two connected mailboxes, or the Cc address.
        const seen = await prisma.leadActivity.findFirst({
          where: { leadId, type: "EMAIL", OR: [
            { metadata: { contains: id } },
            { subject, createdAt: { gte: new Date(at.getTime() - 600_000), lte: new Date(at.getTime() + 600_000) }, metadata: { contains: "INBOUND" } },
          ] },
          select: { id: true },
        });
        if (seen) continue;
        await prisma.leadActivity.create({
          data: {
            leadId, type: "EMAIL", subject, emailTo: account.email, content: extractBody(msg.payload).slice(0, 4000),
            source: "GMAIL_SYNC", createdAt: at,
            metadata: JSON.stringify({ gmailMessageId: id, mailbox: account.email, direction: "INBOUND", from: sender }),
          },
        });
        added++;
      }
    } catch (e) { ok = false; console.error("[gmail-replies]", account.email, e); }
  }
  return { added, ok };
}

/** Every mailbox belonging to CRM admins, or to one person when given an id. */
export async function syncableAccounts(userId?: string): Promise<SyncableAccount[]> {
  return prisma.gmailAccount.findMany({
    where: userId ? { userId } : { user: { crmRole: "ADMIN" } },
    select: { id: true, userId: true, email: true, refreshToken: true, syncedAt: true, isPrimary: true },
    orderBy: [{ isPrimary: "desc" }, { email: "asc" }],
  });
}

/** Run every given mailbox in turn, reading the lead table once. */
export async function syncAccounts(accounts: SyncableAccount[]): Promise<SyncResult[]> {
  if (accounts.length === 0) return [];
  const leads = await prisma.lead.findMany({ select: { id: true, email: true } });
  const results: SyncResult[] = [];
  for (const account of accounts) {
    results.push(await syncGmailAccount(account, leads));
  }
  return results;
}

/**
 * Hand the primary role, and the calendar credential, to another mailbox.
 *
 * Session provisioning reads User.gmailRefreshToken to create calendar events
 * as this person. Deleting the primary without this would leave those columns
 * pointing at a token that no longer exists, and the next provisioning run
 * would fail with nothing on screen to explain why.
 *
 * Oldest remaining mailbox wins, which is the one most likely to be the
 * long-standing work account rather than something just added.
 */
export async function promotePrimary(userId: string): Promise<void> {
  const next = await prisma.gmailAccount.findFirst({
    where: { userId },
    orderBy: { createdAt: "asc" },
    select: { id: true, email: true, refreshToken: true, syncedAt: true, syncError: true },
  });

  if (!next) {
    await prisma.user.update({
      where: { id: userId },
      data:  { gmailRefreshToken: null, gmailEmail: null, gmailSyncedAt: null, gmailSyncError: null },
    });
    return;
  }

  await prisma.gmailAccount.update({ where: { id: next.id }, data: { isPrimary: true } });
  await prisma.user.update({
    where: { id: userId },
    data:  {
      gmailRefreshToken: next.refreshToken,
      gmailEmail:        next.email,
      gmailSyncedAt:     next.syncedAt,
      gmailSyncError:    next.syncError,
    },
  });
}
