/**
 * Public pricing changelog. Weekly automation: re-run scripts/snapshot-pricing.mjs, diff against
 * src/data/snapshots, and prepend an entry here for every change (vendor, field, old → new, source).
 */
export interface ChangeEntry {
  date: string;
  vendor: 'zapier' | 'make' | 'n8n' | 'botpress';
  kind: 'baseline' | 'price-change' | 'unit-change' | 'plan-change';
  summary: string;
  details: string[];
  sources: { label: string; url: string }[];
}

export const changelog: ChangeEntry[] = [
  {
    date: '2026-11-27',
    vendor: 'zapier',
    kind: 'baseline',
    summary: 'Baseline: Free 100 tasks; Professional from $19.99/mo (750 tasks, annual); Team from $69/mo (2,000 tasks, annual); 19 self-serve tiers up to 2M tasks.',
    details: [
      'Annual = 33% off monthly; task allowance resets monthly.',
      'Pay-per-task overage: 1.25× base rate (annual) / 2.5× (monthly); pause at 3× subscription.',
      'Polling: Free 15 min, Professional 2 min, Team 1 min. Seats: 1 / 1 / 25 / unlimited (Enterprise).',
      'Agents: Free 400 activities; Pro 1,500 activities at $400/yr ($33.33/mo). MCP tool calls free until 5 Jan 2027.',
      'AI by Zapier: Standard 1, Advanced 3, Premium 5 tasks per step and per tool call.',
    ],
    sources: [
      { label: 'zapier.com/pricing', url: 'https://zapier.com/pricing' },
      { label: 'zapier.com/pricing/rates', url: 'https://zapier.com/pricing/rates' },
    ],
  },
  {
    date: '2026-11-27',
    vendor: 'make',
    kind: 'baseline',
    summary: 'Baseline: Free 1,000 credits; Core $12/mo, Pro $21/mo, Teams $38/mo for 10k credits (annual); $16 / $28 / $51 monthly.',
    details: [
      'Credits are the billing unit (since 27 Aug). Triggers cost 1 credit per check even when empty; routers & error handlers free.',
      'Core tops out at 300k credits/mo; Pro & Teams to 8M credits/mo self-serve, Enterprise above.',
      'Pro & Teams annual credits are a 12-month pool; Core annual resets monthly.',
      'Extra credits in 1k/10k bundles at the plan\'s per-credit price.',
    ],
    sources: [
      { label: 'make.com/en/pricing', url: 'https://www.make.com/en/pricing' },
      { label: 'Make public products API (US)', url: 'https://www.make.com/api/cashier/public/products?type=PLAN&countryCode=US' },
      { label: 'help.make.com — how features use credits', url: 'https://help.make.com/how-features-use-credits' },
    ],
  },
  {
    date: '2026-11-27',
    vendor: 'n8n',
    kind: 'baseline',
    summary: 'Baseline (EUR): Starter €24/mo (€20 annual) 2.5k executions; Pro €60 (€50 annual) 10k or €145 (€120.83 annual) 50k; Business from €800/mo (€667 annual) 40k, self-hosted only.',
    details: [
      'Unlimited users, workflows and steps on every plan. One execution = one full workflow run.',
      'Starter & Pro capped (no overage). Business overage €4,000 / $4,800 per 300k executions (since 26 Oct 2026).',
      'Empty polls, manual runs, sub-workflows and error workflows don\'t count.',
      'AI: Gateway credits (prepaid, provider rates) on Starter/Pro or BYOK.',
    ],
    sources: [
      { label: 'n8n.io/pricing', url: 'https://n8n.io/pricing/' },
      { label: 'docs.n8n.io — understand executions', url: 'https://docs.n8n.io/build/understand-workflows/understand-executions' },
      { label: 'docs.n8n.io — gateway credits', url: 'https://docs.n8n.io/deploy/use-n8n-cloud/gateway-credits' },
    ],
  },
  {
    date: '2026-11-27',
    vendor: 'botpress',
    kind: 'baseline',
    summary: 'Baseline: Free (100 conversations); Plus $150/mo annual ($189 monthly) 250 conversations; Team $750/mo annual ($939 monthly) 1,500 conversations.',
    details: [
      'Extra conversations: $65 / 100 (Plus), $50 / 100 (Team), auto-added at 95% of quota.',
      'Every conversation includes $0.10 of AI usage; beyond that, $10 AI credit grants at cost (zero markup).',
      'Table rows: 1K / 100K / 500K; storage add-on $40/mo.',
      'Seats: 3 (Free, Plus), unlimited (Team).',
    ],
    sources: [{ label: 'botpress.com/pricing', url: 'https://botpress.com/pricing' }],
  },
];
