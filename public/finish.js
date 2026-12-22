// The step after the finish line: the course run is over, and the judge marks each bonus obstacle made or missed.
// The rules are in lib/finish.js.
import {bonusButton, MAX_AFTER} from './lib/finish.js';
let G = {};
export function initFinish(g) { G = g; }
export const afterRowsHTML = (after, buttons, two) => { const b = bonusButton(buttons);
  return [...after].map((v, i) => { const name = after.length > 1 ? `Bonus obstacle ${i + 1}` : 'Bonus obstacle', o = (k, txt, cls) => `<button class="btn ${v === k ? cls : ''}" data-a="bmark" data-i="${i}" data-v="${k}" aria-pressed="${v === k}" aria-label="${name}: ${txt}">${txt}</button>`;
    return `<div class="bofin"><div><b>${name}</b> <span class="sub">${b.pts} if made</span></div><div class="bobtns">${o('x', 'Missed or didn\u2019t try', 'bomiss')}${o('m', 'Made it', 'ok')}</div></div>`; }).join('')
    + (two ? `<div class="bopn">Bonuses in total <span class="pc" id="pn_${b.id}"></span></div>` : ''); };
export const afterHTML = ({after, buttons, two, lead, total, runId, who, cls, menu}) => `<div class="course jl jlfin ${menu ? 'jlmenu' : ''}"><div class="jlhead"><div class="jlwho"><div class="sub">${G.esc(cls)}</div><div class="now">${G.esc(who)}</div></div><div class="timer" id="tm">--:--</div></div>
  <div class="finmsg"><b>Course run is over</b><span id="finst"></span></div>
  <div class="borows">${afterRowsHTML(after, buttons, two)}</div>
  <div class="jlfoot"><div class="jlscore"><span>Score</span><b class="now" id="tot">${total}</b></div><button class="btn pri big" data-a="jfinish">${two ? 'Compare cards' : 'Review score'}</button></div>
  <p class="jvoidrow"><button class="btn sm" data-a="junfin">${lead ? 'Not finished: restart timer' : 'Back to the course run'}</button><button class="btn sm warn" data-a="jvoid" data-r="${runId}">Void / restart</button></p></div>`;
export const afterSetupHTML = D => `<label class="f">Bonus obstacles after the finish line</label><input type="number" min="0" max="${MAX_AFTER}" style="width:80px" data-p="bonusAfter" data-n="1" value="${Number(D.bonusAfter) || 0}"><p class="sub">Tries the driver gets once the timer has stopped. Judges stop the timer at the finish line, then mark each one made or missed. Penalties don\u2019t count there. 0 = the run ends at the finish line.${Number(D.bonusAfter) > 0 && !bonusButton(D.scoreButtons) ? ' <b>This needs a scoring button with \u201cbonus\u201d in its name and negative points. Until there is one, the run ends at the finish line.</b>' : ''}</p>`;
