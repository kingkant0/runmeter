/**
 * Runmeter verified pricing dataset.
 *
 * Every number below was read from the vendor's own pricing surface on 2026-11-27:
 *  - Zapier:   zapier.com/pricing (machine-readable pricing reference) + zapier.com/pricing/rates
 *  - Make:     make.com/en/pricing, prices served by Make's own public endpoint
 *              https://www.make.com/api/cashier/public/products?type=PLAN&countryCode=US
 *  - n8n:      n8n.io/pricing (plan cards + embedded pricing payload) + docs.n8n.io
 *  - Botpress: botpress.com/pricing (plan cards, JSON-LD offers and the page's own calculator config)
 *
 * Raw snapshots live in /research-snapshots and src/data/snapshots. Never hand-edit a price
 * without updating `verifiedDate`, the snapshot, and src/data/changelog.ts.
 */
import zapierTiersRaw from './snapshots/zapier_tiers.json';
import makeTiersRaw from './snapshots/make_tiers.json';

export const VERIFIED_DATE = '2026-11-27';

export type VendorId = 'zapier' | 'make' | 'n8n' | 'botpress';
export type Billing = 'annual' | 'monthly';

/* ------------------------------------------------------------------ FX ---- */
/**
 * n8n publishes Cloud prices in EUR. We convert to USD with n8n's OWN implied ratio:
 * the pricing page lists the Business overage as "€4,000 / $4,800 per 300k" → 1.20.
 * This is a disclosed assumption, not a market rate. Your card issuer may differ.
 */
export const EUR_TO_USD = 1.2;
export const EUR_TO_USD_SOURCE = 'n8n.io/pricing — Business overage "€4,000 / $4,800 per 300k" (implied 1.20)';

/* --------------------------------------------------------------- ZAPIER ---- */
export interface ZapierTier {
  tasks: number;
  proAnnual: number | null; // USD per month, billed yearly
  proMonthly: number | null; // USD per month, billed monthly
  teamAnnual: number | null;
  teamMonthly: number | null;
}

export const zapier = {
  id: 'zapier' as const,
  name: 'Zapier',
  verifiedDate: VERIFIED_DATE,
  sourceUrl: 'https://zapier.com/pricing',
  ratesUrl: 'https://zapier.com/pricing/rates',
  currency: 'USD',
  unit: 'task',
  unitPlural: 'tasks',
  unitRule:
    'Each successful action step = 1 task. Triggers, polling and built-in tools (Formatter, Filter, Paths, Delay, Looping, etc.) = 0 tasks. AI by Zapier steps: Standard 1, Advanced 3, Premium 5 tasks per step and per tool call.',
  free: { tasks: 100, price: 0, seats: 1, pollingMinutes: 15, steps: 'Two-step Zaps only (1 trigger + 1 action)', webhooks: false },
  pro: { seats: 1, pollingMinutes: 2, webhooks: true },
  team: { seats: 25, pollingMinutes: 1, webhooks: true, minTasks: 2000 },
  enterprise: { price: 'Custom', seats: 'Unlimited', note: 'Contact Sales; annual task limits instead of monthly resets.' },
  tiers: zapierTiersRaw.filter((t) => t.tasks > 100) as ZapierTier[],
  maxSelfServeTasks: 2_000_000,
  overage: {
    rule: 'Pay-per-task (opt-in toggle): extra tasks billed at a multiple of your base per-task rate. With PPT off, Zaps pause at the limit.',
    multiplierAnnual: 1.25,
    multiplierMonthly: 2.5,
    pauseCeilingMultiple: 3,
  },
  annualDiscountNote: 'Annual billing is 33% off the monthly rate. Task allowance still resets monthly on self-serve plans.',
  agents: {
    unit: 'activity',
    rule: 'Agents bill in activities, not tasks. Each trigger use, knowledge answer, action, web search/browse, or Chrome-extension message = 1 activity. Per-run cap: 10 (Free) / 40 (paid) activities.',
    free: { activities: 400, price: 0 },
    pro: { activities: 1500, annualPerMonth: 33.33, annualTotal: 400, monthly: null as number | null },
    enterprise: { activities: 'Custom', price: 'Custom' },
    caveat:
      'Zapier publishes only the annual Agents Pro price ($400/yr, shown as $33.33/mo). No monthly-billing price and no per-activity overage are shown on the default pricing view; volumes above 1,500 activities/mo route to Enterprise (custom).',
  },
  chatbots: { pro: { annualPerMonth: 13.33, bots: 5 }, advanced: { annualPerMonth: 66.67, bots: 20 } },
  mcpNote: 'Zapier MCP tool calls are free (0 tasks) until 12 p.m. ET on 5 Jan 2027; normally 2 tasks per call.',
};

/* ----------------------------------------------------------------- MAKE ---- */
export interface MakeMonthlyTier { credits: number; price: number; pricePerCredit: number }
export interface MakeAnnualTier { creditsPerMonth: number; creditsPerTerm: number; annualPrice: number; restart: string; pricePerCredit: number }
export interface MakePlanTiers { monthly: MakeMonthlyTier[]; annual: MakeAnnualTier[] }

const mk = makeTiersRaw as unknown as Record<'core' | 'pro' | 'teams', MakePlanTiers>;

export const make = {
  id: 'make' as const,
  name: 'Make',
  verifiedDate: VERIFIED_DATE,
  sourceUrl: 'https://www.make.com/en/pricing',
  apiSourceUrl: 'https://www.make.com/api/cashier/public/products?type=PLAN&countryCode=US',
  creditsHelpUrl: 'https://help.make.com/how-features-use-credits',
  currency: 'USD',
  unit: 'credit',
  unitPlural: 'credits',
  unitRule:
    'Each module operation = 1 credit (most modules). Trigger modules use 1 credit per run even when they find no new data. Router and error-handler modules are free. Some Make AI Provider features use more than 1 credit.',
  free: { credits: 1000, price: 0, activeScenarios: 2, minIntervalMinutes: 15 },
  core: { ...mk.core, maxCredits: 300_000, minIntervalMinutes: 1, activeScenarios: 'Unlimited' },
  pro: { ...mk.pro, maxCredits: 8_000_000, minIntervalMinutes: 1, activeScenarios: 'Unlimited' },
  teams: { ...mk.teams, maxCredits: 8_000_000, minIntervalMinutes: 1, activeScenarios: 'Unlimited' },
  enterprise: { price: 'Custom', note: 'Talk to sales. Adds overage protection, custom functions, enterprise apps, 24/7 support.' },
  outOfCredits:
    'Scenarios stop until credits are added. Extra credits sell in 1,000 or 10,000 bundles at your subscription\'s per-credit price, or auto-purchase 10,000 before you run out (Core, Pro, Teams).',
  creditExpiry: 'Credits expire at the end of the term. Core annual resets monthly; Pro and Teams annual credits are a yearly pool.',
  annualDiscountNote: 'Annual is labelled "Save 25%" on the pricing page.',
  seatsNote:
    'Make does not price per seat. Teams adds teams and team roles; Runmeter prices Teams when you have more than one editor (toggleable assumption).',
};

/* ------------------------------------------------------------------ N8N ---- */
export interface N8nTier { id: string; plan: 'Starter' | 'Pro' | 'Business'; executions: number; monthlyEUR: number; annualEUR: number; concurrency: number | string; hosting: 'cloud' | 'self-hosted' }

export const n8n = {
  id: 'n8n' as const,
  name: 'n8n',
  verifiedDate: VERIFIED_DATE,
  sourceUrl: 'https://n8n.io/pricing/',
  executionsDocUrl: 'https://docs.n8n.io/build/understand-workflows/understand-executions',
  gatewayDocUrl: 'https://docs.n8n.io/deploy/use-n8n-cloud/gateway-credits',
  currency: 'EUR',
  unit: 'execution',
  unitPlural: 'executions',
  unitRule:
    'One execution = one full production run of a workflow, regardless of step count or data volume. Polls that find no data, manual runs, sub-workflows and error workflows do not count. Schedule triggers count every fire; webhooks count every accepted request.',
  tiers: [
    { id: 'starter', plan: 'Starter', executions: 2_500, monthlyEUR: 24, annualEUR: 240, concurrency: 5, hosting: 'cloud' },
    { id: 'pro-10k', plan: 'Pro', executions: 10_000, monthlyEUR: 60, annualEUR: 600, concurrency: 20, hosting: 'cloud' },
    { id: 'pro-50k', plan: 'Pro', executions: 50_000, monthlyEUR: 145, annualEUR: 1450, concurrency: 50, hosting: 'cloud' },
    { id: 'business-40k', plan: 'Business', executions: 40_000, monthlyEUR: 800, annualEUR: 8000, concurrency: 'Self-hosted', hosting: 'self-hosted' },
    { id: 'business-50k', plan: 'Business', executions: 50_000, monthlyEUR: 985, annualEUR: 9852, concurrency: 'Self-hosted', hosting: 'self-hosted' },
    { id: 'business-75k', plan: 'Business', executions: 75_000, monthlyEUR: 1456, annualEUR: 14555, concurrency: 'Self-hosted', hosting: 'self-hosted' },
    { id: 'business-100k', plan: 'Business', executions: 100_000, monthlyEUR: 1726, annualEUR: 17260, concurrency: 'Self-hosted', hosting: 'self-hosted' },
    { id: 'business-150k', plan: 'Business', executions: 150_000, monthlyEUR: 2189, annualEUR: 21890, concurrency: 'Self-hosted', hosting: 'self-hosted' },
    { id: 'business-200k', plan: 'Business', executions: 200_000, monthlyEUR: 2639, annualEUR: 26390, concurrency: 'Self-hosted', hosting: 'self-hosted' },
    { id: 'business-300k', plan: 'Business', executions: 300_000, monthlyEUR: 3512, annualEUR: 35120, concurrency: 'Self-hosted', hosting: 'self-hosted' },
    { id: 'business-400k', plan: 'Business', executions: 400_000, monthlyEUR: 4381, annualEUR: 43810, concurrency: 'Self-hosted', hosting: 'self-hosted' },
    { id: 'business-500k', plan: 'Business', executions: 500_000, monthlyEUR: 5245, annualEUR: 52450, concurrency: 'Self-hosted', hosting: 'self-hosted' },
  ] as N8nTier[],
  enterprise: { price: 'Custom', note: 'Contact Sales; custom executions, hosted by n8n or self-hosted, 200+ concurrent executions.' },
  overage: {
    starterPro: 'Capped — Starter and Pro have no overage fees. Upgrade to a larger tier to run more.',
    business: '€4,000 / $4,800 per extra 300,000 executions (since 26 Oct 2026); workflows keep running.',
  },
  users: 'Unlimited users and workflows on every plan.',
  annualDiscountNote: 'Annual billing labelled "Save 17%". Annual card prices: Starter €20/mo, Pro €50/mo, Business €667/mo.',
  aiNote:
    'AI nodes and agents are included on every plan. Model usage is either BYOK (you pay your provider) or Gateway credits: a prepaid balance billed per request at the rates on n8n\'s service pricing page (Starter and Pro only). Each agent turn counts as one execution.',
  assistantCredits: 'Assistant (build helper) credits: 1,600/mo Starter; 4,000 (Pro 10k) or 9,600 (Pro 50k).',
  communityEdition: 'Self-hosted Community Edition is free (you pay your own infrastructure).',
};

/* ------------------------------------------------------------- BOTPRESS ---- */
export const botpress = {
  id: 'botpress' as const,
  name: 'Botpress',
  verifiedDate: VERIFIED_DATE,
  sourceUrl: 'https://botpress.com/pricing',
  currency: 'USD',
  unit: 'conversation',
  unitPlural: 'conversations',
  unitRule:
    'A conversation = any exchange with at least two end-user messages in the billing month (spanning two months counts twice; voice: 3 minutes = 1 conversation). AI-only and human-assisted count the same.',
  plans: {
    free: { name: 'Free', annual: 0, monthly: 0, included: 100, packPrice: null as number | null, seats: 3, aiIncluded: 0, tableRows: 1_000, hardCap: true },
    plus: { name: 'Plus', annual: 150, monthly: 189, included: 250, packPrice: 65, seats: 3, aiIncluded: 25, tableRows: 100_000, hardCap: false },
    team: { name: 'Team', annual: 750, monthly: 939, included: 1500, packPrice: 50, seats: Infinity, aiIncluded: 150, tableRows: 500_000, hardCap: false },
  },
  enterprise: { price: 'Custom', note: 'Custom conversation volume, uptime SLA, security review, voice channel.' },
  packSize: 100,
  aiPerConversation: 0.1,
  aiRule:
    'Every conversation includes $0.10 of AI (LLM) usage covered by Botpress. Beyond that, AI spend is auto-recharged in $10 credit grants sold at cost (zero markup); grants carry over up to 12 months.',
  packRule:
    'At 95% of quota a pack of 100 conversations is auto-added (cannot be turned off on paid plans). Unused pack conversations expire at month end.',
  storageAddon: { price: 40, note: '$40/mo adds 100K table rows, 1GB vector, 10GB file storage (Plus & Team).' },
  freeCaveat:
    'Botpress\'s own on-page calculator never recommends Free ("its 100 convos are a one-time trial allotment"), while the plan card reads "100 conversations, no top-ups or overages". Runmeter follows the calculator and treats Free as a trial.',
  annualDiscountNote: 'Annual billing "Save 20%". Monthly-billing prices ($189 Plus, $939 Team) come from the page\'s calculator config.',
};

export const vendors = { zapier, make, n8n, botpress };

export const vendorMeta: Record<VendorId, { name: string; color: string; unit: string; sourceUrl: string }> = {
  zapier: { name: 'Zapier', color: '#ff4f00', unit: 'tasks', sourceUrl: zapier.sourceUrl },
  make: { name: 'Make', color: '#6d00cc', unit: 'credits', sourceUrl: make.sourceUrl },
  n8n: { name: 'n8n Cloud', color: '#ea4b71', unit: 'executions', sourceUrl: n8n.sourceUrl },
  botpress: { name: 'Botpress', color: '#1f6feb', unit: 'conversations', sourceUrl: botpress.sourceUrl },
};
