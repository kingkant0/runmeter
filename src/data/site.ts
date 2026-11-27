export const SITE = {
  name: 'Runmeter',
  tagline: 'What your automations actually cost.',
  /** Set SITE_URL at build time once the domain is chosen (e.g. SITE_URL=https://runmeter.io npm run build). */
  url: (import.meta.env.SITE_URL as string | undefined) ?? 'https://runmeter.akaakant.workers.dev',
  description:
    'Vendor-neutral TCO calculators for Zapier, Make, n8n and AI-agent platforms. Plug in real workloads, see the plan you actually need, and every number links to the official pricing page.',
  twitter: '',
};
