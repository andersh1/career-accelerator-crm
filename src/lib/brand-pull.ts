/**
 * Read a school's website and pull out its brand.
 *
 * PROVENANCE: this is Tribe's `api/brand.ts` from the Vantage brand kit,
 * copied here almost unchanged so the CRM and the brand kit's email builder
 * extract a partner's brand identically. It is deliberately NOT a rewrite:
 * the SSRF guards below (public http(s) hosts only, DNS resolved and checked
 * against private ranges, redirects re-checked, size and time caps) are the
 * security-critical part, and they have already been through a review. If this
 * needs changing, change it in both places and say so in both.
 *
 * The only edits from the original: this comment, and the removal of the
 * trailing `export const GET` that bound it to a Vercel Function. The route
 * that wraps this adds the CRM's own admin check, which the brand kit's copy
 * does not need because that whole site sits behind a password.
 *
 * Entry point is `extractBrand(url)`. `proxyImage(url)` fetches one image from
 * the school's site, because a browser cannot read another site's pixels.
 */
/// <reference types="node" />
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

const UA = 'Mozilla/5.0 (compatible; VantageBrandKit/1.0; +https://www.vantagecareer.co/brandkit)';
const MAX_HTML = 2_500_000;
const MAX_CSS = 1_500_000;
const MAX_IMG = 6_000_000;

/* ---------- safe fetching (public http(s) hosts only) ---------- */

const privateV4 = (ip: string) => {
  const [a, b] = ip.split('.').map(Number) as [number, number];
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
};
const privateIp = (ip: string) => {
  if (isIP(ip) === 4) return privateV4(ip);
  const v = ip.toLowerCase();
  if (v.startsWith('::ffff:')) return privateV4(v.slice(7));
  return v === '::1' || v === '::' || v.startsWith('fc') || v.startsWith('fd') || v.startsWith('fe80');
};

async function assertPublic(u: URL) {
  if (!/^https?:$/.test(u.protocol)) throw new Error('Only http and https links work.');
  if (u.username || u.password) throw new Error('Links with a login in them are not allowed.');
  const host = u.hostname.replace(/^\[|\]$/g, '');
  if (/^(localhost|.*\.local|.*\.internal)$/i.test(host)) throw new Error('That address is not a public website.');
  const addrs = isIP(host) ? [{ address: host }] : await lookup(host, { all: true });
  if (!addrs.length || addrs.some((a) => privateIp(a.address))) throw new Error('That address is not a public website.');
}

/** fetch() that re-checks every redirect hop, with a timeout and a size cap. */
export async function safeFetch(url: string, opts: { accept: string; max: number; timeout?: number }) {
  let u = new URL(url);
  for (let hop = 0; hop < 5; hop++) {
    await assertPublic(u);
    const go = () =>
      fetch(u, {
        redirect: 'manual',
        headers: { 'user-agent': UA, accept: opts.accept, 'accept-language': 'en' },
        signal: AbortSignal.timeout(opts.timeout ?? 9000),
      });
    // One retry: slow first answers (cold CDN, TLS) are common on school sites.
    const res = await go().catch((e) => (/abort|timeout/i.test(String(e)) ? go() : Promise.reject(e)));
    if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
      u = new URL(res.headers.get('location')!, u);
      continue;
    }
    if (res.status === 401 || res.status === 403 || res.status === 429)
      throw new Error("This site doesn't let tools read it. Upload the logo and pick the color by hand.");
    if (!res.ok) throw new Error(`The site answered ${res.status}.`);
    const len = Number(res.headers.get('content-length') ?? 0);
    if (len > opts.max) throw new Error('That file is too big.');
    const reader = res.body!.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > opts.max) {
        await reader.cancel();
        break;
      }
      chunks.push(value);
    }
    const buf = Buffer.concat(chunks);
    return { url: u.href, type: (res.headers.get('content-type') ?? '').toLowerCase(), buf };
  }
  throw new Error('Too many redirects.');
}

/* ---------- tiny HTML helpers ---------- */

const attrs = (tag: string) => {
  const out: Record<string, string> = {};
  for (const m of tag.matchAll(/([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*(?:=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g)) {
    out[m[1]!.toLowerCase()] = decode(m[2] ?? m[3] ?? m[4] ?? '');
  }
  return out;
};
const decode = (s: string) =>
  s
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&nbsp;/g, ' ');
const abs = (src: string | undefined, base: string) => {
  if (!src) return '';
  const s = src.trim();
  if (!s || s.startsWith('data:') || s.startsWith('javascript:') || s.startsWith('#')) return '';
  try {
    const u = new URL(s, base);
    return /^https?:$/.test(u.protocol) ? u.href : '';
  } catch {
    return '';
  }
};
/** The biggest image in a srcset. */
const fromSrcset = (srcset: string | undefined) => {
  if (!srcset) return '';
  let best = '';
  let bw = -1;
  for (const part of srcset.split(/,\s+/)) {
    const [u, d] = part.trim().split(/\s+/);
    const w = d ? parseFloat(d) * (d.endsWith('x') ? 1000 : 1) : 0;
    if (u && w > bw) [best, bw] = [u, w];
  }
  return best;
};

/* ---------- colors ---------- */

type RGB = [number, number, number];
const toHex = ([r, g, b]: RGB) => '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const parseColor = (v: string): RGB | null => {
  const s = v.trim().toLowerCase();
  let m = s.match(/^#([0-9a-f]{3,8})$/);
  if (m) {
    let h = m[1]!;
    if (h.length === 3 || h.length === 4) h = [...h.slice(0, 3)].map((x) => x + x).join('');
    if (h.length === 8) {
      if (parseInt(h.slice(6), 16) < 200) return null; // mostly transparent
      h = h.slice(0, 6);
    }
    if (h.length !== 6) return null;
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  m = s.match(/^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/);
  if (m) {
    const a = m[4] ? (m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4])) : 1;
    if (a < 0.8) return null;
    return [Number(m[1]), Number(m[2]), Number(m[3])];
  }
  return null;
};
const sat = ([r, g, b]: RGB) => {
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 510;
  return max === min ? 0 : (max - min) / 255 / (1 - Math.abs(2 * l - 1) || 1);
};
const lum = ([r, g, b]: RGB) => (0.299 * r + 0.587 * g + 0.114 * b) / 255;
const dist = (a: RGB, b: RGB) => Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2);

/** Default palettes of CSS frameworks and WordPress: present on many sites, never the school's brand. */
const FRAMEWORK = new Set(
  (
    '#1779ba #3adb76 #ffae00 #cc4b37 #126195 #14679e #0d6efd #007bff #0069d9 #0056b3 #28a745 #dc3545 #ffc107 #17a2b8 #198754 #0dcaf0 #6610f2 #6f42c1 #d63384 #fd7e14 #20c997 #0a58ca ' +
    '#cf2e2e #ff6900 #fcb900 #7bdcb5 #00d084 #8ed1fc #0693e3 #9b51e0 #f78da7 #0000ee #0000ff #551a8b #ff0000 #00ff00 #3858e9 #2271b1 #135e96 #4285f4 #1a73e8 #3b5998 #1877f2 #1da1f2 #0077b5 #0a66c2 #e1306c #ff0000 #25d366 #c13584 #007cba #005a87 #006ba1 #004f74 #007aff #2196f3 #4caf50 #f44336 #ff9800 #9c27b0'
  ).split(' ')
);

class ColorTally {
  map = new Map<string, { rgb: RGB; score: number; why: Set<string> }>();
  add(value: string, weight: number, why: string) {
    const rgb = parseColor(value);
    if (!rgb) return;
    const hex = toHex(rgb);
    if (FRAMEWORK.has(hex) && why !== 'theme color') return;
    const e = this.map.get(hex) ?? { rgb, score: 0, why: new Set<string>() };
    e.score += weight;
    e.why.add(why);
    this.map.set(hex, e);
  }
  /** Brand colors (saturated) and neutrals, near-duplicates merged. */
  result() {
    const all = [...this.map.entries()].map(([hex, e]) => ({ hex, ...e }));
    const pick = (list: typeof all, n: number) => {
      const out: typeof all = [];
      for (const c of list.sort((a, b) => b.score - a.score)) {
        const twin = out.find((o) => dist(o.rgb, c.rgb) < 28);
        if (twin) twin.score += c.score;
        else out.push(c);
        if (out.length >= n * 2) break;
      }
      return out.sort((a, b) => b.score - a.score).slice(0, n);
    };
    const brand = pick(all.filter((c) => sat(c.rgb) > 0.22 && lum(c.rgb) > 0.06 && lum(c.rgb) < 0.95), 8);
    const neutrals = pick(all.filter((c) => !(sat(c.rgb) > 0.22 && lum(c.rgb) > 0.06 && lum(c.rgb) < 0.95)), 5);
    const fmt = (c: (typeof all)[number]) => ({ hex: c.hex, from: [...c.why].slice(0, 3) });
    return { brand: brand.map(fmt), neutrals: neutrals.map(fmt) };
  }
}

/* ---------- fonts ---------- */

const GENERIC = new Set([
  'serif', 'sans-serif', 'monospace', 'cursive', 'fantasy', 'system-ui', 'ui-sans-serif', 'ui-serif', 'ui-monospace', 'inherit', 'initial', 'unset', 'revert',
  '-apple-system', 'blinkmacsystemfont', 'segoe ui', 'roboto', 'helvetica neue', 'helvetica', 'arial', 'noto sans', 'liberation sans', 'apple color emoji',
  'segoe ui emoji', 'segoe ui symbol', 'noto color emoji', 'times new roman', 'times', 'georgia', 'courier new', 'courier', 'menlo', 'monaco', 'consolas', 'sfmono-regular', 'emoji', 'san-serif',
]);
const ICON_FONT = /awesome|icomoon|icon|glyph|dashicons|material symbols|material icons|slick|swiper|eicons|fontello|ionicons|bootstrap-icons|feather|socicon|revicons|ytp|elementskit|themify|ti-|wp-|vc_|star/i;
const firstFamily = (stack: string) => {
  for (const raw of stack.split(',')) {
    const f = raw.replace(/!important/, '').trim().replace(/^['"]|['"]$/g, '').trim();
    if (!f || f.startsWith('var(') || /[=&{}()"]/.test(f) || f.length > 40) continue;
    if (GENERIC.has(f.toLowerCase())) return null; // stack starts with a system font: not a brand face
    if (ICON_FONT.test(f)) return null;
    if (/\sfallback$/i.test(f)) return null; // Next.js metric fallbacks
    // "GT America Standard Bold" and "… Regular" are one family.
    return f.replace(/(\s+(web|regular|bold|medium|light|semibold|book|black|italic|thin|extrabold|heavy|roman))+$/i, '').trim() || f;
  }
  return null;
};

/* ---------- the extractor ---------- */

export interface BrandResult {
  url: string;
  name: string;
  /** ADDED for the CRM: what the school calls itself, counted across its own page. */
  officialName: string | null;
  description: string;
  logos: { src: string; kind: string; svg?: string }[];
  photos: { src: string; alt: string }[];
  colors: { brand: { hex: string; from: string[] }[]; neutrals: { hex: string; from: string[] }[] };
  themeColor: string | null;
  fonts: { name: string; uses: number; role: string[]; google: boolean }[];
  headingFont: string | null;
  bodyFont: string | null;
  style: { buttonColor: string | null; buttonText: string | null; radius: string | null; uppercaseHeadings: boolean };
  notes: string[];
}

/**
 * ADDED for the CRM. The page title is often just "Home", so this counts every
 * university-shaped name in the page's text and image descriptions and takes
 * the most common one. It is what the checklist compares our typing against.
 */
export function officialName(html: string): string | null {
  const body = html.replace(/<(script|style|noscript)[^>]*>[\s\S]*?<\/\1>/gi, ' ');
  const alts = [...html.matchAll(/\balt=["']([^"']+)/gi)].map((m) => m[1]).join(' | ');
  const text = decode(`${body.replace(/<[^>]+>/g, ' | ')} | ${alts}`).replace(/\s+/g, ' ');
  const W = "[A-Z][\\w'&-]+";
  const rx = new RegExp(`\\b(University (?:of|at) ${W}(?: ${W}){0,3}|${W}(?: ${W}){0,3} (?:University|College|Institute of Technology))\\b`, 'g');
  const counts = new Map<string, number>();
  for (const m of text.matchAll(rx)) counts.set(m[1]!, (counts.get(m[1]!) ?? 0) + 1);
  const [best] = [...counts].sort((a, b) => b[1] - a[1] || a[0].length - b[0].length);
  return best && best[1] >= 2 ? best[0] : null;
}

/** Make an inline <svg> stand alone as a file: namespace + a real size. */
export const normaliseSvg = (svg: string) => {
  let s = svg.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/\son[a-z]+="[^"]*"/gi, '');
  const open = s.match(/^<svg\b[^>]*>/i)?.[0] ?? '';
  const a = attrs(open.slice(4, -1));
  let tag = open;
  if (!a.xmlns) tag = tag.replace(/^<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  const vb = (a.viewbox ?? '').split(/[\s,]+/).map(Number);
  const w = parseFloat(a.width ?? ''), h = parseFloat(a.height ?? '');
  if ((!w || !h || /%/.test(a.width ?? '')) && vb.length === 4 && vb[2]! > 0 && vb[3]! > 0) {
    const W = 600, H = Math.round((600 * vb[3]!) / vb[2]!);
    tag = tag.replace(/\s(width|height)="[^"]*"/gi, '').replace(/^<svg/i, `<svg width="${W}" height="${H}"`);
  }
  // currentColor has nothing to inherit from once the SVG stands alone.
  return (tag + s.slice(open.length)).replace(/currentColor/g, '#000000');
};

/** The site's declared theme color is the strongest signal: put it first when it's a real color. */
const themeFirst = (c: ReturnType<ColorTally['result']>, theme: string | null) => {
  const rgb = theme ? parseColor(theme) : null;
  if (!rgb) return c;
  const hex = toHex(rgb);
  const i = c.brand.findIndex((x) => x.hex === hex || dist(parseColor(x.hex)!, rgb) < 28);
  if (i > 0) c.brand.unshift(...c.brand.splice(i, 1));
  return c;
};

export async function extractBrand(input: string): Promise<BrandResult> {
  const start = /^https?:\/\//i.test(input.trim()) ? input.trim() : `https://${input.trim()}`;
  const page = await safeFetch(start, { accept: 'text/html,application/xhtml+xml', max: MAX_HTML, timeout: 12000 });
  if (!/html|xml/.test(page.type) && page.type) throw new Error('That link is not a web page.');
  const html = page.buf.toString('utf8');
  let base = page.url;
  const baseTag = html.match(/<base\b[^>]*href=["']([^"']+)/i);
  if (baseTag) base = abs(baseTag[1], page.url) || base;
  const notes: string[] = [];

  const metas = [...html.matchAll(/<meta\b[^>]*>/gi)].map((m) => attrs(m[0]));
  const meta = (key: string) => metas.find((m) => (m.property ?? m.name ?? '').toLowerCase() === key)?.content?.trim() ?? '';
  const title = decode(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '').replace(/\s+/g, ' ').trim();
  const name = meta('og:site_name') || meta('application-name') || title.split(/\s+[|–—\-:·]\s+/).filter(Boolean).sort((a, b) => a.length - b.length)[0] || new URL(page.url).hostname.replace(/^www\./, '');
  const description = meta('og:description') || meta('description');

  /* logos */
  const logos: { src: string; kind: string; score: number; svg?: string }[] = [];
  const addLogo = (src: string, kind: string, score: number, svg?: string) => {
    if (!src && !svg) return;
    const key = svg ? svg.slice(0, 400) : src;
    const prev = logos.find((l) => (l.svg ? l.svg.slice(0, 400) : l.src) === key);
    if (prev) prev.score = Math.max(prev.score, score);
    else logos.push({ src, kind, score, svg });
  };
  // JSON-LD Organization logo
  for (const m of html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    for (const lm of m[1]!.matchAll(/"logo"\s*:\s*(?:"([^"]+)"|\{[^}]*?"(?:url|contentUrl)"\s*:\s*"([^"]+)")/g)) addLogo(abs((lm[1] ?? lm[2])!.replace(/\\\//g, '/'), base), 'Structured data', 70);
  }
  const siteWords = new URL(page.url).hostname
    .split('.')
    .slice(0, -2) // drop the school domain itself (wfu.edu): only a department's own name counts
    .filter((w) => w.length > 4 && w !== 'www');
  // <img> that look like logos, favouring ones early in the page (headers)
  const imgs = [...html.matchAll(/<img\b[^>]*>/gi)];
  imgs.forEach((m, i) => {
    const a = attrs(m[0]);
    const before = html.slice(Math.max(0, m.index! - 300), m.index!).toLowerCase();
    const hay = `${a.class ?? ''} ${a.id ?? ''} ${a.alt ?? ''} ${a.src ?? ''} ${a['data-src'] ?? ''}`.toLowerCase();
    const near = /logo|brand|wordmark|site-title|navbar-brand|header__home|masthead/.test(before.slice(-200));
    const photoish = (/\.(jpe?g|webp)(\?|$)/i.test(a.src ?? '') || /\d{3,4}x\d{3,4}|campus|hero|banner/i.test(a.src ?? '')) && !/logo/.test(hay);
    if ((/logo|wordmark|brandmark/.test(hay) || near) && !photoish) {
      const src = abs(a.src && !a.src.startsWith('data:') ? a.src : a['data-src'] || fromSrcset(a.srcset), base);
      const position = m.index! / html.length;
      const footer = /footer/.test(before) && position > 0.6;
      // A department site (entrepreneurship.wfu.edu) has its own logo next to the university's: prefer it.
      const own = siteWords.some((w) => src.toLowerCase().includes(w)) ? 25 : 0;
      const tone = /color|colour|full/i.test(src) ? 5 : /white|reverse|knockout|inverse|rev[-_.]/i.test(src) ? -8 : 0;
      addLogo(src, 'Logo on the page', 90 - i * 0.5 - (footer ? 25 : 0) + (/logo/.test(hay) ? 10 : 0) + (/\.svg/i.test(src) ? 4 : 0) + own + tone);
    }
  });
  // inline <svg> logos (common on university sites)
  for (const m of html.matchAll(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi)) {
    const open = m[0].match(/^<svg\b[^>]*>/i)![0].toLowerCase();
    const before = html.slice(Math.max(0, m.index! - 250), m.index!).toLowerCase();
    if (m[0].length < 400 || m[0].length > 200_000) continue;
    if (/fa-|icon|instagram|facebook|twitter|linkedin|youtube|tiktok|social|x-twitter/.test(open)) continue;
    if (/logo|wordmark|brand|seal|shield/.test(open) || /logo|navbar-brand|site-title|wordmark|brand"/.test(before)) {
      const svg = normaliseSvg(m[0]);
      addLogo('', 'Logo drawn in the page (SVG)', 80 - (m.index! / html.length) * 30, svg);
    }
  }
  // icons and share images: last resort, but useful as a square mark
  for (const m of html.matchAll(/<link\b[^>]*>/gi)) {
    const a = attrs(m[0]);
    const rel = (a.rel ?? '').toLowerCase();
    if (/apple-touch-icon/.test(rel)) addLogo(abs(a.href, base), 'App icon (square mark)', 30);
    else if (/\bicon\b/.test(rel) && /(\d{3})x/.test(a.sizes ?? '')) addLogo(abs(a.href, base), 'Site icon (square mark)', 25);
    else if (/mask-icon/.test(rel)) addLogo(abs(a.href, base), 'Site icon (SVG)', 26);
  }
  if (/logo/i.test(meta('og:image'))) addLogo(abs(meta('og:image'), base), 'Logo (share image)', 60);

  /* photos */
  const photos: { src: string; alt: string; score: number }[] = [];
  const addPhoto = (src: string, alt: string, score: number) => {
    if (!src || /\.svg(\?|$)|logo|icon|sprite|favicon|placeholder|spacer|pixel|blank\.|tracking|badge|avatar/i.test(src)) return;
    if (photos.some((p) => p.src === src)) return;
    photos.push({ src, alt, score });
  };
  addPhoto(abs(meta('og:image'), base), meta('og:image:alt') || 'Share image', 100);
  addPhoto(abs(meta('twitter:image'), base), 'Share image', 95);
  imgs.forEach((m, i) => {
    const a = attrs(m[0]);
    const src = abs(fromSrcset(a.srcset || a['data-srcset']) || (a.src?.startsWith('data:') ? a['data-src'] : a.src || a['data-src']), base);
    const w = parseInt(a.width ?? '0', 10), h = parseInt(a.height ?? '0', 10);
    if ((w && w < 280) || (h && h < 180)) return;
    if (/logo|icon/i.test(`${a.class ?? ''} ${a.alt ?? ''}`)) return;
    addPhoto(src, a.alt ?? '', 60 - i * 0.6 + (w >= 800 ? 15 : 0));
  });
  for (const m of html.matchAll(/background(?:-image)?\s*:\s*url\(\s*['"]?([^'")]+)['"]?\s*\)/gi)) addPhoto(abs(decode(m[1]!), base), '', 55);

  /* CSS: inline <style>, style="" and up to 8 stylesheets */
  const sheets: string[] = [];
  for (const m of html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) sheets.push(m[1]!);
  const inlineStyles = [...html.matchAll(/\sstyle=["']([^"']+)["']/gi)].map((m) => decode(m[1]!));
  const googleFamilies = new Set<string>();
  const cssLinks: string[] = [];
  for (const m of html.matchAll(/<link\b[^>]*>/gi)) {
    const a = attrs(m[0]);
    if (!/stylesheet/i.test(a.rel ?? '') && !(a.as === 'style')) continue;
    const href = abs(a.href, base);
    if (!href) continue;
    if (/fonts\.googleapis\.com/.test(href)) {
      for (const f of new URL(href).searchParams.getAll('family')) for (const fam of f.split('|')) googleFamilies.add(fam.split(':')[0]!.replace(/\+/g, ' ').trim());
      continue;
    }
    if (/use\.typekit\.net|fonts\.adobe/.test(href)) notes.push('Some fonts come from Adobe Fonts; emails will use the fallback.');
    if (/cdnjs|bootstrapcdn|jsdelivr|unpkg|font-?awesome|cookie|onetrust|wp-includes|block-library|slick|swiper|jquery-ui/i.test(href)) continue;
    cssLinks.push(href);
  }
  const fetched = await Promise.allSettled(cssLinks.slice(0, 8).map((u) => safeFetch(u, { accept: 'text/css,*/*', max: MAX_CSS, timeout: 7000 })));
  for (const r of fetched) if (r.status === 'fulfilled') sheets.push(r.value.buf.toString('utf8'));
  if (cssLinks.length && fetched.every((r) => r.status === 'rejected')) notes.push("Couldn't read the site's stylesheets, so colors and fonts are from the page only.");
  // @import of Google Fonts inside CSS
  for (const css of sheets) for (const m of css.matchAll(/fonts\.googleapis\.com\/css2?\?([^"')\s;]+)/g)) {
    for (const f of new URLSearchParams(m[1]!).getAll('family')) for (const fam of f.split('|')) googleFamilies.add(fam.split(':')[0]!.replace(/\+/g, ' ').trim());
  }

  const colors = new ColorTally();
  const themeColor = meta('theme-color') || meta('msapplication-tilecolor') || null;
  if (themeColor) colors.add(themeColor, 120, 'theme color');
  const fontUses = new Map<string, { uses: number; role: Map<string, number> }>();
  const addFont = (stack: string, weight: number, role?: string) => {
    const f = firstFamily(stack);
    if (!f) return;
    // Deviation from the brand kit's copy: `f` was a `let` reassigned in
    // place, and capturing it in the find() callback drops TypeScript's
    // narrowing, so the two Map calls below saw `string | null`. Same
    // behaviour, held in a const the compiler can follow.
    const family = [...fontUses.keys()].find((k) => k.toLowerCase() === f.toLowerCase()) ?? f;
    const e = fontUses.get(family) ?? { uses: 0, role: new Map<string, number>() };
    e.uses += weight;
    if (role) e.role.set(role, (e.role.get(role) ?? 0) + 1);
    fontUses.set(family, e);
  };
  const vars = new Map<string, string>();
  let buttonColor: string | null = null, buttonText: string | null = null;
  const radii = new Map<string, number>();
  let upperHeads = 0, headRules = 0;

  const COLOR_RE = /#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)/g;
  const scanDecls = (sel: string, body: string) => {
    const s = sel.toLowerCase();
    const isHead = /(^|[\s,>])h[1-3]\b|heading|title|headline|display/.test(s);
    const isBody = /(^|[\s,])(html|body|p)\b/.test(s);
    const isBtn = /\b(btn|button|cta)\b|button\b|\.wp-block-button__link/.test(s) && !/:(hover|focus|active|disabled)/.test(s);
    for (const d of body.split(';')) {
      const i = d.indexOf(':');
      if (i < 0) continue;
      const prop = d.slice(0, i).trim().toLowerCase();
      const val = d.slice(i + 1).trim();
      if (prop.startsWith('--')) {
        vars.set(prop, val);
        const strong = /primary|brand|accent|secondary|main|theme|school|crimson|cardinal|navy|gold/.test(prop);
        for (const c of val.match(COLOR_RE) ?? []) colors.add(c, strong ? 12 : 1.5, strong ? `variable ${prop}` : 'CSS variable');
        continue;
      }
      const resolved = val.replace(/var\((--[\w-]+)[^)]*\)/g, (_, v) => vars.get(v.toLowerCase()) ?? '');
      if (prop === 'font-family' || prop === 'font') addFont(prop === 'font' ? (resolved.match(/[\d.]+(?:px|rem|em|%|pt)(?:\s*\/\s*\S+)?\s+(.+)$/)?.[1] ?? '') : resolved, isHead ? 3 : isBody ? 4 : 1, isHead ? 'headings' : isBody ? 'body text' : undefined);
      if (/color|background|border|fill|stroke|outline/.test(prop)) {
        for (const c of resolved.match(COLOR_RE) ?? []) {
          const w = /background/.test(prop) ? 2 : 1;
          colors.add(c, w * (isBtn ? 4 : isHead ? 2 : 1), isBtn ? 'buttons' : isHead ? 'headings' : prop.startsWith('background') ? 'backgrounds' : prop === 'color' ? 'text' : 'borders');
        }
      }
      if (isBtn && /^background(-color)?$/.test(prop) && !buttonColor) {
        const c = (resolved.match(COLOR_RE) ?? [])[0];
        const rgb = c && parseColor(c);
        if (rgb && sat(rgb) > 0.15) buttonColor = toHex(rgb);
      }
      if (isBtn && prop === 'color' && !buttonText) {
        const rgb = parseColor((resolved.match(COLOR_RE) ?? [''])[0]!);
        if (rgb) buttonText = toHex(rgb);
      }
      if (isBtn && prop === 'border-radius') radii.set(resolved, (radii.get(resolved) ?? 0) + 1);
      if (isHead && prop === 'text-transform') {
        headRules++;
        if (/uppercase/.test(resolved)) upperHeads++;
      }
    }
  };
  for (const css of sheets) {
    const clean = css.replace(/\/\*[\s\S]*?\*\//g, '');
    // custom properties first, so var() resolves
    for (const m of clean.matchAll(/(--[\w-]+)\s*:\s*([^;}]+)/g)) if (!vars.has(m[1]!.toLowerCase())) vars.set(m[1]!.toLowerCase(), m[2]!.trim());
    for (const m of clean.matchAll(/([^{}@]+)\{([^{}]*)\}/g)) {
      if (/^\s*@font-face/i.test(m[1]!) || /from|to|\d+%/.test(m[1]!.trim()) && /^[\s\d%,fromto]+$/.test(m[1]!.trim())) continue;
      scanDecls(m[1]!, m[2]!);
    }
  }
  for (const s of inlineStyles) scanDecls('', s);
  for (const g of googleFamilies) {
    const e = fontUses.get(g) ?? { uses: 0, role: new Map<string, number>() };
    e.uses += 2;
    fontUses.set(g, e);
  }

  const fonts = [...fontUses.entries()]
    .map(([name, e]) => ({ name, uses: Math.round(e.uses), role: [...e.role.keys()], google: [...googleFamilies].some((g) => g.toLowerCase() === name.toLowerCase()) }))
    .filter((f) => f.uses >= 3 || f.google)
    .sort((a, b) => b.uses - a.uses)
    .slice(0, 6);
  const byRole = (role: string) =>
    [...fontUses.entries()].filter(([, e]) => e.role.has(role)).sort((a, b) => b[1].role.get(role)! - a[1].role.get(role)!)[0]?.[0] ?? null;
  // Self-hosted copies of Google fonts still load in email from Google: ask Google which ones it has.
  await Promise.all(
    fonts
      .filter((f) => !f.google)
      .map(async (f) => {
        try {
          const r = await fetch(`https://fonts.googleapis.com/css2?family=${encodeURIComponent(f.name).replace(/%20/g, '+')}`, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(4000) });
          f.google = r.ok;
        } catch {
          /* leave it as site-only */
        }
      })
  );
  const radius = [...radii.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;

  if (!logos.length && !fonts.length && colors.map.size < 3)
    notes.push('This site builds its page with JavaScript, so there was little to read. Upload the logo and pick the color by hand.');
  else if (!logos.length) notes.push('No logo found on the page. Upload it instead.');
  if (!fonts.length) notes.push('No custom fonts found; the site uses system fonts.');

  return {
    url: page.url,
    name: decode(name).trim(),
    officialName: officialName(html),
    description: decode(description).trim(),
    logos: logos.sort((a, b) => b.score - a.score).slice(0, 8).map(({ src, kind, svg }) => ({ src, kind, ...(svg ? { svg } : {}) })),
    photos: photos.sort((a, b) => b.score - a.score).slice(0, 12).map(({ src, alt }) => ({ src, alt })),
    colors: themeFirst(colors.result(), themeColor),
    themeColor: themeColor && parseColor(themeColor) ? toHex(parseColor(themeColor)!) : null,
    fonts,
    headingFont: byRole('headings'),
    bodyFont: byRole('body text'),
    style: { buttonColor, buttonText, radius: radius && radius.length < 24 ? radius : null, uppercaseHeadings: headRules > 0 && upperHeads / headRules > 0.5 },
    notes,
  };
}

/** Fetch one image from the site for the browser (it can't read other sites' pixels itself). */
export async function proxyImage(url: string) {
  const r = await safeFetch(url, { accept: 'image/*', max: MAX_IMG, timeout: 9000 });
  const type = r.type.split(';')[0]!.trim();
  const isSvg = type === 'image/svg+xml' || (/\.svg(\?|$)/i.test(r.url) && /<svg/i.test(r.buf.subarray(0, 2000).toString('utf8')));
  if (isSvg) return { type: 'image/svg+xml', body: Buffer.from(normaliseSvg(r.buf.toString('utf8').replace(/^[\s\S]*?(<svg\b)/i, '$1'))) };
  if (!/^image\/(png|jpe?g|gif|webp|avif|x-icon|vnd\.microsoft\.icon)$/.test(type)) throw new Error('That link is not an image.');
  return { type, body: r.buf };
}

/** One handler for both the Vercel Function and the dev server. */
export async function handle(req: Request): Promise<Response> {
  const q = new URL(req.url).searchParams;
  const json = (data: unknown, status = 200) =>
    new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': status === 200 ? 'public, max-age=600' : 'no-store' } });
  try {
    if (q.get('img')) {
      const img = await proxyImage(q.get('img')!);
      return new Response(new Uint8Array(img.body), { headers: { 'content-type': img.type, 'cache-control': 'public, max-age=86400', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'" } });
    }
    const url = q.get('url');
    if (!url) return json({ error: 'Add a website link.' }, 400);
    return json(await extractBrand(url));
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Something went wrong.';
    const friendly = /fetch failed|ECONNRESET|ECONNREFUSED|certificate/i.test(msg) ? "Couldn't connect to that site. Check the link, or upload the logo instead." : /ENOTFOUND|getaddrinfo/.test(msg) ? "That website doesn't exist. Check the link." : /aborted|timeout/i.test(msg) ? 'The site took too long to answer.' : /Invalid URL/.test(msg) ? "That doesn't look like a web address." : msg;
    return json({ error: friendly }, 400);
  }
}


