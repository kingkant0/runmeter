import type { ComparePage } from '../data/compare';
import { compareAll, flipAlong, DEFAULT_INPUT, type WorkflowVendor } from './tco';
import { vendorMeta, zapier, make, n8n } from '../data/pricing';
import { affiliates } from '../data/affiliates';
import { money2 } from './render';

export function buildCompare(page: ComparePage) {
  const V = page.vendors;
  const name = (v: WorkflowVendor) => vendorMeta[v].name;
  
  // Unit economics grid (annual billing, instant trigger, 1 seat, 5 workflows)
  const runsGrid = [500, 2000, 10000, 50000];
  const stepsGrid = [2, 5, 10];
  const grid = runsGrid.flatMap((runs) => stepsGrid.map((steps) => {
    const res = compareAll({ ...DEFAULT_INPUT, runs, steps, trigger: 'instant', seats: 1, workflows: 5 }, V);
    const cheapest = res.find((r) => r.monthlyUSD != null)?.vendor;
    const by = Object.fromEntries(res.map((r) => [r.vendor, r]));
    return { runs, steps, by, cheapest };
  }));
  
  // Crossovers
  const crossRuns = [1000, 5000, 20000];
  const crossSteps = [2, 4, 8];
  const inst = { ...DEFAULT_INPUT, trigger: 'instant' as const, seats: 1, workflows: 5 };
  const poll = { ...DEFAULT_INPUT, trigger: 'polling' as const, pollMinutes: 5, seats: 1, workflows: 5 };
  const pairsData = page.pairs.map(([a, b]) => ({
    a, b,
    byRuns: crossRuns.map((runs) => ({ runs, instant: flipAlong({ ...inst, runs }, a, b, 'steps'), polling: flipAlong({ ...poll, runs }, a, b, 'steps') })),
    bySteps: crossSteps.map((steps) => ({ steps, instant: flipAlong({ ...inst, steps }, a, b, 'runs'), polling: flipAlong({ ...poll, steps }, a, b, 'runs') })),
  }));
  
  // FAQ (numbers computed, not written)
  const r2k = compareAll({ ...DEFAULT_INPUT, runs: 2000, steps: 5, seats: 1 }, V);
  const cheapest2k = r2k.find((r) => r.monthlyUSD != null)!;
  const faq: { q: string; a: string }[] = [
    {
      q: `Which is cheaper, ${V.map(name).join(' or ')}?`,
      a: `It depends on steps per run and volume. For 2,000 webhook-triggered runs a month with 5 action steps on annual billing, ${name(cheapest2k.vendor)} is cheapest at ${money2(cheapest2k.monthlyUSD)}/mo (${cheapest2k.plan}). ${r2k.filter((r) => r !== cheapest2k).map((r) => `${name(r.vendor)}: ${money2(r.monthlyUSD)}/mo on ${r.plan}`).join('; ')}. Prices verified 27 Nov 2026.`,
    },
    ...pairsData.map((p) => {
      const f = p.byRuns.find((x) => x.runs === 5000)!.instant;
      const cond = '(5,000 webhook-triggered runs/month, annual billing, 1 editor)';
      let a: string;
      if (!f.start) a = `At 5,000 runs/month the two are tied or both custom-priced at 1 step ${cond}.`;
      else if (!f.flipAt) a = `${name(f.start)} is cheaper at every step count from 1 to 40 ${cond}.`;
      else a = `${name(f.start)} is cheaper up to ${f.flipAt - 1} action step${f.flipAt - 1 === 1 ? '' : 's'} per run; from ${f.flipAt} steps ${name(f.flipTo!)} is cheaper ${cond}. Plan tiers make this non-linear, so check your exact workload in the calculator.`;
      return { q: `When does ${name(p.b)} beat ${name(p.a)} on price?`, a };
    }),
    ...(V.includes('zapier') ? [{ q: 'Do Zapier triggers or polling use tasks?', a: 'No. Triggers, polling checks and built-in tools (Formatter, Filter, Paths, Delay, Looping and others) use 0 tasks. Each successful action step uses 1 task; AI by Zapier steps use 1, 3 or 5 tasks depending on model tier.' }] : []),
    ...(V.includes('make') ? [{ q: 'Do Make polling checks cost credits when nothing is new?', a: 'Yes. Make trigger modules use 1 credit per run even when they return no data, so a scenario polling every 5 minutes burns about 8,640 credits a month before doing any work. Instant webhooks avoid this.' }] : []),
    ...(V.includes('n8n') ? [{ q: 'What counts as an n8n execution?', a: 'One production run of a whole workflow, regardless of how many steps it has. Polls that find no data, manual test runs, sub-workflow calls and error workflows do not count. n8n Starter and Pro are capped (no overage fees); Business overage is €4,000 / $4,800 per extra 300,000 executions.' }] : []),
    { q: 'Is Runmeter paid by these vendors?', a: `Rankings are sorted purely by computed cost. ${V.map((v) => `${name(v)}: ${affiliates[v].status === 'non-affiliate' ? 'no percentage affiliate program — we earn nothing' : 'may become an affiliate link (Runmeter would earn a commission)'}`).join('; ')}.` },
  ];
  const ld = [{ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) }];
  
  // Unit economics headline per vendor
  const entryLine: Record<WorkflowVendor, string> = {
    zapier: `From $${zapier.tiers[0].proAnnual}/mo for 750 tasks (Professional, annual) → $${(zapier.tiers.at(-1)!.proAnnual! / 2000).toFixed(2)} per 1k tasks at 2M.`,
    make: `From $12/mo for 10,000 credits (Core, annual) = $1.20 per 1k credits → $${((make.pro.annual.at(-1)!.annualPrice / 12) / 8000).toFixed(2)} per 1k at 8M (Pro).`,
    n8n: `From €20/mo for 2,500 executions (Starter, annual) → €${((n8n.tiers[2].annualEUR / 12) / 50).toFixed(2)} per 1k executions on Pro 50k.`,
  };
  const mid = 2000;
  return { V, name, grid, pairsData, faq, ld, entryLine, mid };
}
