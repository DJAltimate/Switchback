// The public driver card. Pure functions, tested in Node.
// driverCards/{id} is the only stats document other people can open, and only with its link: the id is random and
// can't be listed. It holds what is on the card and nothing else, copied from the driver's own stats when they turn it
// on and again when they visit. Off by default, adults only, and never anything about a youth driver.
import {summary} from './driverstats.js';

export const PARTS = [['stats', 'My numbers', 'Events, runs, wins, podiums and field beaten'], ['badges', 'My badges', 'The ones you\u2019ve unlocked'], ['trophies', 'My trophies', 'Titles, awards, Best in Show and podiums'], ['truck', 'One of my trucks', 'Its name, number, model and photo']];
export const MAX_TROPHIES = 8;
export const okId = id => /^[a-z0-9]{16,40}$/.test(String(id || ''));
export const newId = (rnd = n => crypto.getRandomValues(new Uint8Array(n))) => [...rnd(20)].map(b => 'abcdefghijklmnopqrstuvwxyz012345'[b & 31]).join('');
const cut = (s, n) => String(s || '').trim().slice(0, n);
const ord = n => n + (['th', 'st', 'nd', 'rd'][(n % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th');

// First name and last initial, like the scoreboard.
export const cardName = (first, last) => [cut(first, 40), cut(last, 40) && cut(last, 40)[0].toUpperCase() + '.'].filter(Boolean).join(' ') || 'Driver';

// Did they say they're 17 or younger the last time they registered? entries: newest first.
export const saidMinor = entries => String((entries || []).find(e => e?.form?.adult)?.form.adult || '').startsWith('No');

// Trophies, most important first: titles, season awards, Best in Show, then podiums (best place first, then newest).
export function trophies({titles = [], awards = [], shine = [], lines = []}) {
  const podiums = lines.filter(l => l.place <= 3 && l.others > 0).sort((a, b) => a.place - b.place || String(b.date).localeCompare(String(a.date)));
  return [...titles.map(t => `${t.co ? 'Co-champion' : 'Champion'}, ${t.cls}, ${t.scope}`), ...awards.map(a => `${a.name}, ${a.season}`), ...shine.filter(s => s.win).map(s => `Best in Show, ${s.event}`),
    ...podiums.map(l => `${ord(l.place)}, ${l.cls}, ${l.event}`)].map(s => cut(s, 160)).slice(0, MAX_TROPHIES);
}

// The document to publish. lines, badges, titles and awards are the account holder's own; anything else is dropped here too.
export function cardDoc({uid, name, show = {}, lines = [], badges = [], titles = [], awards = [], shine = [], truck = null}) {
  const me = uid + '#self', mine = lines.filter(l => l.driver === me), d = {uid, name: cut(name, 60)};
  if (show.stats) { const s = summary(mine); d.stats = {events: s.events, runs: s.runs, wins: s.wins, podiums: s.podiums, beat: s.beat, others: s.others}; }
  if (show.badges) d.badges = badges.filter(b => b.got).map(b => cut(b.name, 40)).slice(0, 40);
  if (show.trophies) d.trophies = trophies({titles: titles.filter(t => t.driver === me), awards, shine, lines: mine});
  if (show.truck && truck) d.truck = {name: cut(truck.name, 40), number: cut(truck.number, 3), model: cut(truck.model, 120), scale: cut(truck.scale, 8), photo: /^data:image\//.test(truck.photo || '') ? truck.photo : ''};
  return d;
}
export const fieldText = s => !s?.others ? '\u2014' : s.runs >= 5 ? Math.round(s.beat / s.others * 100) + '%' : `${s.beat} of ${s.others}`;
