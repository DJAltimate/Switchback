// What the browser calls each page, so tabs, history and bookmarks tell pages apart. Pure logic, tested in Node.
const TABS = {info: '', register: 'Register', live: 'Live', schedule: 'Schedule', results: 'Results', media: 'Videos', tv: 'TV', judge: 'Judge', practice: 'Practice run', check: 'Device check',
  ck: 'Check-in', dash: 'Dashboard', checkin: 'Check-in', run: 'Run control', scores: 'Scores', prizes: 'Prizes', shine: 'Show & Shine', setup: 'Setup', vote: 'Vote'};
const PAGES = {signin: 'Sign in', bugs: 'Bugs', apply: 'Run a competition', admin: 'Admin', sponsor: 'My sponsor work', d: 'Driver card', t: 'Truck card'};
const MINE = {stats: 'My stats', badges: 'Badges', goals: 'Goals', trucks: 'Compare trucks', truck: 'Truck history', run: 'Run report', card: 'Driver card', rivals: 'Rivals', share: 'Truck card'};
const COMP = {sponsors: 'Sponsors', sounds: 'Sounds'};
// hash: the address; event and comp: names, blank until they load; tab: the event screen actually shown.
export function pageTitle(hash, {event = '', comp = '', tab = ''} = {}) {
  const p = String(hash || '').replace(/^#\/?/, '').split('/');
  const parts = p[0] === 'c' ? [TABS[tab || p[2] || 'info'], event] : p[0] === 'k' ? [COMP[p[2]], comp] : p[0] === 'me' ? [MINE[p[1]] || 'My garage'] : [PAGES[p[0]]];
  return [...parts.filter(Boolean), 'Switchback'].join(' \u00b7 ');
}
