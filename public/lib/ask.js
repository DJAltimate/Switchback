// In-app replacement for window.prompt(). Some places block the browser's own pop-ups without telling anyone
// (apps' built-in browsers, some home-screen setups), so prompt() can return "cancelled" without ever showing.
// ask() always shows. Resolves to the typed text (or true when there's no text box), or null if cancelled.
export function ask({title = '', message = '', value = '', placeholder = '', ok = 'OK', cancel = 'Cancel', danger = false, mustType = '', input = true, readonly = false} = {}) {
  return new Promise(resolve => {
    const ov = document.createElement('div'); ov.className = 'modal';
    ov.innerHTML = `<div class="modalbox" role="dialog" aria-modal="true" style="max-width:480px"><h3 style="margin-top:0"></h3><p class="sub" style="white-space:pre-line"></p>
      ${input ? '<input type="text" autocomplete="off" autocapitalize="off" spellcheck="false">' : ''}<div class="askerr" style="color:var(--bad,#b3261e);font-size:14px;min-height:1.2em;margin-top:6px"></div>
      <div class="row" style="margin-top:10px">${cancel ? '<button class="btn" data-ask="no"></button>' : ''}<button class="btn ${danger ? 'warn' : 'pri'}" data-ask="ok"></button></div></div>`;
    ov.querySelector('h3').textContent = title; ov.querySelector('p').textContent = message;
    if (!title) ov.querySelector('h3').remove(); if (!message) ov.querySelector('p').remove();
    ov.querySelector('[data-ask=ok]').textContent = ok; if (cancel) ov.querySelector('[data-ask=no]').textContent = cancel;
    const box = ov.querySelector('input'), err = ov.querySelector('.askerr');
    if (box) { box.value = value; box.placeholder = placeholder; box.readOnly = readonly; }
    const done = v => { ov.remove(); document.removeEventListener('keydown', key, true); resolve(v); };
    const go = () => {
      if (mustType && (box?.value || '').trim().toUpperCase() !== mustType.toUpperCase()) { err.textContent = `Type ${mustType} to confirm.`; box?.focus(); return; }
      done(box ? box.value : true);
    };
    const key = e => { if (e.key === 'Escape') { e.preventDefault(); done(null); } else if (e.key === 'Enter' && e.target === box) { e.preventDefault(); go(); } };
    ov.addEventListener('click', e => { const b = e.target.closest('[data-ask]'); if (b) b.dataset.ask === 'ok' ? go() : done(null); });
    box?.addEventListener('input', () => { err.textContent = ''; });
    document.addEventListener('keydown', key, true);
    document.body.appendChild(ov);
    setTimeout(() => { if (box) { box.focus(); if (readonly || value) box.select(); } else ov.querySelector('[data-ask=ok]').focus(); }, 30);
  });
}
