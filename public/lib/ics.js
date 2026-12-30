// Calendar entries for a driver's registration: contest days (with the event's start and end times when set,
// otherwise all-day) plus setup day for drivers who offered to help set up. Used for the invite in the
// confirmation email (an .ics file Gmail, Outlook and Apple Mail offer to add) and the Add-to-calendar buttons.
// Every entry has a stable UID per driver and day, so a later invite with a higher SEQUENCE updates it and a
// METHOD:CANCEL invite removes it.
import {eventDays, localMs, tzOf} from './regwindow.js';
import {timesLine} from './runalerts.js';
const okDate = d => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d);
const okTime = t => typeof t === 'string' && /^\d{2}:\d{2}$/.test(t);
const nextDay = d => new Date(Date.parse(d + 'T12:00:00Z') + 864e5).toISOString().slice(0, 10);

export function calEvents(c, entry, cid) {
  const out = [], {start, end} = eventDays(c), tz = tzOf(c);
  const timed = okTime(c.dayStart) && okTime(c.dayEnd);
  if (okDate(start)) for (let d = start, n = 0; d <= end && n < 14; d = nextDay(d), n++) {
    const ev = {uid: `${cid}-${d}-${entry.uid || entry.id}@switchback`, date: d, title: c.name || 'RC crawling event', allDay: !timed};
    if (timed) { ev.startMs = localMs(d, c.dayStart, tz); ev.endMs = localMs(d, c.dayEnd, tz); if (ev.endMs <= ev.startMs) ev.endMs += 864e5; }
    out.push(ev);
  }
  if (entry.setup) (c.dates || []).filter(x => okDate(x?.date) && /set\s*-?up/i.test(x.label || '')).forEach(x =>
    out.push({uid: `${cid}-setup-${x.date}-${entry.uid || entry.id}@switchback`, date: x.date, title: `${c.name || 'Event'}: ${x.label}`, allDay: true}));
  return out;
}
const stamp = ms => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
const dateOnly = d => d.replace(/-/g, '');
const escT = s => String(s ?? '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
// Lines longer than 75 octets are folded, as the calendar format requires.
const fold = line => { const out = []; let s = line; while (s.length > 74) { out.push(s.slice(0, 74)); s = ' ' + s.slice(74); } out.push(s); return out.join('\r\n'); };
const addr = from => (/<([^>]+)>/.exec(from || '') || [, from || ''])[1].trim();

export function icsText(c, entry, {cid, site = '', method = 'REQUEST', seq = 0, organizer = '', now = Date.now(), desc = ''} = {}) {
  const evs = calEvents(c, entry, cid), url = site ? `${site}/#/c/${cid}/info` : '';
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Switchback//Events//EN', 'CALSCALE:GREGORIAN', 'METHOD:' + method];
  for (const e of evs) {
    lines.push('BEGIN:VEVENT', 'UID:' + e.uid, 'SEQUENCE:' + (Number(seq) || 0), 'DTSTAMP:' + stamp(now));
    if (e.allDay) lines.push('DTSTART;VALUE=DATE:' + dateOnly(e.date), 'DTEND;VALUE=DATE:' + dateOnly(nextDay(e.date)));
    else lines.push('DTSTART:' + stamp(e.startMs), 'DTEND:' + stamp(e.endMs));
    lines.push('SUMMARY:' + escT(e.title));
    if (c.location) lines.push('LOCATION:' + escT(c.location));
    const times = c.contestStart && e.uid.indexOf('-setup-') < 0 ? ` ${timesLine(c)}.` : '';
    lines.push('DESCRIPTION:' + escT(`${desc || `You're registered for ${c.name || 'this event'}.`}${times}${url ? ' Schedule, rules and your check-in code: ' + url : ''}`));
    if (url) lines.push('URL:' + url);
    if (organizer) lines.push('ORGANIZER;CN=' + escT(c.name || 'Switchback') + ':mailto:' + addr(organizer));
    if (entry.email) lines.push('ATTENDEE;CN=' + escT(entry.name || '') + ';ROLE=REQ-PARTICIPANT;PARTSTAT=ACCEPTED;RSVP=FALSE:mailto:' + entry.email);
    lines.push('STATUS:' + (method === 'CANCEL' ? 'CANCELLED' : 'CONFIRMED'), 'TRANSP:OPAQUE', 'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}
// One calendar file for several events (registering for several dates sends one email with one file).
// list = [{c, entry, cid, desc}]; opts as for icsText.
export function icsMany(list, opts = {}) {
  const parts = list.map(x => icsText(x.c, x.entry, {...opts, cid: x.cid, seq: x.c.calSeq || 0, desc: x.desc || ''}));
  const cut = t => { const a = t.indexOf('BEGIN:VEVENT'), b = t.lastIndexOf('END:VCALENDAR'); return a < 0 ? '' : t.slice(a, b); };
  const first = parts[0] || icsText({}, {}, opts), h = first.indexOf('BEGIN:VEVENT');
  return first.slice(0, h < 0 ? first.lastIndexOf('END:VCALENDAR') : h) + parts.map(cut).join('') + 'END:VCALENDAR\r\n';
}
// One Google Calendar link per day (Google's link takes a single event).
export function googleLinks(c, entry, cid, site = '') {
  return calEvents(c, entry, cid).map(e => {
    const dates = e.allDay ? `${dateOnly(e.date)}/${dateOnly(nextDay(e.date))}` : `${stamp(e.startMs)}/${stamp(e.endMs)}`;
    const q = new URLSearchParams({action: 'TEMPLATE', text: e.title, dates, details: [c.contestStart && e.uid.indexOf('-setup-') < 0 ? timesLine(c) + '.' : '', site ? `${site}/#/c/${cid}/info` : ''].filter(Boolean).join(' '), location: c.location || ''});
    return {date: e.date, title: e.title, url: 'https://calendar.google.com/calendar/render?' + q.toString()};
  });
}
// base64 of UTF-8 text, for email attachments (works in browsers and the Worker).
export const b64 = s => { const b = new TextEncoder().encode(s); let t = ''; for (let i = 0; i < b.length; i += 0x8000) t += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(t); };
