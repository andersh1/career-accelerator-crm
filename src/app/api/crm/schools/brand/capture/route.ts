import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { proxyImage } from "@/lib/brand-pull";

/**
 * POST /api/crm/schools/brand/capture   { url }  ->  { dataUrl, bytes, type }
 *
 * Take a copy of a chosen logo instead of pointing at the school's server.
 *
 * WHY COPY RATHER THAN LINK. A partner page that hotlinks a university's logo
 * breaks the day they redesign, reorganise their CDN or turn on hotlink
 * protection, and it breaks silently: the page still returns 200 with a
 * missing image where the partner's own mark should be. A logo is a few KB and
 * the whole point of the page is that it looks co-branded, so it is worth
 * holding our own copy. Photos are different and stay as links: they are
 * editorial content we have no permission to copy.
 *
 * The result is a data: URL stored in the profile JSON, which keeps the page
 * self-contained with no second request and nothing else to go wrong.
 *
 * Admin only, same as the pull it follows, because it is the same
 * fetch-on-our-behalf primitive with the same SSRF guards behind it.
 */

export const runtime = "nodejs";
export const maxDuration = 20;

/**
 * Profiles are read on every page render, so a logo that is really a hero
 * photograph in disguise would be paid for on every visit. SVGs and real
 * logos sit far under this; anything above it is the wrong file.
 */
const MAX_STORED_BYTES = 256 * 1024;

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  const role = (session?.user as { crmRole?: string } | undefined)?.crmRole;
  if (!session || role !== "ADMIN") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let url: string;
  try {
    url = String((await req.json()).url ?? "");
  } catch {
    return NextResponse.json({ error: "Body must be JSON." }, { status: 400 });
  }
  if (!url) return NextResponse.json({ error: "No image given." }, { status: 400 });

  try {
    const { type, body } = await proxyImage(url);
    if (body.byteLength > MAX_STORED_BYTES) {
      return NextResponse.json(
        {
          error:
            `That file is ${Math.round(body.byteLength / 1024)} KB, over the ${MAX_STORED_BYTES / 1024} KB limit for a stored logo. ` +
            `Pick a smaller one, or paste a direct link in the Logo URL field.`,
        },
        { status: 413 },
      );
    }
    return NextResponse.json({
      dataUrl: `data:${type};base64,${body.toString("base64")}`,
      bytes: body.byteLength,
      type,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not read that image.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
