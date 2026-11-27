#!/usr/bin/env node
/**
 * Weekly pricing diff. Fetches each vendor's official pricing source, extracts the numbers
 * Runmeter depends on, and compares them with the committed snapshots in src/data/snapshots.
 *
 *   node scripts/snapshot-pricing.mjs           # report only (exit 1 if anything changed)
 *   node scripts/snapshot-pricing.mjs --write   # also write fresh snapshots to src/data/snapshots/latest/
 *
 * A change should then be reviewed, applied to src/data/pricing.ts + snapshots, and logged in
 * src/data/changelog.ts with the date, old → new values, and source URL.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';
const snap = (f) => JSON.parse(readFileSync(new URL(`../src/data/snapshots/${f}`, import.meta.url)));
const get = async (url, json = false) => {
  const r = await fetch(url, { headers: { 'user-agent': UA, accept: json ? 'application/json' : 'text/html,text/markdown,*/*' } });
  if (!r.ok) throw new Error(`${url} → HTTP ${r.status}`);
  return json ? r.json() : r.text();
};
const changes = [];
const latest = {};

async function make() {
  const d = await get('https://www.make.com/api/cashier/public/products?type=PLAN&countryCode=US', true);
  const out = {};
  for (const p of d.products) {
    const n = p.name.en.toLowerCase();
    const m = [], a = [];
    for (const pr of p.prices) {
      const ops = pr.config.operations, rp = pr.config.restartPeriod;
      if (pr.period === 'month') m.push({ credits: ops, price: pr.price, pricePerCredit: Number(pr.pricePerCredit) });
      else a.push({ creditsPerMonth: rp === '1 year' ? ops / 12 : ops, creditsPerTerm: ops, annualPrice: pr.price, restart: rp, pricePerCredit: Number(pr.pricePerCredit) });
    }
    out[n] = { monthly: m.sort((x, y) => x.credits - y.credits), annual: a.sort((x, y) => x.creditsPerMonth - y.creditsPerMonth) };
  }
  latest.make_tiers = out;
  const old = snap('make_tiers.json');
  for (const plan of ['core', 'pro', 'teams']) for (const k of ['monthly', 'annual']) {
    const a = JSON.stringify(old[plan]?.[k]), b = JSON.stringify(out[plan]?.[k]);
    if (a !== b) changes.push(`Make ${plan} ${k} tiers changed`);
  }
}

async function zapier() {
  const md = await get('https://zapier.com/pricing.md');
  const rows = [];
  for (const line of md.split('\n')) {
    const m = line.match(/^\| ([\d,]+)(?: ¹)? \| (\$[\d,.]+|Free) \| (\$[\d,.]+|Free) \| (\$[\d,.]+|—) \| (\$[\d,.]+|—) \|/);
    if (!m) continue;
    const f = (s) => (s === '—' ? null : s === 'Free' ? 0 : Number(s.replace(/[$,]/g, '')));
    rows.push({ tasks: Number(m[1].replace(/,/g, '')), proAnnual: f(m[2]), proMonthly: f(m[3]), teamAnnual: f(m[4]), teamMonthly: f(m[5]) });
  }
  if (!rows.length) changes.push('Zapier: tier table not found — page format changed, check manually');
  latest.zapier_tiers = rows;
  const old = snap('zapier_tiers.json');
  if (rows.length && JSON.stringify(old) !== JSON.stringify(rows)) changes.push('Zapier task tier table changed');
  for (const needle of ['1.25×', '2.5×', '3× your task subscription', 'Free 400/mo', 'Pro 1,500/mo']) if (!md.includes(needle)) changes.push(`Zapier: expected text "${needle}" missing`);
}

async function n8n() {
  const html = await get('https://n8n.io/pricing/');
  const m = html.match(/<script[^>]*id="__NUXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (!m) { changes.push('n8n: pricing payload not found'); return; }
  const d = JSON.parse(m[1]);
  const tiers = d.filter((x) => x && typeof x === 'object' && !Array.isArray(x) && 'executions' in x && 'annualPrice' in x)
    .map((x) => ({ executions: Number(d[x.executions]), monthlyEUR: Number(d[x.price]), annualEUR: Number(d[x.annualPrice]) }))
    .filter((t) => t.executions > 0 && t.monthlyEUR > 0);
  latest.n8n_tiers = tiers;
  const expected = [[2500, 24, 240], [10000, 60, 600], [50000, 145, 1450], [40000, 800, 8000]];
  for (const [e, mo, an] of expected) {
    const t = tiers.find((x) => x.executions === e && (x.monthlyEUR === mo || Math.abs(x.monthlyEUR - mo) < 1e-9));
    if (!t || t.annualEUR !== an) changes.push(`n8n tier ${e} executions changed (expected €${mo}/mo, €${an}/yr)`);
  }
  if (!html.replace(/\\u002F/g, '/').includes('€4,000 / $4,800 per 300k')) changes.push('n8n Business overage text changed');
}

async function botpress() {
  const html = await get('https://botpress.com/pricing');
  const plus = html.match(/plus:\s*\{[^}]*baseAnnual:\s*(\d+),\s*baseMonthly:\s*(\d+),\s*included:\s*(\d+),\s*packPrice:\s*(\d+)/);
  const team = html.match(/team:\s*\{[^}]*baseAnnual:\s*(\d+),\s*baseMonthly:\s*(\d+),\s*included:\s*(\d+),\s*packPrice:\s*(\d+)/);
  latest.botpress = { plus: plus?.slice(1).map(Number), team: team?.slice(1).map(Number) };
  if (JSON.stringify(latest.botpress.plus) !== JSON.stringify([150, 189, 250, 65])) changes.push(`Botpress Plus changed: ${latest.botpress.plus}`);
  if (JSON.stringify(latest.botpress.team) !== JSON.stringify([750, 939, 1500, 50])) changes.push(`Botpress Team changed: ${latest.botpress.team}`);
  if (!html.includes('$0.10 of AI usage')) changes.push('Botpress AI allowance text changed');
}

for (const [name, fn] of Object.entries({ make, zapier, n8n, botpress })) {
  try { await fn(); console.log(`checked ${name}`); } catch (e) { changes.push(`${name}: fetch failed — ${e.message}`); }
}
if (process.argv.includes('--write')) {
  const dir = new URL('../src/data/snapshots/latest/', import.meta.url);
  mkdirSync(dir, { recursive: true });
  for (const [k, v] of Object.entries(latest)) writeFileSync(new URL(`${k}.json`, dir), JSON.stringify(v, null, 2));
  console.log('wrote', dir.pathname);
}
console.log(`\n${new Date().toISOString()} — ${changes.length ? changes.length + ' change(s):' : 'no pricing changes vs baseline.'}`);
changes.forEach((c) => console.log(' •', c));
process.exit(changes.length ? 1 : 0);
