// The link that opens a course in the Crawlagon builder (3D). Drivers get it when the organizer says (Setup > Courses):
// courseOpenAt {date, time} on the event, in its time zone. No date = the first contest day; no time = 10:00 AM.
// The event itself can be read by anyone, so the links are kept out of it, in contests/{cid}/courseLinks/all =
// {links: {course id: link}, from}. The security rules let only organizers read that record before `from` (ms, 0 = never).
// The map (driving line and gates) stays on the event, for everyone. Pure logic, used by the app and the server.
import {eventStart, localMs, tzOf} from './regwindow.js';
export const OPEN_TIME = '10:00';
export const linksPath = cid => `contests/${cid}/courseLinks/all`;
export const linksFrom = c => localMs(c?.courseOpenAt?.date || eventStart(c), c?.courseOpenAt?.time || OPEN_TIME, tzOf(c));
export const linksOpen = (c, now) => { const from = linksFrom(c); return !!from && now >= from; };
// Links still saved on the event itself (by an older copy of the app): the courses without them, and the links.
export function pullLinks(courses) {
  const links = {};
  return {links, courses: (courses || []).map(co => { if (!('crawlagon' in co)) return co; const {crawlagon, ...rest} = co; if (crawlagon) links[co.id] = crawlagon; return rest; })};
}
