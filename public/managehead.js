// The top of every Manage screen: one line with the event's name and one row of tabs, so the work starts near the top of
// a phone. Tabs that don't fit a phone wait under More; a wide screen shows them all. esc = the app's HTML escaper.
const FIRST = 4;   // tabs a phone shows before More
const EXTRA = [['live', 'Live'], ['judge', 'Judge'], ['tv', 'TV']];   // event screens organizers hop to on contest day
export function manageHeadHTML({cid, name, tabs, tab, waiting, esc}) {
  const link = ([t, label], more) => `<a class="tab ${more ? 'mg2' : ''} ${t === tab ? 'on' : ''}" href="#/c/${esc(cid)}/${t}">${t === 'run' ? '<span class="wide">Run control</span><span class="narrow">Runs</span>' : label}</a>`;
  const first = tabs.slice(0, FIRST), rest = tabs.slice(FIRST), here = rest.find(t => t[0] === tab);
  return `<div class="mghead"><a class="btn sm" href="#/c/${esc(cid)}/info">\u2190 Event page</a><b>${esc(name)}</b></div>
    <div class="tabs subtabs" id="mgtabs">${first.map(t => link(t)).join('')}<button class="tab mgmore ${here ? 'on' : ''}" data-mgmore aria-expanded="false">${here ? here[1] : 'More' + (waiting && rest.some(t => t[0] === 'prizes') ? ` (${waiting})` : '')} \u25be</button>${rest.concat(EXTRA).map(t => link(t, true)).join('')}</div>`;
}
document.addEventListener('click', e => {
  const b = e.target.closest?.('[data-mgmore]'); if (!b) return;
  b.setAttribute('aria-expanded', String(b.parentElement.classList.toggle('open')));
});
