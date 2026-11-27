/**
 * Pure HTML renderers shared by build-time SSR and the browser islands,
 * so the first paint (and what crawlers see) is identical to the live calculator.
 */
import type { VendorResult } from './tco';
import type { AgentResult } from './ai';
import { vendorMeta } from '../data/pricing';
import { outboundUrl, outboundRel, affiliates } from '../data/affiliates';

export const esc = (s: unknown) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export const money = (x: number | null, digits = 0) =>
  x == null ? 'Custom' : '$' + x.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
export const money2 = (x: number | null) => (x == null ? 'Custom' : x % 1 === 0 ? money(x) : money(x, 2));
export const num = (x: number) => Math.round(x).toLocaleString('en-US');

const riskLabel: Record<string, string> = { low: 'Low', medium: 'Medium', high: 'High', 'n/a': '—' };

export function renderResults(results: VendorResult[], opts: { campaign?: string; billing?: string } = {}): string {
  const priced = results.filter((r) => r.monthlyUSD != null);
  const max = Math.max(1, ...priced.map((r) => r.monthlyUSD as number));
  const cheapest = priced[0];
  const priciest = priced[priced.length - 1];
  let summary = '';
  if (cheapest && priced.length > 1 && priciest !== cheapest) {
    const diff = ((priciest.monthlyUSD as number) - (cheapest.monthlyUSD as number)) * 12;
    summary = `<p class="verdict"><strong>${esc(vendorMeta[cheapest.vendor].name)}</strong> is cheapest for this workload at <strong class="num">${money2(cheapest.monthlyUSD)}/mo</strong> — <span class="num">${money(diff)}</span> a year less than ${esc(vendorMeta[priciest.vendor].name)}.</p>`;
  } else if (cheapest) {
    summary = `<p class="verdict"><strong>${esc(vendorMeta[cheapest.vendor].name)}</strong>: <strong class="num">${money2(cheapest.monthlyUSD)}/mo</strong> on ${esc(cheapest.plan)}.</p>`;
  }

  const rows = results
    .map((r, idx) => {
      const meta = vendorMeta[r.vendor];
      const usedPct = r.unitsIncluded ? Math.min(100, Math.round((r.unitsUsed / r.unitsIncluded) * 100)) : 0;
      const isBest = r === cheapest && priced.length > 1;
      const a = affiliates[r.vendor];
      return `<tr class="${isBest ? 'best' : ''}">
  <td class="rank num" data-label="Rank">${r.monthlyUSD == null ? '—' : idx + 1}</td>
  <th scope="row" class="plat"><span class="dot" style="--c:${meta.color}"></span>${esc(meta.name)}${isBest ? '<span class="tag tag-best">Cheapest</span>' : ''}<div class="sub">${esc(r.plan)}</div><a class="out" href="${esc(outboundUrl(r.vendor, opts.campaign))}" rel="${outboundRel(r.vendor)}" target="_blank">${a.status === 'non-affiliate' ? 'Official pricing' : 'Pricing'} ↗</a></th>
  <td class="num units" data-label="Usage"><div>${num(r.unitsUsed)} <span class="u">${esc(r.unit)}</span></div>
    ${r.unitsIncluded ? `<div class="meter" title="${usedPct}% of plan allowance"><span style="width:${usedPct}%"></span></div><div class="sub">of ${num(r.unitsIncluded)} included</div>` : '<div class="sub">no self-serve tier</div>'}</td>
  <td class="riskc" data-label="Risk"><span class="risk risk-${r.risk.replace('/', '')}">${riskLabel[r.risk]}</span><div class="sub">${esc(r.riskNote)}</div></td>
  <td class="num money" data-label="Monthly">${money2(r.monthlyUSD)}</td>
  <td class="num money" data-label="12-mo TCO">${money(r.tco12)}</td>
  <td class="num money" data-label="36-mo TCO">${money(r.tco36)}</td>
</tr>`;
    })
    .join('');

  const bars = results
    .map((r) => {
      const meta = vendorMeta[r.vendor];
      const w = r.monthlyUSD == null ? 100 : Math.max(1.5, ((r.monthlyUSD as number) / max) * 100);
      return `<div class="bar-row"><span class="bar-label">${esc(meta.name)}</span><span class="bar-track"><span class="bar ${r.monthlyUSD == null ? 'bar-custom' : ''}" style="width:${w}%;--c:${meta.color}"></span></span><span class="bar-val num">${r.monthlyUSD == null ? 'Custom' : money2(r.monthlyUSD) + '/mo'}</span></div>`;
    })
    .join('');

  const math = results
    .map((r) => {
      const meta = vendorMeta[r.vendor];
      return `<details class="math"><summary><span class="dot" style="--c:${meta.color}"></span>How the ${esc(meta.name)} math works</summary>
<ol>${r.math.map((m) => `<li>${esc(m)}</li>`).join('')}</ol>
${r.notes.length ? `<ul class="notes">${r.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}
<p class="src">Source: <a href="${esc(meta.sourceUrl)}" target="_blank" rel="noopener">${esc(meta.sourceUrl.replace('https://', ''))}</a> · verified 27 Nov 2026</p></details>`;
    })
    .join('');

  return `${summary}
<div class="table-wrap"><table class="results rt">
<thead><tr><th>#</th><th scope="col">Platform · required plan</th><th scope="col">Usage</th><th scope="col">Overage / upgrade risk</th><th scope="col" class="num">Monthly</th><th scope="col" class="num">12-mo TCO</th><th scope="col" class="num">36-mo TCO</th></tr></thead>
<tbody>${rows}</tbody></table></div>
<figure class="bars" aria-label="Monthly cost comparison"><figcaption>Monthly cost, ${esc(opts.billing === 'monthly' ? 'billed monthly' : 'annual billing (per-month equivalent)')}</figcaption>${bars}</figure>
<div class="math-wrap">${math}</div>`;
}

export function renderAgentResults(results: AgentResult[], campaign = 'ai-agents'): string {
  const priced = results.filter((r) => r.totalUSD != null);
  const max = Math.max(1, ...priced.map((r) => r.totalUSD as number));
  const vendorKey = (v: AgentResult['vendor']) => (v === 'zapier-agents' ? 'zapier' : v);
  const color = (v: AgentResult['vendor']) => vendorMeta[vendorKey(v)].color;
  const rows = results
    .map((r) => {
      const fixedW = r.totalUSD ? ((r.fixedUSD ?? 0) / max) * 100 : 0;
      const metW = r.totalUSD ? ((r.meteredUSD ?? 0) / max) * 100 : 0;
      return `<tr>
<th scope="row"><span class="dot" style="--c:${color(r.vendor)}"></span>${esc(r.name)}<div class="sub">${esc(r.plan)} · ${esc(r.unitLine)}</div></th>
<td class="num money">${money2(r.fixedUSD)}</td>
<td class="num money">${r.meteredUSD == null ? '—' : money2(r.meteredUSD)}</td>
<td class="num money"><strong>${money2(r.totalUSD)}</strong></td>
<td class="num money">${money(r.tco12)}</td>
<td class="split">${r.totalUSD == null ? '<span class="sub">Custom pricing</span>' : `<span class="stack"><span class="bseg fixed" style="width:${fixedW}%"></span><span class="bseg metered" style="width:${metW}%"></span></span>`}</td>
<td class="cta"><a href="${esc(outboundUrl(vendorKey(r.vendor) as 'zapier', campaign))}" rel="${outboundRel(vendorKey(r.vendor) as 'zapier')}" target="_blank">Pricing ↗</a></td>
</tr>`;
    })
    .join('');
  const math = results
    .map((r) => `<details class="math"><summary><span class="dot" style="--c:${color(r.vendor)}"></span>How the ${esc(r.name)} math works</summary><ol>${r.math.map((m) => `<li>${esc(m)}</li>`).join('')}</ol><ul class="notes">${r.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul></details>`)
    .join('');
  return `<div class="table-wrap"><table class="results agents">
<thead><tr><th scope="col">Platform · plan</th><th scope="col" class="num">Fixed / mo</th><th scope="col" class="num">Metered AI / mo</th><th scope="col" class="num">Total / mo</th><th scope="col" class="num">12-mo</th><th scope="col">Fixed <i class="k fixed"></i> vs metered <i class="k metered"></i></th><th><span class="sr-only">Link</span></th></tr></thead>
<tbody>${rows}</tbody></table></div><div class="math-wrap">${math}</div>`;
}
