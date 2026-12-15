import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import type { School } from "@/lib/school";

/**
 * GET /api/crm/schools/<slug>/partner
 *
 * The same school, in the shape the brand kit's email builder calls a Partner.
 * This is why SchoolBrand was written to mirror their PartnerBrand: one brand
 * pull fills the landing page and the co-branded emails, instead of somebody
 * doing the same job twice and the two drifting.
 *
 * WHAT THIS IS NOT. It is not a sync, and it cannot be. The brand kit keeps
 * its partners in the browser's localStorage (its own code calls this "Phase 1
 * storage"), so nothing on a server can write to it. Its only bulk import is
 * Restore, and restoreBackup() clears every vc-* key before writing, which
 * would delete the saved emails, blocks and signers along the way. Handing
 * someone a file that looks importable and quietly destroys their work is
 * exactly the kind of failure worth refusing to build.
 *
 * So this returns the values, and the UI hands over the three a person types
 * into the brand kit's own Add partner form plus the logo as a file. A real
 * one-click import needs a small change in the brand kit app itself.
 */

export async function GET(_req: NextRequest, { params }: { params: { slug: string } }) {
  const session = await getServerSession(authOptions);
  const role = (session?.user as { crmRole?: string } | undefined)?.crmRole;
  if (!session || role !== "ADMIN") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const row = await prisma.schoolProfile.findUnique({ where: { slug: params.slug } });
  if (!row) return NextResponse.json({ error: "No such school." }, { status: 404 });
  const s = row.profile as unknown as School;

  // Field for field, the brand kit's Partner. `id` is theirs to generate, so
  // it is left out rather than invented: a made-up id that collides with one
  // of theirs would overwrite a partner they already had.
  return NextResponse.json({
    partner: {
      name: s.name,
      logo: s.logo ?? "",
      color: s.color ?? "",
      logoHasName: s.logoHasName,
      brand: {
        website: s.brand.website,
        palette: s.brand.palette,
        headingFont: s.brand.headingFont,
        bodyFont: s.brand.bodyFont,
        photos: s.brand.photos,
        style: s.brand.style,
        pulledAt: s.brand.pulledAt,
      },
    },
    // What a person actually has to do, since there is no paste-import.
    manual: {
      name: s.name,
      color: s.color,
      logoHasName: s.logoHasName,
      hasLogo: Boolean(s.logo),
    },
  });
}
