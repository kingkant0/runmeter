// Asserts every expected route exists in dist/ and carries the SEO essentials.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
const dist = new URL('../dist/', import.meta.url).pathname;
const routes = [
  '/', '/ai-agents/', '/methodology/', '/changelog/', '/disclosure/',
  '/compare/zapier-vs-n8n/', '/compare/zapier-vs-make/', '/compare/make-vs-n8n/', '/compare/zapier-vs-make-vs-n8n/', '/compare/zapier-alternatives/',
  '/pricing/zapier/', '/pricing/make/', '/pricing/n8n/', '/pricing/botpress/',
  '/use-cases/lead-routing/', '/use-cases/support-triage/', '/use-cases/qa-notifications/',
];
const files = ['robots.txt', 'sitemap-index.xml', 'sitemap-0.xml', '404.html', 'og.png', 'favicon.svg'];
let fail = 0;
const titles = new Set();
for (const r of routes) {
  const f = join(dist, r, 'index.html');
  if (!existsSync(f)) { console.error('MISSING', r); fail++; continue; }
  const h = readFileSync(f, 'utf8');
  const checks = {
    title: /<title>[^<]{20,}<\/title>/.test(h),
    description: /<meta name="description" content="[^"]{50,}"/.test(h),
    canonical: /<link rel="canonical" href="https?:\/\/[^"]+"/.test(h),
    og: /property="og:title"/.test(h) && /property="og:image"/.test(h),
    jsonld: /application\/ld\+json/.test(h),
    h1: (h.match(/<h1[\s>]/g) || []).length === 1,
  };
  if (r.startsWith('/compare/')) checks.faqSchema = /"@type":"FAQPage"/.test(h);
  const bad = Object.entries(checks).filter(([, v]) => !v).map(([k]) => k);
  const t = h.match(/<title>([^<]*)<\/title>/)?.[1];
  if (titles.has(t)) bad.push('duplicate-title');
  titles.add(t);
  if (bad.length) { console.error('FAIL', r, bad.join(',')); fail++; } else console.log('ok  ', r);
}
for (const f of files) { if (!existsSync(join(dist, f))) { console.error('MISSING', f); fail++; } else console.log('ok  ', '/' + f); }
const sm = existsSync(join(dist, 'sitemap-0.xml')) ? readFileSync(join(dist, 'sitemap-0.xml'), 'utf8') : '';
for (const r of routes) if (!sm.includes(r === '/' ? '/</loc>' : r + '</loc>')) { console.error('NOT IN SITEMAP', r); fail++; }
console.log(fail ? `\n${fail} problem(s)` : `\nAll ${routes.length} routes + ${files.length} files verified.`);
process.exit(fail ? 1 : 0);
