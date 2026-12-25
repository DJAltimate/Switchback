// Moves Crawlagon links saved on an event (older events, or an older copy of the app) to the record drivers can't read
// until the organizer's opening time. See public/lib/courselinks.js. Runs every 10 minutes; costs nothing when there are none.
import {getDoc, commitDocs} from './gfs.js';
import {pullLinks, linksFrom, linksPath} from '../public/lib/courselinks.js';
export async function courseLinksTick(env, budget, cs) {
  const done = [];
  for (const c of cs) {
    const {links, courses} = pullLinks(c.courses); if (!Object.keys(links).length) continue;
    if (budget.left < 2) break; budget.left -= 2;
    try {
      const path = linksPath(c.id), old = await getDoc(env, path);
      // Both or neither, and only if nobody saved the event since it was read; otherwise the next run does it.
      if (await commitDocs(env, [{path, set: {links: {...old?.links, ...links}, from: linksFrom(c)}, updateTime: old?._updateTime || ''}, {path: `contests/${c.id}`, set: {courses}, updateTime: c._updateTime}])) done.push(c.id);
    } catch (e) { console.warn('course links', c.id, e.message); }
  }
  return done;
}
