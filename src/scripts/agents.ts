import { compareAgents, sanitizeAgent, agentToQuery, agentFromQuery, type AgentInput } from '../lib/ai';
import { renderAgentResults } from '../lib/render';

const NUM_KEYS = ['conversations', 'messagesPerConversation', 'llmCallsPerMessage', 'activitiesPerMessage', 'inputTokensPerCall', 'outputTokensPerCall', 'inPricePerM', 'outPricePerM', 'seats'] as const;

export function mountAgentCalcs() {
  document.querySelectorAll<HTMLElement>('[data-agent-calc]').forEach((root) => {
    if (root.dataset.mounted) return;
    root.dataset.mounted = '1';
    const cfg = JSON.parse(root.dataset.agentCalc!) as { only: string[] | null; syncUrl: boolean };
    const form = root.querySelector('form')!;
    const out = root.querySelector<HTMLElement>('[data-out]')!;
    const status = root.querySelector<HTMLElement>('.share-status');
    const read = (): AgentInput => {
      const fd = new FormData(form);
      const o: Record<string, unknown> = { billing: fd.get('billing') };
      NUM_KEYS.forEach((k) => (o[k] = Number(fd.get(k))));
      return sanitizeAgent(o as Partial<AgentInput>);
    };
    const write = (a: AgentInput) => {
      NUM_KEYS.forEach((k) => { const el = form.querySelector<HTMLInputElement>(`[name=${k}]`); if (el) el.value = String(a[k]); });
      form.querySelectorAll<HTMLInputElement>('[name=billing]').forEach((r) => (r.checked = r.value === a.billing));
    };
    const update = (push = true) => {
      const a = read();
      const res = compareAgents(a).filter((r) => !cfg.only || cfg.only.includes(r.vendor));
      out.innerHTML = renderAgentResults(res);
      if (cfg.syncUrl && push) history.replaceState(null, '', `${location.pathname}?${agentToQuery(a)}`);
      return a;
    };
    if (cfg.syncUrl && location.search) { write(agentFromQuery(location.search)); update(false); }
    form.addEventListener('input', () => update());
    form.addEventListener('change', () => update());
    root.querySelector('[data-share]')?.addEventListener('click', async () => {
      const a = update();
      const url = `${location.origin}${location.pathname}?${agentToQuery(a)}`;
      try { await navigator.clipboard.writeText(url); if (status) status.textContent = 'Link copied'; } catch { if (status) status.textContent = url; }
    });
  });
}
