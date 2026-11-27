/**
 * ONE place for every outbound vendor link.
 *
 * When an affiliate application is approved, paste the tracking link into `affiliateUrl`
 * (or the ref/partner id into `refParam`) and rebuild. Every CTA on the site reads from here,
 * and links automatically switch to rel="sponsored nofollow" once an affiliate link is present.
 */
export type AffiliateStatus = 'active-program' | 'non-affiliate';

export interface AffiliateConfig {
  vendor: 'zapier' | 'make' | 'n8n' | 'botpress';
  name: string;
  status: AffiliateStatus;
  /** Official destination used until an affiliate link is approved. */
  officialUrl: string;
  /** PASTE APPROVED AFFILIATE LINK HERE (leave '' until approved). */
  affiliateUrl: string;
  /** Optional: query param + value appended to officialUrl if the program uses a ref id instead of a link. */
  refParam: { key: string; value: string } | null;
  /** Program terms as researched (re-verify on approval). */
  programTerms: string;
  programUrl: string;
}

export const UTM = { source: 'runmeter', medium: 'referral' } as const;

export const affiliates: Record<AffiliateConfig['vendor'], AffiliateConfig> = {
  make: {
    vendor: 'make',
    name: 'Make',
    status: 'active-program',
    officialUrl: 'https://www.make.com/en/pricing',
    affiliateUrl: '', // TODO(Aman): paste approved Make affiliate link
    refParam: null,
    programTerms: '35% recurring commission for 12 months, 30-day cookie (per program page; re-verify on approval).',
    programUrl: 'https://www.make.com/affiliate',
  },
  n8n: {
    vendor: 'n8n',
    name: 'n8n',
    status: 'active-program',
    officialUrl: 'https://n8n.io/pricing/',
    affiliateUrl: '', // TODO(Aman): paste approved n8n Cloud affiliate link
    refParam: null,
    programTerms: '30% recurring commission for 12 months on n8n Cloud (per program page; re-verify on approval).',
    programUrl: 'https://n8n.io/affiliates/',
  },
  botpress: {
    vendor: 'botpress',
    name: 'Botpress',
    status: 'active-program',
    officialUrl: 'https://botpress.com/pricing',
    affiliateUrl: '', // TODO(Aman): paste approved Botpress partner link
    refParam: null,
    programTerms: '30% for 12 months, excluding pass-through AI spend (per partner page; re-verify on approval).',
    programUrl: 'https://botpress.com/partners',
  },
  zapier: {
    vendor: 'zapier',
    name: 'Zapier',
    status: 'non-affiliate',
    officialUrl: 'https://zapier.com/pricing',
    affiliateUrl: '', // Zapier's Ambassador program pays a fixed one-time reward, not a % — we link without tracking.
    refParam: null,
    programTerms: 'No percentage affiliate program. Runmeter earns nothing when you choose Zapier.',
    programUrl: 'https://zapier.com/pricing',
  },
};

export function outboundUrl(vendor: AffiliateConfig['vendor'], campaign = 'calculator'): string {
  const a = affiliates[vendor];
  if (a.affiliateUrl) return a.affiliateUrl;
  const u = new URL(a.officialUrl);
  if (a.refParam) u.searchParams.set(a.refParam.key, a.refParam.value);
  u.searchParams.set('utm_source', UTM.source);
  u.searchParams.set('utm_medium', UTM.medium);
  u.searchParams.set('utm_campaign', campaign);
  return u.toString();
}

export function outboundRel(vendor: AffiliateConfig['vendor']): string {
  return affiliates[vendor].affiliateUrl || affiliates[vendor].refParam ? 'sponsored nofollow noopener' : 'noopener';
}

export function isEarning(vendor: AffiliateConfig['vendor']): boolean {
  return Boolean(affiliates[vendor].affiliateUrl || affiliates[vendor].refParam);
}
