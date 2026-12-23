// Room calendars shared with booking sites (Airbnb, Booking.com, MakeMyTrip, Agoda, Goibibo) over iCal,
// the format every channel manager and OTA extranet accepts. Each room publishes its busy dates;
// each room can also import the sites' calendars so their bookings block the room here.
import { todayLocal } from '../shared/money.js';
import { fail } from './util.js';
import { store } from './store.js';

const http = (env) => env.fetch || fetch;
const ymd = (d) => d.replaceAll('-', '');
const fromIcs = (v) => (/^\d{8}/.test(v) ? `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6, 8)}` : '');

/** The busy dates of one room as an .ics calendar. No guest names leave the building. */
export async function icalFeed(env, key, roomId) {
  const org = key && await env.db.one('SELECT * FROM orgs WHERE public_key = ? AND suspended = 0', key);
  if (!org) fail(404, 'Not found');
  const api = store(env.db, org);
  if (!api.schema.rooms || !api.schema.stays) fail(404, 'Not found');
  const room = await api.get('rooms', String(roomId).replace(/\.ics$/, ''));
  if (!room) fail(404, 'Not found');
  const today = todayLocal();
  const stays = (await api.list('stays')).filter((s) => (s.roomId === room.id || (!s.roomId && String(s.room).trim() === String(room.name).trim()))
    && !['cancelled', 'checked-out'].includes(s.status) && s.checkOut > today && s.checkIn && s.checkOut);
  const stamp = `${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`;
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//KnightArc//Rooms//EN', 'CALSCALE:GREGORIAN', `X-WR-CALNAME:${String(room.name).replace(/[,;\n]/g, ' ')}`];
  for (const s of stays) lines.push('BEGIN:VEVENT', `UID:${s.id}@orvanta`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${ymd(s.checkIn)}`, `DTEND;VALUE=DATE:${ymd(s.checkOut)}`, 'SUMMARY:Not available', 'END:VEVENT');
  lines.push('END:VCALENDAR');
  return new Response(`${lines.join('\r\n')}\r\n`, { headers: { 'content-type': 'text/calendar; charset=utf-8', 'cache-control': 'no-store' } });
}

/** Reads VEVENTs from an .ics text: uid, start, end (dates) and summary. */
export function parseIcs(text) {
  const unfolded = String(text).replace(/\r?\n[ \t]/g, '');
  const out = [];
  for (const block of unfolded.split('BEGIN:VEVENT').slice(1)) {
    const get = (name) => (block.match(new RegExp(`^${name}(?:;[^:\\n]*)?:(.*)$`, 'm')) || [])[1]?.trim() || '';
    out.push({ uid: get('UID'), start: fromIcs(get('DTSTART')), end: fromIcs(get('DTEND')), summary: get('SUMMARY') });
  }
  return out;
}

const siteName = (url) => {
  const host = (() => { try { return new URL(url).hostname; } catch { return ''; } })();
  return [['airbnb', 'Airbnb'], ['booking.com', 'Booking.com'], ['makemytrip', 'MakeMyTrip'], ['goibibo', 'Goibibo'], ['agoda', 'Agoda'], ['expedia', 'Expedia']].find(([k]) => host.includes(k))?.[1] || host || 'Booking site';
};

/** Pulls each room's imported calendars and blocks the dates as bookings. Returns how many were added. */
export async function icalImport(env, db, org) {
  const api = store(db, org);
  if (!api.schema.rooms || !api.schema.stays) return 0;
  const today = todayLocal();
  const stays = await api.list('stays');
  const known = new Set(stays.map((s) => s.extRef).filter(Boolean));
  let added = 0;
  for (const room of await api.list('rooms')) {
    for (const url of room.icalImport || []) {
      if (!/^https:\/\//.test(url)) continue;
      let events = [];
      try { events = parseIcs(await (await http(env)(url)).text()); } catch (e) { console.error('[ical]', org.id, e.message); continue; }
      const site = siteName(url);
      for (const ev of events) {
        if (!ev.uid || ev.uid.endsWith('@orvanta') || !ev.start || !ev.end || ev.end <= today) continue;
        const ref = `${room.id}:${ev.uid}`;
        if (known.has(ref)) continue;
        known.add(ref);
        const people = await api.list('customers');
        const guest = people.find((p) => p.name === `${site} guest`) || await api.create('customers', { name: `${site} guest`, notes: 'Bookings that came in from this site’s calendar. Add the real guest when they arrive.' }, null);
        try {
          await api.create('stays', { customerId: guest.id, roomId: room.id, room: room.name, checkIn: ev.start, checkOut: ev.end, status: 'booked', channel: 'ota', rate: room.rate || 0, extRef: ref, notes: `${site}: ${ev.summary || 'reserved'}` }, null);
          added += 1;
        } catch (e) {
          // A clash means the same room is sold twice: tell the front desk at once.
          await api.create('tasks', { title: `Overbooking: ${room.name} ${ev.start} to ${ev.end} (${site})`, due: today, status: 'open', priority: 'high', notes: `${site} has a booking that clashes with one here: ${e.message}. Move one guest or close the room on ${site}.` }, null);
        }
      }
    }
  }
  return added;
}
