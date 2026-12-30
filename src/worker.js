import {onRequestPost} from './confirm.js';
import {onBugPost} from './bug.js';
import {onApplyPost, onDecisionPost} from './orgmail.js';
import {onPerkEmail} from './perkemail.js';
import {onCalendar} from './calendar.js';
import {onSigninLink, onSigninCode} from './signinlink.js';
import {onSponsorUpdate, onSponsorNudge} from './sponsorupdate.js';
import {onPushPost, onPushKey, onPushTest} from './push.js';
import {onRunAlerts} from './runalerts.js';
import * as gfs from './gfs.js';
import {onRegChanged} from './regchange.js';
import {onRegSync, onBackups, scheduled} from './jobs.js';
import {onResultsEmail} from './resultsmail.js';
import {onPrizeNotify} from './prizenotify.js';
import {onCrawlagon} from './crawlagon.js';
import {onQR} from './qrpng.js';
import {onShare} from './share.js';
import {onPractice} from './practice.js';

// Static files in ./public are served by Cloudflare. Only /api/* and the /s/* share links reach this Worker.
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/confirm' && request.method === 'POST') return onRequestPost({request, env});
    if (url.pathname === '/api/bug' && request.method === 'POST') return onBugPost({request, env});
    if (url.pathname === '/api/apply' && request.method === 'POST') return onApplyPost({request, env});
    if (url.pathname === '/api/decision' && request.method === 'POST') return onDecisionPost({request, env});
    if (url.pathname === '/api/push/key' && request.method === 'GET') return onPushKey({request, env});
    if (url.pathname === '/api/push/test' && request.method === 'POST') return onPushTest({request, env});
    if (url.pathname === '/api/run-alerts' && request.method === 'POST') return onRunAlerts({request, env}, gfs);
    if (url.pathname === '/api/push' && request.method === 'POST') return onPushPost({request, env});
    if (url.pathname === '/api/reg-sync' && request.method === 'POST') return onRegSync({request, env});
    if (url.pathname === '/api/reg-changed' && request.method === 'POST') return onRegChanged({request, env}, gfs);
    if (url.pathname.startsWith('/api/backups')) return onBackups({request, env});
    if (url.pathname === '/api/practice' && request.method === 'POST') return onPractice({request, env});
    if (url.pathname === '/api/results-email' && request.method === 'POST') return onResultsEmail({request, env});
    if (url.pathname === '/api/prize-notify' && request.method === 'POST') return onPrizeNotify({request, env});
    if (url.pathname === '/api/perk-email' && request.method === 'POST') return onPerkEmail({request, env});
    if (url.pathname === '/api/calendar' && request.method === 'POST') return onCalendar({request, env});
    if (url.pathname === '/api/signin-link' && request.method === 'POST') return onSigninLink({request, env});
    if (url.pathname === '/api/signin-code' && request.method === 'POST') return onSigninCode({request, env});
    if (url.pathname === '/api/sponsor-update' && request.method === 'POST') return onSponsorUpdate({request, env});
    if (url.pathname === '/api/sponsor-nudge' && request.method === 'POST') return onSponsorNudge({request, env});
    if (url.pathname === '/api/qr.png' && request.method === 'GET') return onQR({request, env});
    if (url.pathname === '/api/crawlagon' && ['GET', 'POST'].includes(request.method)) return onCrawlagon({request, env});
    if (url.pathname.startsWith('/s/')) return onShare({request, env});
    if (url.pathname.startsWith('/api/')) return new Response('Not found', {status: 404});
    return env.ASSETS.fetch(request);
  },
  scheduled
};
