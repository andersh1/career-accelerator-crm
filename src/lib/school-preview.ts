import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Preview tokens for an unpublished partner page.
 *
 * WHY THIS EXISTS. Until now a school's page went public the instant the CRM
 * wrote the record: /<slug> returned 200 with whatever had been filled in so
 * far. The Publish button implied that publishing was what made it public, and
 * it was not. A university's half-finished co-branded page, reachable by
 * anyone who guesses the slug, is the kind of thing their marketing office
 * notices first. So the page now 404s until publishedAt is set, and this token
 * is how the CRM still gets to look at it in the meantime.
 *
 * The token is an HMAC over the slug and a time bucket, keyed with
 * INTERNAL_API_SECRET, which both apps already share. No new secret, no state,
 * no table: the LMS can verify a token the CRM minted without the two ever
 * talking to each other.
 *
 * It expires. Buckets are two hours wide and verification also accepts the
 * previous bucket, so a token is good for between two and four hours. That is
 * long enough to fill a record in and short enough that a URL pasted into a
 * chat stops working the same day. It is deliberately NOT a bearer token for
 * anything else: it proves one thing, that someone with the secret wanted this
 * one slug previewed, and the page it unlocks is marketing copy.
 */

const WINDOW_MS = 2 * 60 * 60 * 1000;

function sign(slug: string, bucket: number): string {
  const secret = process.env.INTERNAL_API_SECRET;
  // Fail loudly rather than minting a token keyed on "undefined", which would
  // verify happily against any other process that also had no secret set.
  if (!secret) throw new Error("INTERNAL_API_SECRET is not set; cannot sign a school preview token");
  return createHmac("sha256", secret).update(`school-preview:${slug}:${bucket}`).digest("hex").slice(0, 32);
}

/** Mint a token for `slug`, good for the next two to four hours. */
export function previewToken(slug: string): string {
  return sign(slug, Math.floor(Date.now() / WINDOW_MS));
}

/** True when `token` was minted for `slug` and has not expired. */
export function verifyPreviewToken(slug: string, token: string | undefined | null): boolean {
  if (!token) return false;

  const now = Math.floor(Date.now() / WINDOW_MS);
  // The current bucket and the one before it. Without the second, a token
  // minted at 11:59 would stop working at 12:00 while someone was still
  // looking at the page.
  for (const bucket of [now, now - 1]) {
    let expected: string;
    try {
      expected = sign(slug, bucket);
    } catch {
      return false;
    }
    // Compare in constant time, and only when the lengths already match:
    // timingSafeEqual throws on a length mismatch rather than returning false.
    if (expected.length !== token.length) continue;
    if (timingSafeEqual(Buffer.from(expected), Buffer.from(token))) return true;
  }
  return false;
}
