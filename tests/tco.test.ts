import { describe, it, expect } from 'vitest';
import { calcZapier, calcMake, calcN8n, compareAll, stepCrossover, runCrossover, toQuery, fromQuery, sanitize, DEFAULT_INPUT } from '../src/lib/tco';
import { calcBotpress, calcZapierAgents, calcN8nAgents, llmSpend, sanitizeAgent, DEFAULT_AGENT } from '../src/lib/ai';

const base = { ...DEFAULT_INPUT };

describe('Zapier', () => {
  it('low volume two-step polling fits Free', () => {
    const r = calcZapier({ ...base, runs: 80, steps: 1, trigger: 'polling', pollMinutes: 15 });
    expect(r.plan).toBe('Free');
    expect(r.monthlyUSD).toBe(0);
  });
  it('multi-step forces Professional at the smallest fitting tier (annual)', () => {
    const r = calcZapier({ ...base, runs: 500, steps: 1 + 0, trigger: 'instant' });
    expect(r.unitsUsed).toBe(500);
    expect(r.plan).toContain('Professional');
    expect(r.monthlyUSD).toBe(19.99);
  });
  it('tasks = runs × steps, triggers free', () => {
    const r = calcZapier({ ...base, runs: 2000, steps: 4, trigger: 'polling', pollMinutes: 5 });
    expect(r.unitsUsed).toBe(8000);
    expect(r.unitsIncluded).toBe(10000);
    expect(r.monthlyUSD).toBe(129);
  });
  it('monthly billing uses monthly price', () => {
    const r = calcZapier({ ...base, runs: 2000, steps: 4, billing: 'monthly' });
    expect(r.monthlyUSD).toBe(193.5);
    expect(r.tco12).toBe(2322);
  });
  it('team seats force Team plan (min 2,000 tasks)', () => {
    const r = calcZapier({ ...base, runs: 100, steps: 2, seats: 3 });
    expect(r.plan).toContain('Team');
    expect(r.monthlyUSD).toBe(69);
  });
  it('1-minute polling forces Team', () => {
    const r = calcZapier({ ...base, runs: 100, steps: 2, trigger: 'polling', pollMinutes: 1 });
    expect(r.plan).toContain('Team');
  });
  it('> 25 seats or > 2M tasks is unpriced Enterprise', () => {
    expect(calcZapier({ ...base, seats: 30 }).priced).toBe(false);
    expect(calcZapier({ ...base, runs: 500_000, steps: 5 }).priced).toBe(false);
  });
  it('overage spike uses 1.25× annual base rate', () => {
    const r = calcZapier({ ...base, runs: 1000, steps: 9 }); // 9,000 tasks → 10k tier $129
    expect(r.unitsIncluded).toBe(10000);
    const rate = (129 / 10000) * 1.25;
    expect(r.spike20USD).toBeCloseTo(Math.round(800 * rate * 100) / 100, 2);
    expect(r.risk).toBe('medium'); // 10% headroom
  });
});

describe('Make', () => {
  it('instant webhook: credits = runs × (1 + steps)', () => {
    const r = calcMake({ ...base, runs: 2000, steps: 4, trigger: 'instant' });
    expect(r.unitsUsed).toBe(10000);
    expect(r.plan).toContain('Core');
    expect(r.monthlyUSD).toBe(12);
  });
  it('polling adds a credit for every check, even empty ones', () => {
    const r = calcMake({ ...base, runs: 100, steps: 2, trigger: 'polling', pollMinutes: 5, workflows: 2 });
    // checks = 2 × 43200/5 = 17,280 ; actions = 200
    expect(r.unitsUsed).toBe(17480);
    expect(r.unitsIncluded).toBe(20000);
  });
  it('tiny workload fits Free (≤1,000 credits, ≤2 scenarios)', () => {
    const r = calcMake({ ...base, runs: 100, steps: 3, trigger: 'instant', workflows: 2 });
    expect(r.plan).toBe('Free');
  });
  it('multi-seat prices Teams by default, Core when toggled off', () => {
    expect(calcMake({ ...base, seats: 3 }).plan).toContain('Teams');
    expect(calcMake({ ...base, seats: 3, makeTeamsForMultipleSeats: false }).plan).toContain('Core');
  });
  it('Core caps at 300k; above that Pro is chosen', () => {
    const r = calcMake({ ...base, runs: 50_000, steps: 7, trigger: 'instant' }); // 400k credits
    expect(r.plan).toContain('Pro');
    expect(r.unitsIncluded).toBe(500000);
    expect(r.monthlyUSD).toBe(533);
  });
  it('monthly billing price', () => {
    const r = calcMake({ ...base, runs: 2000, steps: 4, billing: 'monthly' });
    expect(r.monthlyUSD).toBe(16);
  });
  it('> 8M credits is Enterprise', () => {
    expect(calcMake({ ...base, runs: 1_000_000, steps: 10 }).priced).toBe(false);
  });
});

describe('n8n', () => {
  it('executions = runs regardless of steps', () => {
    const a = calcN8n({ ...base, runs: 2000, steps: 2 });
    const b = calcN8n({ ...base, runs: 2000, steps: 40 });
    expect(a.monthlyUSD).toBe(b.monthlyUSD);
    expect(a.unitsUsed).toBe(2000);
    expect(a.plan).toContain('Starter');
    expect(a.monthlyUSD).toBe(24); // €20 × 1.2
  });
  it('monthly Starter = €24 × 1.2', () => {
    expect(calcN8n({ ...base, runs: 2000, billing: 'monthly' }).monthlyUSD).toBe(28.8);
  });
  it('Pro 50k then Business self-hosted then Enterprise', () => {
    expect(calcN8n({ ...base, runs: 40_000 }).plan).toContain('Pro · 50,000');
    const biz = calcN8n({ ...base, runs: 60_000 });
    expect(biz.plan).toContain('Business');
    expect(biz.plan).toContain('self-hosted');
    expect(calcN8n({ ...base, runs: 600_000 }).priced).toBe(false);
  });
});

describe('Ranking & crossovers', () => {
  it('high step count: n8n beats Zapier and Make', () => {
    const r = compareAll({ ...base, runs: 5000, steps: 15, trigger: 'instant' });
    expect(r[0].vendor).toBe('n8n');
  });
  it('high run count with short workflows: Make is cheapest', () => {
    const r = compareAll({ ...base, runs: 200_000, steps: 2, trigger: 'instant', seats: 1 });
    expect(r[0].vendor).toBe('make');
  });
  it('step crossover n8n vs Zapier exists and is small at 2k runs', () => {
    const s = stepCrossover({ ...base, runs: 2000 }, 'zapier', 'n8n');
    expect(s).not.toBeNull();
    expect(s!).toBeLessThanOrEqual(2);
  });
  it('run crossover returns a ladder value or null', () => {
    const r = runCrossover({ ...base, steps: 3 }, 'zapier', 'make');
    expect(r === null || r > 0).toBe(true);
  });
  it('TCO 12/36 are monthly × 12/36', () => {
    const r = calcZapier({ ...base, runs: 2000, steps: 4 });
    expect(r.tco12).toBe(129 * 12);
    expect(r.tco36).toBe(129 * 36);
  });
});

describe('URL state', () => {
  it('round-trips', () => {
    const i = sanitize({ runs: 12345, steps: 7, trigger: 'polling', pollMinutes: 5, workflows: 9, seats: 4, billing: 'monthly', makeTeamsForMultipleSeats: false });
    expect(fromQuery(toQuery(i))).toEqual(i);
  });
  it('clamps garbage input', () => {
    const i = fromQuery('runs=-5&steps=abc&billing=weekly');
    expect(i.runs).toBe(0);
    expect(i.steps).toBe(DEFAULT_INPUT.steps);
    expect(i.billing).toBe('annual');
  });
});

describe('AI estimator', () => {
  it('llm spend math', () => {
    const a = sanitizeAgent({ ...DEFAULT_AGENT, conversations: 1000, messagesPerConversation: 4, llmCallsPerMessage: 2, inputTokensPerCall: 3000, outputTokensPerCall: 400, inPricePerM: 0.4, outPricePerM: 1.6 });
    // 8000 calls × (3000×0.4 + 400×1.6)/1e6 = 8000 × 0.00184 = 14.72
    expect(llmSpend(a).usd).toBe(14.72);
  });
  it('Botpress: base + packs, AI covered by $0.10/conversation', () => {
    const r = calcBotpress({ ...DEFAULT_AGENT, conversations: 1000, seats: 2 });
    // Plus: 150 + ceil(750/100)=8 packs × 65 = 670 ; Team: 750 → Plus cheaper
    expect(r.plan).toBe('Plus');
    expect(r.fixedUSD).toBe(670);
    expect(r.meteredUSD).toBe(0); // 14.72 < 100 covered
  });
  it('Botpress: excess AI billed in $10 grants', () => {
    const r = calcBotpress({ ...DEFAULT_AGENT, conversations: 300, outPricePerM: 60, inPricePerM: 15, seats: 1 });
    expect(r.meteredUSD! % 10).toBe(0);
    expect(r.meteredUSD!).toBeGreaterThan(0);
  });
  it('Botpress: >3 seats forces Team', () => {
    expect(calcBotpress({ ...DEFAULT_AGENT, conversations: 200, seats: 5 }).plan).toBe('Team');
  });
  it('Zapier Agents tiers: Free → Pro → Enterprise', () => {
    expect(calcZapierAgents({ ...DEFAULT_AGENT, conversations: 50, messagesPerConversation: 2, activitiesPerMessage: 2 }).plan).toBe('Agents Free');
    expect(calcZapierAgents({ ...DEFAULT_AGENT, conversations: 150, messagesPerConversation: 4, activitiesPerMessage: 2 }).totalUSD).toBe(33.33);
    expect(calcZapierAgents({ ...DEFAULT_AGENT, conversations: 1000 }).priced).toBe(false);
  });
  it('n8n agents: executions = conversations × turns, + pass-through LLM', () => {
    const r = calcN8nAgents({ ...DEFAULT_AGENT, conversations: 1000, messagesPerConversation: 4 });
    expect(r.plan).toContain('10,000');
    expect(r.fixedUSD).toBe(60);
    expect(r.meteredUSD).toBe(14.72);
  });
});
