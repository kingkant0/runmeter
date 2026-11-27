import { compareAll, sanitize, toQuery, fromQuery, type WorkloadInput, type WorkflowVendor } from '../lib/tco';
import { renderResults } from '../lib/render';

interface Cfg { vendors: WorkflowVendor[]; input: WorkloadInput; syncUrl: boolean; campaign: string }

function readForm(form: HTMLFormElement, base: WorkloadInput): WorkloadInput {
  const fd = new FormData(form);
  const mk = form.querySelector<HTMLInputElement>('[name=makeTeamsForMultipleSeats]');
  return sanitize({
    runs: Number(fd.get('runs')),
    steps: Number(fd.get('steps')),
    trigger: fd.get('trigger') as WorkloadInput['trigger'],
    pollMinutes: Number(fd.get('pollMinutes') ?? base.pollMinutes),
    workflows: Number(fd.get('workflows')),
    seats: Number(fd.get('seats')),
    billing: fd.get('billing') as WorkloadInput['billing'],
    makeTeamsForMultipleSeats: mk ? mk.checked : true,
  });
}

function writeForm(form: HTMLFormElement, i: WorkloadInput) {
  const set = (n: string, v: string) => { const el = form.elements.namedItem(n); if (el && 'value' in el && !(el instanceof RadioNodeList)) (el as HTMLInputElement).value = v; };
  set('runs', String(i.runs));
  set('steps', String(i.steps));
  set('pollMinutes', String(i.pollMinutes));
  set('workflows', String(i.workflows));
  set('seats', String(i.seats));
  form.querySelectorAll<HTMLInputElement>('[name=trigger]').forEach((r) => (r.checked = r.value === i.trigger));
  form.querySelectorAll<HTMLInputElement>('[name=billing]').forEach((r) => (r.checked = r.value === i.billing));
  const mk = form.querySelector<HTMLInputElement>('[name=makeTeamsForMultipleSeats]');
  if (mk) mk.checked = i.makeTeamsForMultipleSeats !== false;
}

export function mountCalculators() {
  document.querySelectorAll<HTMLElement>('[data-calc]').forEach((root) => {
    if (root.dataset.mounted) return;
    root.dataset.mounted = '1';
    const cfg = JSON.parse(root.dataset.calc!) as Cfg;
    const form = root.querySelector<HTMLFormElement>('form')!;
    const out = root.querySelector<HTMLElement>('[data-out]')!;
    const poll = root.querySelector<HTMLElement>('.poll');
    const stepsOut = form.querySelector('output[name=stepsOut]');
    const status = root.querySelector<HTMLElement>('.share-status');

    const update = (push = true) => {
      const i = readForm(form, cfg.input);
      if (poll) poll.hidden = i.trigger !== 'polling';
      if (stepsOut) stepsOut.textContent = String(i.steps);
      out.innerHTML = renderResults(compareAll(i, cfg.vendors), { campaign: cfg.campaign, billing: i.billing });
      if (cfg.syncUrl && push) history.replaceState(null, '', `${location.pathname}?${toQuery(i)}${location.hash}`);
      return i;
    };

    if (cfg.syncUrl && location.search) {
      writeForm(form, fromQuery(location.search, cfg.input));
      update(false);
    }
    form.addEventListener('input', () => update());
    form.addEventListener('change', () => update());
    root.querySelectorAll<HTMLButtonElement>('[data-preset]').forEach((b) =>
      b.addEventListener('click', () => {
        writeForm(form, sanitize(JSON.parse(b.dataset.preset!)));
        root.querySelectorAll('[data-preset]').forEach((x) => x.removeAttribute('aria-pressed'));
        b.setAttribute('aria-pressed', 'true');
        update();
      }),
    );
    root.querySelector('[data-share]')?.addEventListener('click', async () => {
      const i = update();
      const url = `${location.origin}${location.pathname}?${toQuery(i)}`;
      try { await navigator.clipboard.writeText(url); if (status) status.textContent = 'Link copied'; }
      catch { if (status) status.textContent = url; }
      setTimeout(() => { if (status && status.textContent === 'Link copied') status.textContent = ''; }, 2500);
    });
  });
}
