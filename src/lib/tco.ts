/**
 * Runmeter TCO engine — pure functions, no DOM. Shared by the build (static tables,
 * crossover thresholds, FAQ numbers) and the browser calculators.
 */
import { zapier, make, n8n, EUR_TO_USD, type Billing, type VendorId } from '../data/pricing';

export type TriggerType = 'instant' | 'polling';
export type WorkflowVendor = 'zapier' | 'make' | 'n8n';

export interface WorkloadInput {
  /** Workflow runs per month that actually process data (one item per run). */
  runs: number;
  /** Action steps per run, after the trigger. */
  steps: number;
  trigger: TriggerType;
  /** Polling interval in minutes (only used when trigger === 'polling'). */
  pollMinutes: number;
  /** Active workflows (Zaps / scenarios / workflows). */
  workflows: number;
  /** Editors who build and manage automations. */
  seats: number;
  billing: Billing;
  /** Price Make Teams when seats > 1 (Make has no seat cap; team roles are Teams-only). */
  makeTeamsForMultipleSeats?: boolean;
}

export type Risk = 'low' | 'medium' | 'high' | 'n/a';

export interface VendorResult {
  vendor: WorkflowVendor;
  vendorName: string;
  plan: string;
  /** false → no self-serve plan fits (Enterprise / custom). */
  priced: boolean;
  unit: string;
  unitsUsed: number;
  unitsIncluded: number;
  headroomPct: number;
  risk: Risk;
  riskNote: string;
  /** Effective USD cost per month (annual plans: annual total / 12). */
  monthlyUSD: number | null;
  /** USD charged per billing event (month or year). */
  billedUSD: number | null;
  billedPeriod: Billing;
  tco12: number | null;
  tco36: number | null;
  /** Extra USD per month if usage spikes 20% above the modelled volume. */
  spike20USD: number | null;
  costPer1kRuns: number | null;
  math: string[];
  notes: string[];
}

const MINUTES_PER_MONTH = 30 * 24 * 60; // 43,200 — 30-day month, disclosed in /methodology

export const DEFAULT_INPUT: WorkloadInput = {
  runs: 2000,
  steps: 4,
  trigger: 'instant',
  pollMinutes: 15,
  workflows: 5,
  seats: 1,
  billing: 'annual',
  makeTeamsForMultipleSeats: true,
};

export function sanitize(input: Partial<WorkloadInput>): WorkloadInput {
  const n = (v: unknown, d: number, min: number, max: number) => {
    const x = Number(v);
    if (!Number.isFinite(x)) return d;
    return Math.min(max, Math.max(min, Math.round(x)));
  };
  return {
    runs: n(input.runs, DEFAULT_INPUT.runs, 0, 50_000_000),
    steps: n(input.steps, DEFAULT_INPUT.steps, 1, 200),
    trigger: input.trigger === 'polling' ? 'polling' : 'instant',
    pollMinutes: n(input.pollMinutes, DEFAULT_INPUT.pollMinutes, 1, 1440),
    workflows: n(input.workflows, DEFAULT_INPUT.workflows, 1, 10_000),
    seats: n(input.seats, DEFAULT_INPUT.seats, 1, 10_000),
    billing: input.billing === 'monthly' ? 'monthly' : 'annual',
    makeTeamsForMultipleSeats: input.makeTeamsForMultipleSeats !== false,
  };
}

const fmt = (x: number) => Math.round(x).toLocaleString('en-US');
const usd = (x: number) => '$' + x.toLocaleString('en-US', { minimumFractionDigits: x % 1 ? 2 : 0, maximumFractionDigits: 2 });

function riskFrom(used: number, included: number): { risk: Risk; headroomPct: number } {
  if (included <= 0) return { risk: 'n/a', headroomPct: 0 };
  const headroomPct = Math.round(((included - used) / included) * 100);
  const risk: Risk = headroomPct < 10 ? 'high' : headroomPct < 30 ? 'medium' : 'low';
  return { risk, headroomPct };
}

function finish(r: Omit<VendorResult, 'tco12' | 'tco36' | 'costPer1kRuns'>, runs: number): VendorResult {
  const m = r.monthlyUSD;
  return {
    ...r,
    tco12: m == null ? null : round2(m * 12),
    tco36: m == null ? null : round2(m * 36),
    costPer1kRuns: m == null || runs === 0 ? null : round2((m / runs) * 1000),
  };
}
const round2 = (x: number) => Math.round(x * 100) / 100;

function unpriced(vendor: WorkflowVendor, vendorName: string, unit: string, used: number, plan: string, why: string, billing: Billing, math: string[]): VendorResult {
  return finish({
    vendor, vendorName, plan, priced: false, unit, unitsUsed: used, unitsIncluded: 0, headroomPct: 0,
    risk: 'n/a', riskNote: why, monthlyUSD: null, billedUSD: null, billedPeriod: billing, spike20USD: null,
    math, notes: [why],
  }, 0);
}

/* ------------------------------------------------------------- ZAPIER ---- */
export function zapierUnits(i: WorkloadInput) {
  return i.runs * i.steps; // triggers & polling = 0 tasks
}

export function calcZapier(raw: Partial<WorkloadInput>): VendorResult {
  const i = sanitize(raw);
  const tasks = zapierUnits(i);
  const math = [
    `Tasks = runs × action steps = ${fmt(i.runs)} × ${i.steps} = ${fmt(tasks)}`,
    `Trigger checks${i.trigger === 'polling' ? ' (polling)' : ''} cost 0 tasks on Zapier.`,
  ];
  const notes: string[] = [];

  // Free plan eligibility
  const freeOk = tasks <= zapier.free.tasks && i.steps <= 1 && i.seats <= 1 && i.trigger === 'polling' && i.pollMinutes >= zapier.free.pollingMinutes;
  if (freeOk) {
    const { risk, headroomPct } = riskFrom(tasks, zapier.free.tasks);
    math.push(`Fits Free: ≤100 tasks, two-step Zaps, 15-min polling.`);
    return finish({
      vendor: 'zapier', vendorName: 'Zapier', plan: 'Free', priced: true, unit: 'tasks', unitsUsed: tasks,
      unitsIncluded: zapier.free.tasks, headroomPct, risk, riskNote: 'Free has no pay-per-task: Zaps stop at 100 tasks.',
      monthlyUSD: 0, billedUSD: 0, billedPeriod: i.billing, spike20USD: 0, math, notes,
    }, i.runs);
  }

  const needTeam = i.seats > zapier.pro.seats || (i.trigger === 'polling' && i.pollMinutes < zapier.pro.pollingMinutes);
  if (i.seats > zapier.team.seats) {
    return unpriced('zapier', 'Zapier', 'tasks', tasks, 'Enterprise', `${i.seats} editors exceeds Team's 25 seats — Enterprise is custom-priced.`, i.billing, math);
  }
  if (tasks > zapier.maxSelfServeTasks) {
    return unpriced('zapier', 'Zapier', 'tasks', tasks, 'Enterprise', 'Over 2M tasks/mo — Zapier prices this through Sales.', i.billing, math);
  }
  const plans: Array<'pro' | 'team'> = needTeam ? ['team'] : ['pro', 'team'];
  let best: { plan: 'pro' | 'team'; tier: (typeof zapier.tiers)[number]; price: number } | null = null;
  for (const p of plans) {
    for (const t of zapier.tiers) {
      if (t.tasks < tasks) continue;
      const price = p === 'pro' ? (i.billing === 'annual' ? t.proAnnual : t.proMonthly) : (i.billing === 'annual' ? t.teamAnnual : t.teamMonthly);
      if (price == null) continue;
      if (!best || price < best.price) best = { plan: p, tier: t, price };
      break; // smallest fitting tier is cheapest within a plan
    }
  }
  if (!best) return unpriced('zapier', 'Zapier', 'tasks', tasks, 'Enterprise', 'No self-serve tier fits.', i.billing, math);

  const planName = best.plan === 'pro' ? 'Professional' : 'Team';
  if (needTeam) notes.push(i.seats > 1 ? `Team required: Professional is 1 seat (you have ${i.seats}).` : `Team required for 1-minute polling (Professional polls every 2 min).`);
  const baseRate = best.price / best.tier.tasks;
  const mult = i.billing === 'annual' ? zapier.overage.multiplierAnnual : zapier.overage.multiplierMonthly;
  const overRate = baseRate * mult;
  const spikeTasks = Math.max(0, Math.ceil(tasks * 1.2) - best.tier.tasks);
  const spike = round2(spikeTasks * overRate);
  const { risk, headroomPct } = riskFrom(tasks, best.tier.tasks);
  math.push(`Smallest fitting tier: ${planName} ${fmt(best.tier.tasks)} tasks at ${usd(best.price)}/mo (${i.billing}).`);
  math.push(`Base rate ${usd(round2(baseRate * 1000))}/1k tasks; pay-per-task overage ${mult}× = ${usd(round2(overRate * 1000))}/1k tasks.`);
  if (i.trigger === 'instant') notes.push('Webhooks by Zapier (catch hooks) need a paid plan; native instant app triggers also work.');
  notes.push('Zaps pause at 3× your task subscription even with pay-per-task on.');
  const billedUSD = i.billing === 'annual' ? round2(best.price * 12) : best.price;
  return finish({
    vendor: 'zapier', vendorName: 'Zapier', plan: `${planName} · ${fmt(best.tier.tasks)} tasks`, priced: true, unit: 'tasks',
    unitsUsed: tasks, unitsIncluded: best.tier.tasks, headroomPct, risk,
    riskNote: spikeTasks > 0 ? `A 20% spike adds ${fmt(spikeTasks)} pay-per-task tasks ≈ ${usd(spike)}.` : '20% spike still fits the tier.',
    monthlyUSD: best.price, billedUSD, billedPeriod: i.billing, spike20USD: spike, math, notes,
  }, i.runs);
}

/* --------------------------------------------------------------- MAKE ---- */
export function makeUnits(i: WorkloadInput) {
  const checks = i.trigger === 'polling' ? Math.ceil(MINUTES_PER_MONTH / i.pollMinutes) * i.workflows : 0;
  const trigger = i.trigger === 'polling' ? checks : i.runs; // instant: webhook module reads 1 credit per run
  return { credits: trigger + i.runs * i.steps, checks, triggerCredits: trigger, actionCredits: i.runs * i.steps };
}

export function calcMake(raw: Partial<WorkloadInput>): VendorResult {
  const i = sanitize(raw);
  const u = makeUnits(i);
  const math = [
    i.trigger === 'polling'
      ? `Trigger checks = ${i.workflows} scenario(s) × (43,200 min ÷ ${i.pollMinutes} min) = ${fmt(u.checks)} credits (charged even when empty)`
      : `Webhook trigger = 1 credit × ${fmt(i.runs)} runs = ${fmt(u.triggerCredits)} credits`,
    `Action modules = ${fmt(i.runs)} runs × ${i.steps} steps = ${fmt(u.actionCredits)} credits`,
    `Total = ${fmt(u.credits)} credits/mo`,
  ];
  const notes: string[] = [];
  const credits = u.credits;

  const freeOk = credits <= make.free.credits && i.workflows <= make.free.activeScenarios && i.seats <= 1 && (i.trigger === 'instant' || i.pollMinutes >= make.free.minIntervalMinutes);
  if (freeOk) {
    const { risk, headroomPct } = riskFrom(credits, make.free.credits);
    math.push('Fits Free: ≤1,000 credits, ≤2 active scenarios, ≥15-min interval.');
    return finish({
      vendor: 'make', vendorName: 'Make', plan: 'Free', priced: true, unit: 'credits', unitsUsed: credits, unitsIncluded: make.free.credits,
      headroomPct, risk, riskNote: 'Scenarios stop when the 1,000 credits run out.', monthlyUSD: 0, billedUSD: 0, billedPeriod: i.billing,
      spike20USD: 0, math, notes,
    }, i.runs);
  }

  const teamsOnly = i.seats > 1 && i.makeTeamsForMultipleSeats !== false;
  const planKeys: Array<'core' | 'pro' | 'teams'> = teamsOnly ? ['teams'] : ['core', 'pro', 'teams'];
  let best: { key: 'core' | 'pro' | 'teams'; credits: number; monthly: number; billed: number; ppc: number } | null = null;
  for (const k of planKeys) {
    const plan = make[k];
    if (i.billing === 'monthly') {
      const t = plan.monthly.find((x) => x.credits >= credits);
      if (t && (!best || t.price < best.monthly)) best = { key: k, credits: t.credits, monthly: t.price, billed: t.price, ppc: t.pricePerCredit };
    } else {
      const t = plan.annual.find((x) => x.creditsPerMonth >= credits);
      if (t && (!best || t.annualPrice / 12 < best.monthly)) best = { key: k, credits: t.creditsPerMonth, monthly: round2(t.annualPrice / 12), billed: t.annualPrice, ppc: t.pricePerCredit };
    }
  }
  if (!best) return unpriced('make', 'Make', 'credits', credits, 'Enterprise', 'Over 8M credits/mo — Enterprise (custom).', i.billing, math);
  const planName = best.key === 'core' ? 'Core' : best.key === 'pro' ? 'Pro' : 'Teams';
  if (teamsOnly) notes.push(`Priced on Teams because you have ${i.seats} editors (team roles are Teams-only). Toggle this off to see Core/Pro.`);
  if (best.key !== 'core' && i.billing === 'annual') notes.push('Annual Pro/Teams credits are a 12-month pool — seasonal spikes can borrow from quieter months.');
  if (best.key === 'core' && i.billing === 'annual') notes.push('Core annual credits still reset monthly.');
  if (i.trigger === 'polling') notes.push(`Switching to an instant webhook would remove ${fmt(u.checks - i.runs > 0 ? u.checks - i.runs : 0)} idle check credits/mo.`);
  const spikeCredits = Math.max(0, Math.ceil(credits * 1.2) - best.credits);
  const spikeBundles = Math.ceil(spikeCredits / 1000);
  const spike = round2(spikeBundles * 1000 * best.ppc);
  const { risk, headroomPct } = riskFrom(credits, best.credits);
  math.push(`Smallest fitting tier: ${planName} ${fmt(best.credits)} credits/mo at ${usd(best.monthly)}/mo (${i.billing}).`);
  math.push(`Extra credits: ${usd(round2(best.ppc * 1000))} per 1,000 (your plan's fixed per-credit price).`);
  return finish({
    vendor: 'make', vendorName: 'Make', plan: `${planName} · ${fmt(best.credits)} credits`, priced: true, unit: 'credits', unitsUsed: credits,
    unitsIncluded: best.credits, headroomPct, risk,
    riskNote: spikeCredits > 0 ? `A 20% spike needs ${spikeBundles}×1k extra credits ≈ ${usd(spike)}; without them scenarios stop.` : '20% spike still fits the tier.',
    monthlyUSD: best.monthly, billedUSD: best.billed, billedPeriod: i.billing, spike20USD: spike, math, notes,
  }, i.runs);
}

/* ---------------------------------------------------------------- N8N ---- */
export function n8nUnits(i: WorkloadInput) {
  return i.runs; // one execution per run; empty polls are free
}

export function calcN8n(raw: Partial<WorkloadInput>): VendorResult {
  const i = sanitize(raw);
  const ex = n8nUnits(i);
  const math = [
    `Executions = runs = ${fmt(ex)} (step count is irrelevant: ${i.steps} steps still = 1 execution)`,
    i.trigger === 'polling' ? 'Polls that find no new data do not count as executions.' : 'Each accepted webhook request = 1 execution.',
    `Prices are in EUR; converted at ${EUR_TO_USD} USD/EUR (n8n's own € / $ ratio).`,
  ];
  const notes: string[] = [];
  const cloud = n8n.tiers.filter((t) => t.hosting === 'cloud');
  const business = n8n.tiers.filter((t) => t.hosting === 'self-hosted');
  let tier = cloud.find((t) => t.executions >= ex);
  if (!tier) {
    tier = business.find((t) => t.executions >= ex);
    if (tier) notes.push('Above 50k executions n8n Cloud self-serve tops out; Business is self-hosted only — add your own server costs.');
  }
  if (!tier) return unpriced('n8n', 'n8n', 'executions', ex, 'Enterprise', 'Over 500k executions/mo — Enterprise (custom).', i.billing, math);
  const eur = i.billing === 'annual' ? tier.annualEUR / 12 : tier.monthlyEUR;
  const monthly = round2(eur * EUR_TO_USD);
  const billed = round2((i.billing === 'annual' ? tier.annualEUR : tier.monthlyEUR) * EUR_TO_USD);
  const { risk, headroomPct } = riskFrom(ex, tier.executions);
  const spikeEx = Math.max(0, Math.ceil(ex * 1.2) - tier.executions);
  let spike = 0;
  let riskNote = '20% spike still fits the tier.';
  if (spikeEx > 0) {
    if (tier.plan === 'Business') {
      spike = round2(Math.ceil(spikeEx / 300_000) * 4800);
      riskNote = `A 20% spike adds ${fmt(spikeEx)} executions; Business overage is $4,800 per 300k block.`;
    } else {
      const next = [...cloud, ...business].find((t) => t.executions >= Math.ceil(ex * 1.2));
      if (next) {
        const nextM = (i.billing === 'annual' ? next.annualEUR / 12 : next.monthlyEUR) * EUR_TO_USD;
        spike = round2(nextM - monthly);
        riskNote = `${tier.plan} is capped (no overage) — a 20% spike means upgrading to ${next.plan} ${fmt(next.executions)}${next.hosting === 'self-hosted' ? ' (self-hosted)' : ''} (+$${fmt(spike)}/mo).`;
      } else riskNote = 'A 20% spike exceeds self-serve tiers.';
    }
  }
  math.push(`Smallest fitting tier: ${tier.plan} ${fmt(tier.executions)} executions at €${round2(eur)}/mo ≈ ${usd(monthly)}/mo (${i.billing}).`);
  if (tier.plan === 'Starter' && i.seats > 1) notes.push('Starter has 1 shared project; Pro adds 3 projects, project editors and admin roles.');
  if (typeof tier.concurrency === 'number') notes.push(`Concurrency limit: ${tier.concurrency} simultaneous executions (extra runs queue).`);
  return finish({
    vendor: 'n8n', vendorName: 'n8n', plan: `${tier.plan} · ${fmt(tier.executions)} executions${tier.hosting === 'self-hosted' ? ' (self-hosted)' : ''}`,
    priced: true, unit: 'executions', unitsUsed: ex, unitsIncluded: tier.executions, headroomPct, risk, riskNote,
    monthlyUSD: monthly, billedUSD: billed, billedPeriod: i.billing, spike20USD: spike, math, notes,
  }, i.runs);
}

export const calculators: Record<WorkflowVendor, (i: Partial<WorkloadInput>) => VendorResult> = {
  zapier: calcZapier,
  make: calcMake,
  n8n: calcN8n,
};

export function compareAll(input: Partial<WorkloadInput>, vendorsList: WorkflowVendor[] = ['zapier', 'make', 'n8n']): VendorResult[] {
  const res = vendorsList.map((v) => calculators[v](input));
  return res.sort((a, b) => {
    if (a.monthlyUSD == null && b.monthlyUSD == null) return 0;
    if (a.monthlyUSD == null) return 1;
    if (b.monthlyUSD == null) return -1;
    return a.monthlyUSD - b.monthlyUSD;
  });
}

/**
 * Smallest action-step count (1..maxSteps) at which `b` becomes strictly cheaper than `a`
 * for a fixed workload. Returns null if it never happens in range.
 */
export function stepCrossover(base: Partial<WorkloadInput>, a: WorkflowVendor, b: WorkflowVendor, maxSteps = 40): number | null {
  for (let s = 1; s <= maxSteps; s++) {
    const ra = calculators[a]({ ...base, steps: s });
    const rb = calculators[b]({ ...base, steps: s });
    if (rb.monthlyUSD == null) continue;
    if (ra.monthlyUSD == null || rb.monthlyUSD < ra.monthlyUSD) return s;
  }
  return null;
}

/** Smallest monthly run volume (from a ladder) at which `b` becomes strictly cheaper than `a`. */
export const RUN_LADDER = [100, 250, 500, 750, 1000, 1500, 2000, 3000, 5000, 7500, 10000, 15000, 20000, 30000, 50000, 75000, 100000, 200000, 500000];
export function runCrossover(base: Partial<WorkloadInput>, a: WorkflowVendor, b: WorkflowVendor): number | null {
  for (const r of RUN_LADDER) {
    const ra = calculators[a]({ ...base, runs: r });
    const rb = calculators[b]({ ...base, runs: r });
    if (rb.monthlyUSD == null) continue;
    if (ra.monthlyUSD == null || rb.monthlyUSD < ra.monthlyUSD) return r;
  }
  return null;
}

/* ------------------------------------------------------- URL STATE ---- */
const KEYS: Record<keyof WorkloadInput, string> = {
  runs: 'runs', steps: 'steps', trigger: 'trigger', pollMinutes: 'poll', workflows: 'wf', seats: 'seats', billing: 'billing', makeTeamsForMultipleSeats: 'mkteams',
};
export function toQuery(i: WorkloadInput): string {
  const p = new URLSearchParams();
  p.set(KEYS.runs, String(i.runs));
  p.set(KEYS.steps, String(i.steps));
  p.set(KEYS.trigger, i.trigger);
  if (i.trigger === 'polling') p.set(KEYS.pollMinutes, String(i.pollMinutes));
  p.set(KEYS.workflows, String(i.workflows));
  p.set(KEYS.seats, String(i.seats));
  p.set(KEYS.billing, i.billing);
  if (i.makeTeamsForMultipleSeats === false) p.set(KEYS.makeTeamsForMultipleSeats, '0');
  return p.toString();
}
export function fromQuery(qs: string, fallback: WorkloadInput = DEFAULT_INPUT): WorkloadInput {
  const p = new URLSearchParams(qs);
  if (![...p.keys()].some((k) => Object.values(KEYS).includes(k))) return sanitize(fallback);
  return sanitize({
    runs: p.has(KEYS.runs) ? Number(p.get(KEYS.runs)) : fallback.runs,
    steps: p.has(KEYS.steps) ? Number(p.get(KEYS.steps)) : fallback.steps,
    trigger: (p.get(KEYS.trigger) as TriggerType) ?? fallback.trigger,
    pollMinutes: p.has(KEYS.pollMinutes) ? Number(p.get(KEYS.pollMinutes)) : fallback.pollMinutes,
    workflows: p.has(KEYS.workflows) ? Number(p.get(KEYS.workflows)) : fallback.workflows,
    seats: p.has(KEYS.seats) ? Number(p.get(KEYS.seats)) : fallback.seats,
    billing: (p.get(KEYS.billing) as Billing) ?? fallback.billing,
    makeTeamsForMultipleSeats: p.get(KEYS.makeTeamsForMultipleSeats) !== '0',
  });
}

export type { VendorId };

export interface FlipResult {
  /** Cheaper vendor at the start of the searched range (null = tie or both unpriced). */
  start: WorkflowVendor | null;
  /** First value where the other vendor becomes strictly cheaper (null = no flip in range). */
  flipAt: number | null;
  flipTo: WorkflowVendor | null;
}

/** Walk a dimension (steps or runs) and report who is cheaper at the start and where it first flips. */
export function flipAlong(base: Partial<WorkloadInput>, a: WorkflowVendor, b: WorkflowVendor, dim: 'steps' | 'runs'): FlipResult {
  const values = dim === 'steps' ? Array.from({ length: 40 }, (_, k) => k + 1) : RUN_LADDER;
  const cheaper = (v: number): WorkflowVendor | null => {
    const ra = calculators[a]({ ...base, [dim]: v });
    const rb = calculators[b]({ ...base, [dim]: v });
    if (ra.monthlyUSD == null && rb.monthlyUSD == null) return null;
    if (ra.monthlyUSD == null) return b;
    if (rb.monthlyUSD == null) return a;
    return ra.monthlyUSD < rb.monthlyUSD ? a : rb.monthlyUSD < ra.monthlyUSD ? b : null;
  };
  const start = cheaper(values[0]);
  for (const v of values.slice(1)) {
    const c = cheaper(v);
    if (c && c !== start) return { start, flipAt: v, flipTo: c };
  }
  return { start, flipAt: null, flipTo: null };
}
