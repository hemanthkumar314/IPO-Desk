import {createCipheriv} from 'node:crypto';
import {cached} from './legacy-market';

const root = 'https://in.mpms.mufg.com/Initial_Offer/';
export const mufgPortal = root + 'public-issues.html';
type Issue = {clientId: string; name: string};

function session() {
  const cookies = new Map<string, string>();
  return async function request(path: string, data?: Record<string,string>) {
    const headers: Record<string,string> = {Referer: mufgPortal};
    if (cookies.size) headers.Cookie = [...cookies.values()].join('; ');
    if (data) {
      headers['Content-Type'] = 'application/json; charset=utf-8';
      headers['X-Requested-With'] = 'XMLHttpRequest';
    }
    const response = await fetch(root + path, {
      method: data ? 'POST' : 'GET', headers,
      body: data ? JSON.stringify(data) : undefined,
      redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(8500),
    });
    for (const entry of response.headers.getSetCookie()) {
      const pair = entry.split(';')[0];
      cookies.set(pair.split('=')[0], pair);
    }
    if (!response.ok) throw Error('MUFG did not respond successfully.');
    const body = await response.text();
    if (body.length > 1_000_000) throw Error('Unexpected MUFG response.');
    if (!data) return body;
    const value: unknown = JSON.parse(body)?.d;
    if (typeof value !== 'string') throw Error('Unexpected MUFG response.');
    return value;
  };
}

const field = (row: string, tag: string) => row.match(new RegExp(`<${tag}>([^<]*)</${tag}>`, 'i'))?.[1].trim();
const tables = (xml: string) => [...xml.matchAll(/<Table>([\s\S]*?)<\/Table>/gi)].map(match => match[1]);

export function getMufgCatalogue(refresh = false): Promise<{ipos: Issue[]; stale: boolean}> {
  return cached('mufg:catalogue:v1', async () => {
    const xml = await session()('IPO.aspx/GetDetails', {});
    const ipos = tables(xml).flatMap(row => {
      const clientId = field(row, 'company_id');
      const name = field(row, 'companyname')?.replace(/&amp;/g, '&').replace(/&apos;/g, "'");
      return clientId && /^\d{1,12}$/.test(clientId) && name ? [{clientId, name: name.slice(0, 160)}] : [];
    });
    if (!ipos.length) throw Error('MUFG IPO list unavailable.');
    return {ipos};
  }, refresh ? 0 : 300_000);
}

export function parseMufgResult(xml: string, pan: string) {
  const unavailable = {status:'Could not verify', shares:null} as const;
  if (!/<(?:NewDataSet|DocumentElement)\b/i.test(xml) || /<(?:Table1|Msg)\b/i.test(xml)) return unavailable;
  const rows = tables(xml);
  if (!rows.length) {
    const empty = /^(?:<\?xml[^>]*\?>\s*)?<(NewDataSet|DocumentElement)\s*(?:\/>|>\s*<\/\1>)$/i;
    return empty.test(xml.trim()) ? {status:'No application found', shares:null} as const : unavailable;
  }
  let shares = 0;
  for (const row of rows) {
    const returnedPan = field(row, 'PAN');
    if (returnedPan && /^[A-Z]{5}\d{4}[A-Z]$/i.test(returnedPan) && returnedPan.toUpperCase() !== pan) return unavailable;
    const value = field(row, 'ALLOT');
    if (!value || !/^\d{1,10}$/.test(value)) return unavailable;
    shares += Number(value);
  }
  return {status: shares > 0 ? 'Allotted' : 'Not allotted', shares} as const;
}

export async function lookupMufg(issue: Issue, pan: string, panId: string) {
  const request = session();
  const page = await request('public-issues.html');
  const active = page.replace(/<!--[^]*?-->|^\s*\/\/.*$/gm, '');
  const hiddenVerification = /<div class="input-section paddingcnd" style="display:none;">\s*<div[^>]*>\s*<input id="txtCaptch"/i;
  const requiresVerification = /captchacahr\s*(?:===?|!==?)|grecaptcha\.execute\(|turnstile\.render\(/i;
  if (!hiddenVerification.test(page) || requiresVerification.test(active)) {
    throw Error('Complete verification on the official MUFG portal.');
  }
  const challenge = await request('IPO.aspx/generateToken', {});
  if (!challenge || challenge.length > 1024) throw Error('Could not start a MUFG lookup.');
  // Encode the session token in the format expected by MUFG's public form.
  const key = Buffer.from('8080808080808080');
  const cipher = createCipheriv('aes-128-cbc', key, key);
  const token = Buffer.concat([cipher.update(challenge, 'utf8'), cipher.final()]).toString('base64');
  const xml = await request('IPO.aspx/SearchOnPan', {clientid: issue.clientId, PAN: pan, IFSC:'', CHKVAL:'1', token});
  return {
    ...parseMufgResult(xml, pan), panId, ipoId: 'mufg:' + issue.clientId,
    ipoName: issue.name, checkedAt: new Date().toISOString(), source:'MUFG' as const,
  };
}
