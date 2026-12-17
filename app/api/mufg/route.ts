import {lt, lte, sql} from 'drizzle-orm';
import {getDb} from '../../../db';
import {lookupLimits} from '../../../db/schema';
import {getMufgCatalogue, lookupMufg} from '../../../lib/mufg';

const reply = (body: unknown, status = 200) =>
  Response.json(body, {status, headers:{'Cache-Control':'no-store, private'}});

export const maxDuration = 60;

export async function GET(request: Request) {
  try { return reply(await getMufgCatalogue(new URL(request.url).searchParams.get('refresh') === '1')); }
  catch { return reply({error:'MUFG’s IPO list is temporarily unavailable.'}, 503); }
}

export async function POST(request: Request) {
  if (request.headers.get('origin') !== new URL(request.url).origin) return reply({error:'Invalid origin.'}, 403);
  if (Number(request.headers.get('content-length')) > 600) return reply({error:'Request too large.'}, 413);
  try {
    const text = await request.text();
    if (text.length > 600) return reply({error:'Request too large.'}, 413);
    const {clientId, panId, pan} = JSON.parse(text) ?? {};
    if (typeof clientId !== 'string' || !/^\d{1,12}$/.test(clientId) ||
        typeof panId !== 'string' || !/^[a-z0-9-]{1,80}$/i.test(panId) ||
        typeof pan !== 'string' || !/^[A-Z]{5}\d{4}[A-Z]$/.test(pan)) {
      return reply({error:'Select a MUFG IPO and a saved PAN.'}, 400);
    }
    const minute = Math.floor(Date.now()/60000);
    const ip = process.env.VERCEL ? request.headers.get('x-forwarded-for') : null;
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ip || 'anonymous'));
    const key = 'mufg:' + Buffer.from(digest).toString('hex') + ':' + minute;
    const db = getDb();
    const allowed = await db.insert(lookupLimits).values({key, count:1, window:minute})
      .onConflictDoUpdate({target:lookupLimits.key, set:{count:sql`"count" + 1`}, setWhere:lte(lookupLimits.count, 29)})
      .returning({count:lookupLimits.count});
    if (!allowed.length) return reply({error:'Too many checks. Wait a minute and try again.'}, 429);
    if (Math.random() < 0.02) await db.delete(lookupLimits).where(lt(lookupLimits.window, minute - 1440));
    const catalogue = await getMufgCatalogue();
    const issue = catalogue.ipos.find(ipo => ipo.clientId === clientId);
    if (!issue) return reply({error:'This IPO is unavailable in MUFG’s list.'}, 400);
    if (catalogue.stale) return reply({error:'MUFG’s live list could not be verified. Use its official portal.'}, 503);
    return reply({result:await lookupMufg(issue,pan,panId)});
  } catch {
    return reply({error:'MUFG lookup is unavailable. Try again or complete the check on the official portal.'}, 503);
  }
}
