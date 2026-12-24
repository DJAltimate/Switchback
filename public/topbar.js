// The buttons at the top of every page: Home and My garage, with Sound, Admin, Bugs and Sign out in one Menu.
// Someone who isn't signed in has so few buttons that they all show.
const N = {appn: 0, bugn: 0};   // applications and bugs waiting: shown on their line and, together, on Menu
const badge = (id, n) => `<b id="${id}" class="bugn" ${n ? '' : 'hidden'}>${n || ''}</b>`;
export function topButtonsHTML(user, sponsor) {
  const home = '<a class="btn sm home" href="#/">\u2302 Home</a> ', snd = '<button class="btn sm" data-a="sndpanel">\u266a Sound</button> ';
  if (!user) return home + snd + '<a class="btn sm" href="#/signin">Sign in</a>';
  return `${home}${sponsor ? '<a class="btn sm" href="#/sponsor">Sponsor</a> ' : ''}<a class="btn sm" href="#/me">My garage</a>
    <div class="acct"><button class="btn sm" data-acct aria-expanded="false" aria-controls="acctm">Menu ${badge('acctn', user.admin ? N.appn + N.bugn : 0)} \u25be</button><div class="acctm" id="acctm" hidden>
    ${snd}${user.admin ? `<a class="btn sm" href="#/admin">Admin ${badge('appn', N.appn)}</a><a class="btn sm" href="#/bugs">Bugs ${badge('bugn', N.bugn)}</a>` : ''}<button class="btn sm" data-a="out">Sign out</button></div></div>`;
}
export function setTopCount(id, n) {
  N[id] = Number(n) || 0;
  for (const [k, v] of [[id, N[id]], ['acctn', N.appn + N.bugn]]) { const b = document.getElementById(k); if (b) { b.textContent = v || ''; b.hidden = !v; } }
}
function open(on) {
  const m = document.getElementById('acctm'); if (!m || m.hidden === !on) return;
  m.hidden = !on; document.querySelector('[data-acct]').setAttribute('aria-expanded', String(on));
}
// Any tap closes it, a choice in it included; the buttons' own work happens in app.js.
document.addEventListener('click', e => { open(!!e.target.closest?.('[data-acct]') && document.getElementById('acctm').hidden); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') open(false); });
