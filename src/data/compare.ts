import type { WorkflowVendor } from '../lib/tco';

export interface ComparePage {
  slug: string;
  vendors: WorkflowVendor[];
  title: string;
  h1: string;
  description: string;
  pairs: [WorkflowVendor, WorkflowVendor][];
  intro: string;
}

export const comparePages: ComparePage[] = [
  {
    slug: 'zapier-vs-n8n',
    vendors: ['zapier', 'n8n'],
    pairs: [['zapier', 'n8n']],
    title: 'Zapier vs n8n pricing calculator (Nov 2026): tasks vs executions',
    h1: 'Zapier vs n8n: when per-task billing loses to per-run billing',
    description: 'Interactive Zapier vs n8n cost comparison with verified 27 Nov 2026 prices: tasks vs executions, crossover step counts, 12- and 36-month TCO.',
    intro: 'Zapier bills every successful action step as a task. n8n bills one execution per workflow run, however many steps it has. The longer your workflows, the faster the gap opens — but low-volume, short Zaps can still be cheaper on Zapier.',
  },
  {
    slug: 'zapier-vs-make',
    vendors: ['zapier', 'make'],
    pairs: [['zapier', 'make']],
    title: 'Zapier vs Make pricing calculator (Nov 2026): tasks vs credits',
    h1: 'Zapier vs Make: tasks vs credits, priced on your workload',
    description: 'Compare Zapier tasks and Make credits on your real workflow volume, steps and trigger type. Verified 27 Nov 2026 pricing, crossover thresholds and TCO.',
    intro: 'Both bill per step, but differently: Zapier charges nothing for triggers and built-in tools, while Make charges 1 credit for every trigger check — even empty polls — and far less per credit. Polling-heavy workflows narrow Make\'s lead.',
  },
  {
    slug: 'make-vs-n8n',
    vendors: ['make', 'n8n'],
    pairs: [['make', 'n8n']],
    title: 'Make vs n8n pricing calculator (Nov 2026): credits vs executions',
    h1: 'Make vs n8n: cheap credits vs flat executions',
    description: 'Make credits vs n8n executions on your workload: verified 27 Nov 2026 prices, crossover thresholds, 12- and 36-month TCO and gotchas.',
    intro: 'Make is the cheapest per-step platform; n8n ignores steps entirely. Short, high-volume scenarios often favour Make; long multi-step workflows favour n8n.',
  },
  {
    slug: 'zapier-vs-make-vs-n8n',
    vendors: ['zapier', 'make', 'n8n'],
    pairs: [['zapier', 'make'], ['zapier', 'n8n'], ['make', 'n8n']],
    title: 'Zapier vs Make vs n8n: 2026 pricing calculator & TCO',
    h1: 'Zapier vs Make vs n8n: one workload, three bills',
    description: 'The three-way automation cost comparison: tasks vs credits vs executions on your workload, with verified 27 Nov 2026 prices and crossover thresholds.',
    intro: 'Three platforms, three billing units. Enter one workload and see the plan each one actually forces you onto, what it costs over 12 and 36 months, and how exposed you are to a usage spike.',
  },
  {
    slug: 'zapier-alternatives',
    vendors: ['zapier', 'make', 'n8n'],
    pairs: [['zapier', 'make'], ['zapier', 'n8n']],
    title: 'Zapier alternatives by real cost (Nov 2026): Make, n8n and when to stay',
    h1: 'Zapier alternatives, ranked by what you would actually pay',
    description: 'Is it worth leaving Zapier? Price your workload on Make and n8n with verified 27 Nov 2026 pricing — and see when staying on Zapier is the cheaper call.',
    intro: 'Most "Zapier alternatives" lists rank by features. This one ranks by your bill. Load your current Zapier workload, compare Make and n8n, and check the crossover tables before you migrate.',
  },
];
