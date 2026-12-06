import {onRequestPost} from './confirm.js';
import {onBugPost} from './bug.js';

// Static files in ./public are served by Cloudflare. Only /api/* reaches this Worker.
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/confirm' && request.method === 'POST') return onRequestPost({request, env});
    if (url.pathname === '/api/bug' && request.method === 'POST') return onBugPost({request, env});
    if (url.pathname.startsWith('/api/')) return new Response('Not found', {status: 404});
    return env.ASSETS.fetch(request);
  }
};
