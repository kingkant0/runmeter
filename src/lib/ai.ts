/**
 * AI-agent cost estimator: separates FIXED platform subscription from METERED model spend.
 */
import { botpress, zapier, n8n, EUR_TO_USD, type Billing } from '../data/pricing';

export interface AgentInput {
  conversations: number; // per month
  messagesPerConversation: number; // end-user messages (agent turns)
  llmCallsPerMessage: number;
  inputTokensPerCall: number;
  outputTokensPerCall: number;
  /** USD per 1M input tokens of YOUR chosen model (enter the provider's published rate). */
  inPricePerM: number;
  outPricePerM: number;
  /** Zapier Agents activities per agent turn (knowledge lookups + actions + searches). */
  activitiesPerMessage: number;
  seats: number;
  billing: Billing;
}

export const DEFAULT_AGENT: AgentInput = {
  conversations: 1000,
  messagesPerConversation: 4,
  llmCallsPerMessage: 2,
  inputTokensPerCall: 3000,
  outputTokensPerCall: 400,
  inPricePerM: 0.4,
  outPricePerM: 1.6,
  activitiesPerMessage: 2,
  seats: 2,
  billing: 'annual',
};

export interface AgentResult {
  vendor: 'botpress' | 'zapier-agents' | 'n8n';
  name: string;
  plan: string;
  priced: boolean;
  fixedUSD: number | null; // platform subscription + volume packs
  meteredUSD: number | null; // model / AI spend you pay on top
  totalUSD: number | null;
  tco12: number | null;
  unitLine: string;
  math: string[];
  notes: string[];
}

const r2 = (x: number) => Math.round(x * 100) / 100;
const fmt = (x: number) => Math.round(x).toLocaleString('en-US');

export function sanitizeAgent(a: Partial<AgentInput>): AgentInput {
  const n = (v: unknown, d: number, min: number, max: number, int = true) => {
    const x = Number(v);
    if (!Number.isFinite(x)) return d;
    const c = Math.min(max, Math.max(min, x));
    return int ? Math.round(c) : c;
  };
  const D = DEFAULT_AGENT;
  return {
    conversations: n(a.conversations, D.conversations, 0, 5_000_000),
    messagesPerConversation: n(a.messagesPerConversation, D.messagesPerConversation, 1, 200),
    llmCallsPerMessage: n(a.llmCallsPerMessage, D.llmCallsPerMessage, 0, 50),
    inputTokensPerCall: n(a.inputTokensPerCall, D.inputTokensPerCall, 0, 2_000_000),
    outputTokensPerCall: n(a.outputTokensPerCall, D.outputTokensPerCall, 0, 500_000),
    inPricePerM: n(a.inPricePerM, D.inPricePerM, 0, 1000, false),
    outPricePerM: n(a.outPricePerM, D.outPricePerM, 0, 1000, false),
    activitiesPerMessage: n(a.activitiesPerMessage, D.activitiesPerMessage, 1, 40),
    seats: n(a.seats, D.seats, 1, 10_000),
    billing: a.billing === 'monthly' ? 'monthly' : 'annual',
  };
}

/** Raw model spend for the workload, at the user's per-token rates. */
export function llmSpend(a: AgentInput) {
  const calls = a.conversations * a.messagesPerConversation * a.llmCallsPerMessage;
  const usd = (calls * (a.inputTokensPerCall * a.inPricePerM + a.outputTokensPerCall * a.outPricePerM)) / 1_000_000;
  return { calls, usd: r2(usd), perConversation: a.conversations ? usd / a.conversations : 0 };
}

export function calcBotpress(raw: Partial<AgentInput>): AgentResult {
  const a = sanitizeAgent(raw);
  const llm = llmSpend(a);
  const math: string[] = [];
  const notes: string[] = [botpress.freeCaveat];
  const cands = (['plus', 'team'] as const)
    .map((k) => botpress.plans[k])
    .filter((p) => a.seats <= p.seats)
    .map((p) => {
      const base = a.billing === 'annual' ? p.annual : p.monthly;
      const extra = Math.max(0, a.conversations - p.included);
      const packs = Math.ceil(extra / botpress.packSize);
      return { p, base, packs, packCost: packs * (p.packPrice ?? 0), fixed: base + packs * (p.packPrice ?? 0) };
    })
    .sort((x, y) => x.fixed - y.fixed);
  if (a.conversations > 10_000) notes.push('Above ~3,000 conversations/mo Botpress\'s own calculator suggests talking to sales about Enterprise volume pricing.');
  const best = cands[0];
  if (!best) return { vendor: 'botpress', name: 'Botpress', plan: 'Enterprise', priced: false, fixedUSD: null, meteredUSD: null, totalUSD: null, tco12: null, unitLine: '', math, notes };
  const billable = Math.max(a.conversations, best.p.included);
  const covered = r2(Math.min(a.conversations, billable) * botpress.aiPerConversation);
  const excess = Math.max(0, llm.usd - covered);
  const grants = Math.ceil(excess / 10);
  const metered = grants * 10;
  math.push(`Plan: ${best.p.name} ${a.billing === 'annual' ? '$' + best.p.annual + '/mo billed annually' : '$' + best.p.monthly + '/mo monthly'}; includes ${fmt(best.p.included)} conversations.`);
  if (best.packs) math.push(`Extra conversations: ${fmt(a.conversations - best.p.included)} → ${best.packs} pack(s) of 100 × $${best.p.packPrice} = $${fmt(best.packCost)}.`);
  math.push(`Model spend at your rates: ${fmt(llm.calls)} LLM calls ≈ $${llm.usd.toFixed(2)} ($${llm.perConversation.toFixed(4)}/conversation).`);
  math.push(`Botpress covers $0.10 × ${fmt(a.conversations)} conversations = $${covered.toFixed(2)}; excess $${excess.toFixed(2)} → ${grants} × $10 at-cost grant(s).`);
  notes.push('AI credit grants are at cost (zero markup) and carry over up to 12 months, so the $10 rounding is a cash-flow effect, not a loss.');
  const fixed = r2(best.fixed);
  const total = r2(fixed + metered);
  return { vendor: 'botpress', name: 'Botpress', plan: best.p.name, priced: true, fixedUSD: fixed, meteredUSD: metered, totalUSD: total, tco12: r2(total * 12), unitLine: `${fmt(a.conversations)} conversations`, math, notes };
}

export function calcZapierAgents(raw: Partial<AgentInput>): AgentResult {
  const a = sanitizeAgent(raw);
  const acts = a.conversations * a.messagesPerConversation * a.activitiesPerMessage;
  const math = [`Activities = ${fmt(a.conversations)} conversations × ${a.messagesPerConversation} turns × ${a.activitiesPerMessage} activities = ${fmt(acts)}/mo`];
  const notes = [zapier.agents.caveat, 'Model usage is bundled into activities — Zapier does not bill tokens separately for Agents.', 'Activities do not consume Zap tasks; any Zaps the agent triggers are billed in tasks separately.'];
  if (acts <= zapier.agents.free.activities) {
    math.push('Fits Agents Free (400 activities).');
    return { vendor: 'zapier-agents', name: 'Zapier Agents', plan: 'Agents Free', priced: true, fixedUSD: 0, meteredUSD: 0, totalUSD: 0, tco12: 0, unitLine: `${fmt(acts)} activities`, math, notes };
  }
  if (acts <= zapier.agents.pro.activities) {
    const fixed = zapier.agents.pro.annualPerMonth;
    math.push(`Agents Pro: 1,500 activities for $${zapier.agents.pro.annualTotal}/yr ($${fixed}/mo).`);
    if (a.billing === 'monthly') notes.unshift('Monthly-billing price not published — showing the annual price.');
    return { vendor: 'zapier-agents', name: 'Zapier Agents', plan: 'Agents Pro', priced: true, fixedUSD: fixed, meteredUSD: 0, totalUSD: fixed, tco12: zapier.agents.pro.annualTotal, unitLine: `${fmt(acts)} activities`, math, notes };
  }
  math.push('Exceeds the 1,500 activities in Agents Pro → Agents Enterprise (custom pricing).');
  return { vendor: 'zapier-agents', name: 'Zapier Agents', plan: 'Agents Enterprise', priced: false, fixedUSD: null, meteredUSD: null, totalUSD: null, tco12: null, unitLine: `${fmt(acts)} activities`, math, notes };
}

export function calcN8nAgents(raw: Partial<AgentInput>): AgentResult {
  const a = sanitizeAgent(raw);
  const ex = a.conversations * a.messagesPerConversation; // each agent turn = 1 execution
  const llm = llmSpend(a);
  const math = [`Executions = ${fmt(a.conversations)} conversations × ${a.messagesPerConversation} turns = ${fmt(ex)} (each agent turn counts as one execution)`];
  const notes = [n8n.aiNote];
  const tier = n8n.tiers.find((t) => t.executions >= ex && t.hosting === 'cloud') ?? n8n.tiers.find((t) => t.executions >= ex);
  if (!tier) {
    math.push('Over 500k executions → Enterprise (custom).');
    return { vendor: 'n8n', name: 'n8n', plan: 'Enterprise', priced: false, fixedUSD: null, meteredUSD: llm.usd, totalUSD: null, tco12: null, unitLine: `${fmt(ex)} executions`, math, notes };
  }
  if (tier.hosting === 'self-hosted') notes.push('Business is self-hosted only: add your own server costs. Gateway credits are not available self-hosted (use your own API keys).');
  const fixed = Math.round(((a.billing === 'annual' ? tier.annualEUR / 12 : tier.monthlyEUR) * EUR_TO_USD) * 100) / 100;
  math.push(`${tier.plan} ${fmt(tier.executions)} executions ≈ $${fixed}/mo (EUR × ${EUR_TO_USD}).`);
  math.push(`Model spend (BYOK or Gateway credits at provider rates): $${llm.usd.toFixed(2)}/mo.`);
  const total = r2(fixed + llm.usd);
  return { vendor: 'n8n', name: 'n8n', plan: `${tier.plan} · ${fmt(tier.executions)}`, priced: true, fixedUSD: fixed, meteredUSD: llm.usd, totalUSD: total, tco12: r2(total * 12), unitLine: `${fmt(ex)} executions`, math, notes };
}

export function compareAgents(input: Partial<AgentInput>): AgentResult[] {
  return [calcBotpress(input), calcZapierAgents(input), calcN8nAgents(input)].sort((x, y) => {
    if (x.totalUSD == null) return 1;
    if (y.totalUSD == null) return -1;
    return x.totalUSD - y.totalUSD;
  });
}

const AK: Record<keyof AgentInput, string> = {
  conversations: 'conv', messagesPerConversation: 'turns', llmCallsPerMessage: 'calls', inputTokensPerCall: 'tin', outputTokensPerCall: 'tout',
  inPricePerM: 'pin', outPricePerM: 'pout', activitiesPerMessage: 'acts', seats: 'seats', billing: 'billing',
};
export function agentToQuery(a: AgentInput) {
  const p = new URLSearchParams();
  (Object.keys(AK) as (keyof AgentInput)[]).forEach((k) => p.set(AK[k], String(a[k])));
  return p.toString();
}
export function agentFromQuery(qs: string): AgentInput {
  const p = new URLSearchParams(qs);
  const o: Record<string, unknown> = {};
  (Object.keys(AK) as (keyof AgentInput)[]).forEach((k) => { if (p.has(AK[k])) o[k] = k === 'billing' ? p.get(AK[k]) : Number(p.get(AK[k])); });
  return sanitizeAgent({ ...DEFAULT_AGENT, ...o });
}
