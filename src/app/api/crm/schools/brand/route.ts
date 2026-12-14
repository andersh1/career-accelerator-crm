import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { handle } from "@/lib/brand-pull";

/**
 * GET /api/crm/schools/brand?url=…   read a school's brand from its website
 * GET /api/crm/schools/brand?img=…   fetch one image from that site
 *
 * ADMIN ONLY, and the reason matters. This endpoint makes the server fetch a
 * URL chosen by the caller. `brand-pull` guards that hard (public http(s)
 * hosts only, DNS resolved and checked against private ranges before each
 * connection, redirects re-checked, size and time caps), but a
 * fetch-on-our-behalf primitive is still not something to leave open to every
 * signed-in user. The brand kit's copy of this needs no such check only
 * because that whole site sits behind a single password.
 *
 * Node runtime, not edge: the guards use node:dns and node:net.
 */
export const runtime = "nodejs";
export const maxDuration = 30;

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  const role = (session?.user as { crmRole?: string } | undefined)?.crmRole;
  if (!session || role !== "ADMIN") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return handle(req);
}
