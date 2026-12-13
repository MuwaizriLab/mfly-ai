// ينسخ جدول المغادرة والقدوم من موقع مطار الكويت الدولي الرسمي ويحفظه في data/
// Copies the departures and arrivals boards from kuwaitairport.gov.kw into data/*.json
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';

const BASE = 'https://www.kuwaitairport.gov.kw';
const PAGES = { dep: 'departures', arr: 'arrivals' };
const TIME = /^\d{1,2}:\d{2}$/;
const FN = /^[A-Z0-9]{2,3}\s?\d{1,4}[A-Z]?$/;
const TERM = /^T\s?\d$/i;
const GATE_CODE = /^[A-Z]?\d{1,3}[A-Z]?$/;
const GATE_WORDS = ['Gate', 'البوابة', 'بوابة'];
const BELT_WORDS = ['Belt', 'Baggage', 'السير', 'سير', 'الحزام', 'سير الأمتعة'];

export function parseCard(lines) {
  const L = lines.map(s => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const out = { time: null, sched: null, city: null, fn: null, airline: null, term: null, gate: null, belt: null, status: null };
  let i = 0;
  const times = [];
  while (i < L.length && TIME.test(L[i])) times.push(L[i++]);
  if (times.length === 1) out.time = out.sched = times[0];
  else if (times.length >= 2) { out.time = times[0]; out.sched = times[1]; }
  const rest = L.slice(i);
  const fnIdx = rest.findIndex(s => FN.test(s));
  if (fnIdx >= 0) {
    out.fn = rest[fnIdx].replace(/\s/g, '');
    out.city = rest.slice(0, fnIdx).join(' ') || null;
    out.airline = rest[fnIdx + 1] && !TERM.test(rest[fnIdx + 1]) && !TIME.test(rest[fnIdx + 1]) ? rest[fnIdx + 1] : null;
  }
  const tail = rest.slice(fnIdx >= 0 ? fnIdx + (out.airline ? 2 : 1) : 0);
  const left = [];
  for (let k = 0; k < tail.length; k++) {
    const s = tail[k];
    if (TERM.test(s) && !out.term) { out.term = s.replace(/\s/g, '').toUpperCase(); continue; }
    if (TERM.test(s)) continue; // موقع ثاني للصالة يظهر بدل البوابة في الرحلات الملغاة
    if (GATE_CODE.test(s) && !out.gate) { out.gate = s; continue; }
    const gw = GATE_WORDS.find(w => s === w || s.startsWith(w + ' '));
    if (gw) { out.gate = s === gw ? (tail[++k] || null) : s.slice(gw.length).trim(); continue; }
    const bw = BELT_WORDS.find(w => s === w || s.startsWith(w + ' '));
    if (bw) { out.belt = s === bw ? (tail[++k] || null) : s.slice(bw.length).trim(); continue; }
    left.push(s);
  }
  if (out.gate && TERM.test(out.gate)) out.gate = null;
  out.status = left.join(' ') || null;
  return out;
}

async function readBoard(page, lang, kind) {
  const url = `${BASE}/${lang}/flights-info/flight-status/${PAGES[kind]}/`;
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForSelector('a[href*="flight-info?flightId="]', { timeout: 45000 });
  // اضغط "رحلات أبكر" مرة و"رحلات لاحقة" مرتين عشان يغطي الشفت كامل
  for (const [re, times] of [[/earlier|السابقة|أبكر|سابقة/i, 1], [/later|اللاحقة|لاحقة|التالية/i, 2]]) {
    for (let n = 0; n < times; n++) {
      const btn = page.getByRole('button', { name: re }).first();
      if (!(await btn.count()) || !(await btn.isVisible().catch(() => false))) break;
      const before = await page.locator('a[href*="flight-info?flightId="]').count();
      await btn.click().catch(() => {});
      await page.waitForFunction(b => document.querySelectorAll('a[href*="flight-info?flightId="]').length > b, before, { timeout: 15000 }).catch(() => {});
    }
  }
  return page.$$eval('a[href*="flight-info?flightId="]', as => as.map(a => {
    const id = new URL(a.href, location.href).searchParams.get('flightId');
    const card = a.parentElement;
    return { id, lines: (card.innerText || '').split('\n') };
  }));
}

async function main() {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ locale: 'ar-KW', timezoneId: 'Asia/Kuwait', userAgent: 'Mozilla/5.0 (FlyStaff board copy; +https://flystaff-18858.web.app)' });
  const page = await ctx.newPage();
  mkdirSync('data', { recursive: true });
  let total = 0;
  for (const kind of Object.keys(PAGES)) {
    const ar = await readBoard(page, 'ar', kind);
    const en = await readBoard(page, 'en', kind);
    const enById = new Map(en.map(x => [x.id, parseCard(x.lines)]));
    const seen = new Set();
    const flights = [];
    for (const x of ar) {
      if (!x.id || seen.has(x.id)) continue;
      seen.add(x.id);
      const a = parseCard(x.lines), e = enById.get(x.id) || {};
      flights.push({
        id: x.id, fn: a.fn || e.fn, time: a.time || e.time, sched: a.sched || e.sched,
        city: a.city, cityEn: e.city || null, airline: a.airline, airlineEn: e.airline || null,
        term: a.term || e.term, gate: a.gate || e.gate, belt: a.belt || e.belt,
        status: a.status, statusEn: e.status || null,
      });
    }
    if (!flights.length) throw new Error(`no ${kind} flights parsed`);
    total += flights.length;
    writeFileSync(`data/${kind}.json`, JSON.stringify({ updated: new Date().toISOString(), source: `${BASE}/ar/flights-info/flight-status/${PAGES[kind]}/`, flights }, null, 1));
    console.log(kind, flights.length, 'raw:', JSON.stringify(ar.slice(0, 2).map(x => x.lines)), 'parsed:', JSON.stringify(flights.slice(0, 2)));
  }
  await browser.close();
  console.log('total', total);
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch(e => { console.error(e); process.exit(1); });
