import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { previewToken } from "@/lib/school-preview";

/**
 * GET /api/crm/schools/<slug>/preview  →  the partner page's HTML
 *
 * The school page lives in the LMS, on another domain, and the LMS sends
 * `frame-ancestors 'self'`, so the CRM cannot put it in an iframe. That header
 * is a clickjacking guard someone put there on purpose and it is not worth
 * punching a hole in for a preview panel.
 *
 * So the CRM fetches the page itself and hands the HTML back for the browser
 * to render in a sandboxed frame. Three things fall out of that, all of them
 * better than framing would have been:
 *
 *   1. The preview token is minted and spent HERE, on the server. It never
 *      reaches the browser, is never in a URL bar, and cannot be copied out of
 *      devtools and pasted to someone.
 *   2. Nothing about the LMS's security headers changes.
 *   3. What you see is the real page from the real record, byte for byte, not
 *      a second copy of the layout living in the CRM that would drift from it
 *      the first time either side was edited.
 *
 * A <base> element is injected so the page's own relative URLs (its logo, its
 * fonts) still resolve against the LMS rather than against the CRM.
 *
 * Node runtime: minting the token uses node:crypto.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 20;

const SLUG_OK = /^[a-z0-9][a-z0-9-]{1,39}$/;

function lmsBase(): string {
  const raw = process.env.LMS_URL || "https://lms.vantagecareer.co";
  return raw.replace(/\/+$/, "");
}

export async function GET(req: NextRequest, { params }: { params: { slug: string } }) {
  const session = await getServerSession(authOptions);
  const role = (session?.user as { crmRole?: string } | undefined)?.crmRole;
  if (!session || role !== "ADMIN") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const slug = params.slug;
  if (!SLUG_OK.test(slug)) {
    return NextResponse.json({ error: "Bad slug" }, { status: 400 });
  }

  const base = lmsBase();
  const url = `${base}/${slug}?preview=${previewToken(slug)}`;

  let res: Response;
  try {
    res = await fetch(url, {
      cache: "no-store",
      redirect: "follow",
      headers: { "user-agent": "vantage-crm-school-preview" },
      signal: AbortSignal.timeout(15_000),
    });
  } catch (err) {
    const why = err instanceof Error && err.name === "TimeoutError"
      ? "The LMS did not answer in time."
      : "Could not reach the LMS.";
    return NextResponse.json({ error: why }, { status: 502 });
  }

  if (res.status === 404) {
    // The gate did its job but we hold a valid token, so the record itself is
    // missing rather than merely unpublished. Worth saying plainly: it means
    // the CRM and the LMS disagree about what exists.
    return NextResponse.json(
      { error: "The LMS has no record at this slug. The profile may not have saved." },
      { status: 404 },
    );
  }
  if (!res.ok) {
    return NextResponse.json({ error: `The LMS answered ${res.status}.` }, { status: 502 });
  }

  const html = await res.text();
  const withBase = html.replace(/<head(\s[^>]*)?>/i, (m) => `${m}<base href="${base}/">`);

  return new NextResponse(withBase, {
    status: 200,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}
