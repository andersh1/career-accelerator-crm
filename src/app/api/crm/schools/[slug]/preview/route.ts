import { NextRequest, NextResponse } from "next/server";
import { admin, fail, lmsBase, load } from "@/lib/school-server";
import { previewToken } from "@/lib/school-preview";
import { renderEmail } from "@/lib/partner-email";
import { PUBLIC_SITE } from "@/lib/school";

/**
 * GET ?view=page | signup | invite | letter    the DRAFT, exactly as it will look
 *
 * The page is the real page, fetched from the LMS with a signed token that
 * never reaches the browser, so there is no second copy of the layout to
 * drift. Scripts are stripped and the response is sandboxed: this HTML is
 * served from the CRM's own domain and must not be able to act as the CRM.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const send = (html: string) => new NextResponse(html, {
  headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "content-security-policy": "sandbox allow-same-origin; script-src 'none'" },
});

export async function GET(req: NextRequest, { params }: { params: { slug: string } }) {
  if (!(await admin())) return fail(401, "Unauthorized");
  const found = await load(params.slug);
  if (!found) return fail(404, "No such school.");
  const which = req.nextUrl.searchParams.get("view") ?? "page";
  const base = lmsBase();

  if (which === "invite" || which === "letter") {
    const { html } = renderEmail(which, found.school, found.school.logo);
    return send(html.replaceAll(`${PUBLIC_SITE}/partner/email/`, `${base}/partner/email/`));
  }

  const res = await fetch(`${base}/${params.slug}?preview=${previewToken(params.slug)}${which === "signup" ? "&view=signup" : ""}`, {
    cache: "no-store", signal: AbortSignal.timeout(20_000),
  }).catch(() => null);
  if (!res) return fail(502, "The preview is taking too long. Try again.");
  if (!res.ok) return fail(502, `The preview did not load (${res.status}). Your work is saved.`);
  const html = (await res.text())
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<link[^>]+(?:as="script"|rel="manifest")[^>]*>/gi, "")
    .replace(/<head(\s[^>]*)?>/i, (m) => `${m}<base href="${base}/">`);
  return send(html);
}
