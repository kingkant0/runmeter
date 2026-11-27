import type { WorkloadInput } from '../lib/tco';

export interface Preset { id: string; label: string; blurb: string; input: WorkloadInput }

export const presets: Preset[] = [
  {
    id: 'solo-lead-routing',
    label: 'Solo founder lead routing',
    blurb: 'Form → enrich → CRM → Slack ping. ~20 leads/day polled every 15 min.',
    input: { runs: 600, steps: 4, trigger: 'polling', pollMinutes: 15, workflows: 3, seats: 1, billing: 'annual', makeTeamsForMultipleSeats: true },
  },
  {
    id: 'growing-saas-ops',
    label: 'Growing SaaS ops',
    blurb: 'Billing, onboarding and CRM hygiene across 25 workflows, 4 builders.',
    input: { runs: 8000, steps: 6, trigger: 'instant', pollMinutes: 15, workflows: 25, seats: 4, billing: 'annual', makeTeamsForMultipleSeats: true },
  },
  {
    id: 'high-volume-webhook',
    label: 'High-volume webhook pipeline',
    blurb: 'Product events → transform → warehouse + alerts. 4k events/day.',
    input: { runs: 120000, steps: 8, trigger: 'instant', pollMinutes: 15, workflows: 10, seats: 3, billing: 'annual', makeTeamsForMultipleSeats: true },
  },
  {
    id: 'support-triage-ai',
    label: 'Support triage with AI',
    blurb: 'Ticket webhook → LLM classify → route → draft reply → log. 100 tickets/day.',
    input: { runs: 3000, steps: 7, trigger: 'instant', pollMinutes: 15, workflows: 6, seats: 3, billing: 'annual', makeTeamsForMultipleSeats: true },
  },
];

export interface UseCase {
  slug: string;
  title: string;
  h1: string;
  description: string;
  input: WorkloadInput;
  architecture: { step: string; detail: string; counts: { zapier: string; make: string; n8n: string } }[];
  assumptions: string[];
}

export const useCases: UseCase[] = [
  {
    slug: 'lead-routing',
    title: 'Lead routing automation cost: Zapier vs Make vs n8n (2026)',
    h1: 'What lead routing really costs to automate',
    description: 'A 4-step inbound lead router (form → enrichment → CRM → Slack) priced on Zapier, Make and n8n with verified 27 Nov 2026 pricing.',
    input: { runs: 1500, steps: 4, trigger: 'polling', pollMinutes: 5, workflows: 2, seats: 1, billing: 'annual', makeTeamsForMultipleSeats: true },
    architecture: [
      { step: 'Trigger: new form submission (polled every 5 min)', detail: 'Typeform / HubSpot form / Google Sheet row', counts: { zapier: '0 tasks', make: '1 credit per check', n8n: 'free when empty' } },
      { step: 'Enrich company + person', detail: 'Clearbit-style API via HTTP', counts: { zapier: '1 task', make: '1 credit', n8n: 'included' } },
      { step: 'Route by territory / score', detail: 'Filter + Paths / Router / IF node', counts: { zapier: '0 (built-in)', make: '0 (router)', n8n: 'included' } },
      { step: 'Upsert CRM contact + deal', detail: 'HubSpot / Salesforce', counts: { zapier: '2 tasks', make: '2 credits', n8n: 'included' } },
      { step: 'Notify owner in Slack', detail: 'Channel or DM', counts: { zapier: '1 task', make: '1 credit', n8n: 'included' } },
    ],
    assumptions: ['50 leads/day (1,500/mo)', '2 active workflows (router + weekly digest)', 'Polling every 5 min — switch to webhooks to eliminate idle Make checks', '1 builder'],
  },
  {
    slug: 'support-triage',
    title: 'AI support triage automation cost: Zapier vs Make vs n8n (2026)',
    h1: 'AI support ticket triage: the true monthly bill',
    description: 'Price an LLM-powered support triage workflow (classify, route, draft, log) across Zapier, Make and n8n — workflow cost plus model spend, verified 27 Nov 2026.',
    input: { runs: 3000, steps: 7, trigger: 'instant', pollMinutes: 15, workflows: 4, seats: 3, billing: 'annual', makeTeamsForMultipleSeats: true },
    architecture: [
      { step: 'Trigger: new ticket webhook', detail: 'Zendesk / Intercom / Help Scout', counts: { zapier: '0 tasks', make: '1 credit', n8n: '1 execution' } },
      { step: 'Fetch customer + plan', detail: 'CRM / billing lookup', counts: { zapier: '1 task', make: '1 credit', n8n: 'included' } },
      { step: 'LLM classify intent + urgency', detail: 'BYO model key', counts: { zapier: '1 task (BYOM tier)', make: '1 credit + your tokens', n8n: 'included + your tokens' } },
      { step: 'LLM draft reply', detail: 'Uses help-center context', counts: { zapier: '1 task (BYOM tier)', make: '1 credit + your tokens', n8n: 'included + your tokens' } },
      { step: 'Update ticket fields + assign', detail: 'Priority, tags, group', counts: { zapier: '2 tasks', make: '2 credits', n8n: 'included' } },
      { step: 'Post to Slack escalation channel', detail: 'Only urgent; modelled on every run', counts: { zapier: '1 task', make: '1 credit', n8n: 'included' } },
      { step: 'Log to warehouse / sheet', detail: 'For QA review', counts: { zapier: '1 task', make: '1 credit', n8n: 'included' } },
    ],
    assumptions: ['100 tickets/day (3,000/mo)', 'AI steps use bring-your-own-model (1 task on Zapier; Advanced/Premium Zapier models cost 3–5 tasks per step)', 'LLM token spend is extra on every platform — estimate it on /ai-agents', '3 builders'],
  },
  {
    slug: 'qa-notifications',
    title: 'QA & CI notification automation cost: Zapier vs Make vs n8n (2026)',
    h1: 'QA and CI alerts: per-build automation cost',
    description: 'Cost of routing CI/test results (GitHub Actions, Playwright, Sentry) into Slack, Jira and dashboards on Zapier, Make and n8n — verified 27 Nov 2026 pricing.',
    input: { runs: 12000, steps: 5, trigger: 'instant', pollMinutes: 15, workflows: 8, seats: 2, billing: 'annual', makeTeamsForMultipleSeats: true },
    architecture: [
      { step: 'Trigger: CI run completed webhook', detail: 'GitHub Actions / GitLab / CircleCI', counts: { zapier: '0 tasks', make: '1 credit', n8n: '1 execution' } },
      { step: 'Parse test report', detail: 'JUnit / Playwright JSON → summary', counts: { zapier: '1 task (Code)', make: '1 credit', n8n: 'included' } },
      { step: 'Filter: failures & flaky only', detail: 'Built-in filter', counts: { zapier: '0 (built-in)', make: '0 (filter on route)', n8n: 'included' } },
      { step: 'Create / update Jira issue', detail: 'Dedupe by test id', counts: { zapier: '2 tasks', make: '2 credits', n8n: 'included' } },
      { step: 'Post Slack summary', detail: 'Per-branch channel', counts: { zapier: '1 task', make: '1 credit', n8n: 'included' } },
      { step: 'Append metrics row', detail: 'Sheet / warehouse for flake trends', counts: { zapier: '1 task', make: '1 credit', n8n: 'included' } },
    ],
    assumptions: ['400 CI runs/day across repos (12,000/mo)', '5 billable action steps per run (Zapier filter is free)', 'Webhook-triggered — no polling waste', '2 builders'],
  },
];
