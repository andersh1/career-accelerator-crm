import { NextRequest, NextResponse } from "next/server";
import { Resend } from "resend";
import { admin, fail, lmsBase, load } from "@/lib/school-server";
import { renderEmail, EMAILS, type EmailId } from "@/lib/partner-email";
import { previewToken } from "@/lib/school-preview";
import { PUBLIC_SITE } from "@/lib/school";
import { mailFrom, mailReplyTo } from "@/lib/mail-from";

/**
 * GET  ?id=invite|letter   the finished HTML, from the LIVE record. Refused until
 *                          the page is live, because every button goes to it.
 * POST { id }              send the draft to YOURSELF, to see it in a real inbox.
 *                          There is no field for anyone else's address.
 */
export const dynamic = "force-dynamic";
type Ctx = { params: { slug: string } };
const known = (id: unknown): id is EmailId => EMAILS.some((e) => e.id === id);

export async function GET(req: NextRequest, { params }: Ctx) {
  if (!(await admin())) return fail(401, "Unauthorized");
  const id = req.nextUrl.searchParams.get("id");
  const found = await load(params.slug);
  if (!found || !known(id)) return fail(404, "No such email.");
  if (!found.row.publishedAt || !found.school.live) return fail(409, "Launch the page first. The buttons in this email go to it.");
  const email = renderEmail(id, found.school.live, `${PUBLIC_SITE}/api/partner-logo/${params.slug}`);
  if (email.missing.length) return fail(409, `This email still needs: ${email.missing.join(", ")}.`);
  return NextResponse.json({ subject: email.subject, html: email.html });
}

export async function POST(req: NextRequest, { params }: Ctx) {
  const who = await admin();
  if (!who) return fail(401, "Unauthorized");
  const { id } = await req.json().catch(() => ({}));
  const found = await load(params.slug);
  if (!found || !known(id)) return fail(404, "No such email.");
  if (!process.env.RESEND_API_KEY) return fail(503, "Email is not set up here.");
  const base = lmsBase();
  const { subject, html } = renderEmail(id, found.school, `${base}/api/partner-logo/${params.slug}?preview=${previewToken(params.slug)}`);
  const { error } = await new Resend(process.env.RESEND_API_KEY).emails.send({
    from: mailFrom(), to: who.email, reply_to: mailReplyTo(), subject: `[Test] ${subject}`,
    html: html.replace(/\{\{first_name\}\}/g, who.name),
  });
  return error ? fail(502, `It did not send: ${error.message}`) : NextResponse.json({ sentTo: who.email });
}
