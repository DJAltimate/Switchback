# RC Crawl Events: setup guide (about 45 minutes, all free tiers)

The app works right now in DEMO MODE with no accounts: open public/index.html through any web server
(for example `cd public && python3 -m http.server`) and click around. Follow these steps to make it real.

## 1. Firebase (database + login)
1. Go to console.firebase.google.com > Add project (turn Google Analytics off).
2. Build > **Firestore Database** > Create database > production mode > pick a US region.
3. Build > **Authentication** > Get started > enable **Google** and **Email/Password** (turn on "Email link (passwordless sign-in)").
4. Authentication > Settings > Authorized domains: add your Cloudflare domain (step 3) once you have it.
5. Project settings (gear) > Your apps > Web (</>) > register app. Copy the config values into `config.js`.
6. Firestore > Rules tab: paste the contents of `firestore.rules` and Publish. (Once "Automatic rules publishing" below is set up, GitHub does this on every push to main and you never re-paste.)
7. **Make yourself admin:** sign in to the site once with Google. Authentication > Users: copy your User UID.
   Firestore > Start collection `admins` > Document ID = your UID > add any field (e.g. `ok` = true).

## 2. Email (Resend, free tier)
1. resend.com > create account > API Keys > create a key.
2. To send from your own domain, add the domain in Resend and add the DNS records it shows (Cloudflare DNS makes this easy).
   Without a domain, Resend can only send to your own email address, so do this before real registration.

## 3. Cloudflare (hosting + the email function)
This repo deploys as a Cloudflare Worker with static assets (see `wrangler.jsonc`). Static files live in `public/`, the email code in `src/`.
1. dash.cloudflare.com > Workers & Pages > Create > **Import a repository** > pick this repo.
2. Leave the build command empty. Deploy command: `npx wrangler deploy`.
   The version number (shown in bug reports, and what makes open pages offer "Reload now") sets itself during the deploy:
   `wrangler.jsonc` runs `scripts/stamp-build.mjs`, which writes `public/build.js`. Never edit that file by hand.
3. The Worker name in the dashboard must match `"name"` in `wrangler.jsonc` (default `switchback`). Edit the file if yours differs.
4. After the first deploy: the Worker > Settings > **Variables and Secrets**. Add:
   - `FIREBASE_API_KEY` (same apiKey as config.js) as plain text
   - `FIREBASE_PROJECT_ID` as plain text
   - `RESEND_API_KEY` as a **Secret**
   - `MAIL_FROM` (for example `Mini Rock Rumble <events@minirockrumble.com>` (an address on the domain you verified in Resend)) as plain text
5. Add your `*.workers.dev` address **and** `events.minirockrumble.com` to Firebase > Authentication > Settings > Authorized domains (Google and email-link sign-in only work on listed domains).
6. Edit `public/config.js` with your Firebase keys (you can do this on GitHub); Cloudflare redeploys automatically.

## 4. First run
1. Sign in with your admin account > **+ New event** > Setup tab: fill in dates, courses, classes, rules, playlist link > check Published and Registration open > Save.
2. Register as a test contestant from another account and confirm the email arrives.
3. Day of: Check-in tab (present, paid, tech), then Run control to call people.

## Look and feel
- Per contest, Setup has an optional banner image link and an accent color.
- **TV** tab: open it on the venue screen (use Full screen). It rotates through each class's leaderboard.
- Brand files: `public/logo.svg`, `favicon.svg`, `icon-192.png`, `icon-512.png`.

## Notes
- Apple sign-in is left out on purpose (it needs a paid Apple developer account). It can be added later.
- Child privacy: the form only asks the registrant for a number of extra young drivers. Never add fields for a child's name or birthday.
- Judging: set scoring buttons, time limit and a 6-digit judge PIN under Setup. Judges sign in, open the Judge tab and enter the PIN once.
  The PIN is checked by the database rules, not by the page. Use 6 digits and change it per event; rotate it in Setup and delete a judge under Firestore > contests > judges if needed.
- Starting a run plays a 3-2-1-GO countdown with beeps; each +/- tap makes a short clink. Judges can switch sound off on their screen.
- **Point OUT:** set a point limit in Setup (0 = off). When a run reaches it, the timer stops, a buzzer sounds, and the judge confirms the score (or undoes the last tap if it was a mistake). Results show an OUT badge.
- **Sounds** (♪ Sound button in the header): master switch, volume, and separate switches for Judging, Queue, Check-in and TV/results. Browsers only allow sound after one tap on the page, so tap the TV screen once.
- Admin can fix any score under the Scores tab (edits keep a history of earlier totals).
- Tests: `node test/queue.test.mjs`, `node test/email.test.mjs` and `node test/scoring.test.mjs`.

## Bug reports

- Every page has a **Report a bug** link at the bottom. Reports are saved to Firestore (`bugs`) with the page, device, theme and recent error messages. No name or registration data is included. A screenshot is added only if the person ticks the box, and may show names; the form shows it before sending. In the Bugs inbox, **Copy for Claude** copies the text and **Copy screenshot** copies the picture.
- Admins see a **Bugs** button (with a count of new reports) in the header, where each report can be marked new / seen / fixed or deleted.
- **Re-paste `firestore.rules`** into Firebase (Firestore Database > Rules > Publish) so reports can be saved.
- Optional email for each report: in Cloudflare (Worker > Settings > Variables and Secrets) add `BUG_EMAIL` (where reports go). It reuses `RESEND_API_KEY` and `MAIL_FROM`. Without `BUG_EMAIL`, reports still land in the Bugs inbox.



**What each report carries (added 2026-12-07).** Besides the message, a report saves: the app state when the form opened (role, tab, course, seats, the run and both judges' cards, unsaved writes, clock offset, sound and screen-lock state, and how long ago each live feed last updated); the last 60 actions (taps, page changes, saves sent and confirmed or failed, data arriving, going to the background); the build ID from `public/build.js`; and, only if the reporter ticks the box, a screenshot of the page (it may show names). In the Bugs inbox, **Copy for Claude** copies everything except the screenshot as text. Re-publish `firestore.rules` so these fields are accepted.

## Custom domain: events.minirockrumble.com (registrar: GoDaddy)

A Cloudflare Worker can only be attached to a hostname whose DNS zone is on Cloudflare, and a plain CNAME at GoDaddy pointing to the `workers.dev` address will not work. So the one-time setup is to let Cloudflare (free plan) run the DNS for `minirockrumble.com`, and keep GoDaddy as the registrar.

1. **Add the domain to Cloudflare.** Cloudflare dashboard > Domains > Onboard a domain > `minirockrumble.com` > Free plan. Cloudflare scans and imports the existing DNS records.
2. **Check the imported records before switching.** Compare them with GoDaddy > DNS. Make sure everything is there: the records for the main minirockrumble.com website (A / `www` CNAME; set these to "DNS only" if the host asks for it) and the **Resend records** (the `send` MX and SPF TXT, and the `resend._domainkey` DKIM TXT). Email records must be "DNS only" (grey cloud).
3. **Switch the nameservers at GoDaddy.** If DNSSEC is on at GoDaddy, turn it off first. Then GoDaddy > My Products > minirockrumble.com > DNS > Nameservers > Change > "I'll use my own nameservers", and enter the two Cloudflare nameservers shown on the Cloudflare page. This can take from minutes up to a day. Cloudflare emails you when the zone is active.
4. **Attach the app.** Cloudflare > Workers & Pages > `switchback` > Settings > Domains & Routes > Add > Custom domain > `events.minirockrumble.com`. Cloudflare creates the DNS record and the HTTPS certificate itself. There is no CNAME to create by hand. Do this only after step 3 shows the zone as Active. (If you later want it kept in code, add `"routes": [{"pattern": "events.minirockrumble.com", "custom_domain": true}]` to `wrangler.jsonc`. Do not add it before the zone is active, because the deploy will fail.)
5. **Firebase.** Authentication > Settings > Authorized domains > add `events.minirockrumble.com`.
6. **Resend.** Resend > Domains: `minirockrumble.com` should show Verified. If it still shows pending after step 3, click Verify again.
7. **Cloudflare variables.** Set `MAIL_FROM` to `Mini Rock Rumble <events@minirockrumble.com>`, and `BUG_EMAIL` to wherever bug reports should go. Redeploy, then use Bugs > Send test email.

The `*.workers.dev` address keeps working as a backup.


## Email settings checklist (fixes "Not set in Cloudflare")

- `MAIL_FROM`, `FIREBASE_API_KEY` and `FIREBASE_PROJECT_ID` are now set in `wrangler.jsonc`, so they deploy with the code.
- Add these two by hand in Cloudflare > Workers & Pages > switchback > **Settings > Variables and Secrets** (the runtime section, *not* "Build > Variables and secrets", which is only for the build step):
  - `RESEND_API_KEY`: type **Secret**, value from Resend > API Keys.
  - `BUG_EMAIL`: type **Text**, the address that should receive bug reports.
- Click **Deploy** after adding them. `keep_vars` in `wrangler.jsonc` keeps them from being wiped by later deploys from GitHub.

## Contest-day features (Dec 2026)

- **Check-in:** search by first or last name, plus filters for Not here yet, Owes money and Needs tech. One match opens automatically.
- **Judge screen:** large buttons, screen stays on (judge and TV), banner hidden on phones.
- **Offline:** a red banner shows when there's no signal. Changes are kept on the device and sync when the signal returns. Don't close the page while offline.
- **Dashboard** (Manage > Dashboard): check-ins, money, tech, runs done, judges. Tap a box to jump to that list.
- **Undo:** marking paid, sending to the back, ending a run, voiding a run, deleting a score or a registration all show an Undo button for a few seconds.
- **Results export:** Results tab > Download CSV or Copy as text. Admins also get full registrant names in the CSV.
- **Your runs:** signed-in racers see where they are in line on Info and Live, and their phone beeps and vibrates when they're on deck or called (only while the page is open).
- **Setup:** drag the ☰ handle (or use arrow keys) to reorder scoring buttons, then Save.

## Two-judge scoring

- Turn it on per contest: Setup > Scoring > **Judges per run: 2 judges**, then Save. New contests start with 2.
- **Re-paste `firestore.rules`** into Firebase and publish (adds `seats` and `cards`). Without it, judges can't take seats or save cards.
- On the Judge tab each judge picks a course and takes the **Lead** or **Second** seat. Runs can't start until both seats on that course are filled.
- Each judge keeps their own card. During the run each line shows the partner's count with ✓ or ⚠.
- The lead's "Finish: stop timer & compare" button sets the official time. Both judges then see the cards side by side, fix their own numbers until every line matches, and press **Confirm score**. The score is final only when both have confirmed identical cards.
- Organizers can clear seats in Run control. In Scores, two-judge runs are tagged "2 judges", plus "reconciled" if the judges' cards differed at the finish; the edit view shows each judge's card at the finish.

## Bonus obstacles after the finish line

- Setup > Scoring > **Bonus obstacles after the finish line**: how many tries drivers get once the timer has stopped (0 to 10, 0 = none). It needs a scoring button with "bonus" in its name and negative points.
- The judge finishes in two steps. **Finish line: stop timer** ends the course run and sets the official time. Then each bonus obstacle is marked **Made it** or **Missed or didn't try**. One left unmarked counts as missed. Penalties can't be added there.
- With two judges, both mark the bonus, and the number made has to match like any other line.
- Tapped the finish too soon? **Not finished: restart timer** takes back any bonus marked after it and carries on without counting the time in between.

## Driver signature

- The last step of every run: once the score is agreed, the lead judge's screen (or the only judge's) shows the score and a signature pad. The driver signs with a finger and taps **Done: submit score**.
- Drivers registered as additional drivers 13 and under have a **parent or guardian** sign instead, so no child's signature is collected.
- If the driver has left, **Driver can't sign** submits the score marked "unsigned" for the organizer.
- Signatures are private (judges and organizers only). In Scores, runs show "signed" or "unsigned", and opening a score shows the signature.
- **Re-paste `firestore.rules`** into Firebase and publish (adds `sigs`).

## Judge seats, assignments and breaks

- Every judge now takes a seat on the Judge tab: **Take this course** (1-judge contests) or Lead / Second (2-judge contests). The seat is what puts them on duty.
- **Run control → Judges on duty** shows everyone seated on a course plus anyone the organizer added by hand. Removing a seated judge there also frees their seat.
- The Judge tab opens on the judge's assigned course (marked with •). If they look at another course, a note offers "Go there".
- **Breaks:** a seated judge taps **Request a break**. Standby judges (unlocked with the PIN but not seated) and organizers get a sound, a vibration on Android, and a banner on any tab with **I'll cover**. The covering judge takes over the seat as soon as no run is in progress on that course; the judge on break becomes standby.
- **Re-paste `firestore.rules`** into Firebase and publish (adds `breaks`).

## Rulesets

- Setup → Scoring → **Start from a ruleset**: SORRCA (June 2024), WRCCA (2024-25), RCMCCA (2025) and W.E. R.C. Rock (2024) are built in. Apply loads their scoring buttons, time limit, point out and DNF rules plus a plain-language summary, then press Save.
- **Save this scoring as a ruleset** stores the current contest's scoring under a name for that competition's events. Using a name you already have updates that ruleset.
- **Admin → Rulesets** manages the standard list: edit, save a draft, publish a new version, see earlier versions, note when you last checked the rulebook, add or retire one. Published versions are saved in `standards` and replace the built-in ones in `public/lib/rulesets.js`; drafts are in `rulesetDrafts`.
- **Competition page → Rulesets** (organizers) manages that competition's own: copy a standard one, edit, duplicate, delete, and pick which one new events start with. Other competitions can't see them.
- Events keep their own copy of the scoring. When a ruleset changes, the organizer picks which upcoming events to update (or answers the notice on the event's Setup). Events with scores or an open judge card keep their rules.
- Scoring now separates awards (negative points such as gate progress) from penalties. Point out counts penalty points only, and a DNF can be scored as a fixed number plus progress, as these rulebooks do.
- Not automated: SORRCA scale points, W.E. R.C. Rock realism bonuses, WRCCA tie-breaks by best course. Add those by editing scores.
- Point values were checked on 2026-12-06 from the sources linked in `public/lib/rulesets.js`. Rules change: re-check before a sanctioned event.

## Competitions, moderators and registration forms

- **Roles.** Admins (the `admins` collection) can do everything. Moderators run one or more competitions: they create that competition's events, edit setup, check-in, scoring and forms. Everyone else registers, competes and watches.
- **Competitions** are series of events (for example Mini Rock Rumble). Each event belongs to one competition: an admin sets it in Setup > Competition. Events with no competition are admin-only, as before.
- **Your existing Mini Rock Rumble event:** go to Admin > Competitions > New competition, name it "Mini Rock Rumble", then open the event's Setup and choose it under Competition. Save.
- **Applications.** Organizers apply at `#/apply` (linked from the home page). Admins review them under Admin > Applications. Approving creates the competition and makes the applicant its moderator.
- **Moderators are matched by the email they sign in with.** On a competition's page, moderators can add co-moderators by email.
- **New events** made from a competition page copy the classes, courses, scoring, rules, theme and registration form of its latest event.
- **Registration form builder** (Setup > Registration form): name, email, the 13-or-older confirmation, the 18+ fee question and the class picker are always included. Organizers choose whether to ask about young drivers, judging, setup help and a custom free-entry question, and add their own questions (short or long answer, number, dropdown, multiple choice, checkboxes). Forms can be saved as templates. Answers show on Check-in.
- **Emails:** new applications email `ADMIN_EMAIL` (add it in Cloudflare; falls back to `BUG_EMAIL`), and decisions email the applicant. Both reuse `RESEND_API_KEY` and `MAIL_FROM`.
- **Re-paste `firestore.rules`** into Firebase and publish (adds competitions, applications, forms and moderator access).

## Run timing

- **Who controls the clock:** with two judges, only the **lead** can start, cancel and stop the run. With one judge, the seated judge does. Other screens show "The lead judge starts the run."
- **Start:** pressing Start sets GO three seconds ahead on the server's clock. Both judges' phones and the TV count down 3-2-1 together and beep, then time from that moment. Cancel during the countdown resets it on every screen.
- **Stop:** the official time is when the **lead** presses the finish button (or hits Point OUT). That time is saved on the run and freezes every screen's timer. The second judge's Finish only moves them to the compare screen.
- **Shared clock:** each signed-in device measures the difference between its clock and the server's once, so phones with slightly wrong clocks still agree.
- **Sync badge:** the Judge tab shows ✓ Synced, Saving N…, or Offline.
- **Re-paste `firestore.rules`** into Firebase and publish (adds `clocks`).
- **Testing tip:** browsers slow down background windows (timers fire about once a second, or once a minute after a while, and live updates arrive late). When testing several accounts on one computer, keep every window visible side by side, or use separate devices.

## Schedule (Run control → Full schedule, and the Schedule tab)

**Only fully checked-in runs are on the schedule:** the driver is marked present, the run is teched, and it's paid (or is one of their free entries). The moment the last of those is ticked on Check-in, the run joins the end of its course's line. Runs still missing something are listed at the top of Full schedule with what's missing, and the driver's screen tells them what to do (check in, get teched, or pay).

Every scheduled run that hasn't happened yet is listed in order, with an estimated time and (for organizers) the judge or judges scheduled to score it. It updates on its own when someone checks in, backs out, walks in, takes a break or goes off duty.

The schedule follows these rules:
- **No family judging.** A judge never scores someone with the same last name (hyphenated names count each part) or their own run. When the seated judge is family, another judge is scheduled to sit in for just that run and gets a "Take the seat" prompt when the run comes up. One-word names can't be checked, so ask judges and drivers to register with full names.
- **Time between a driver's runs.** Setup → Scoring: "Runs between a driver's own runs" (default 2). It works across courses. If the line is too short to manage it, the run gets a "close to their other run" tag.
- **Judges stay on their course.** Standby judges rotate in when the seated judge has scored more runs than them by the "Rotate judges every" number (default 4; 0 turns rotation off).
- **On duty** means: entered the PIN, not marked off duty, and not waiting on a break. Judges can tap "Go off duty" on the Judge tab; organizers can tap ✕ on a judge's chip.

Organizers can drag ⠇ (or tap ▲▼) to move a run in its course's line, and drag a judge chip onto a run or pick one from the run's list. A judge you pick stays with the run when it moves, unless they're off duty, on a break, driving at that time or family; then the schedule picks someone else and tags the run "picked judge changed".

One organizer's screen keeps the schedule up to date for everyone (any signed-in organizer page that's open; if it closes, another takes over within a minute). Keep Run control open on a phone or laptop during the event.

## Contest day: starting, calling and no-shows
- **Setup → Contest days** has **Doors open**, **Contest starts** and **Contest ends**. Drivers see the first two on the event page and in their calendar.
- Ten minutes before **Contest starts**, organizers and moderators who call drivers or manage run order get a pop-up (and a phone alert, if on) with **Start the contest**. After "Not yet" the button stays on top of the Manage pages. **Nobody can be called and no run alerts go out until it's pressed.** Press it once each contest day.
- Drivers get up to three alerts per run: 2 or fewer runs ahead, next in line, and called. The server sends them (`src/runalerts.js`), so no screen has to stay open. It also checks once a minute for calls whose phone lost its signal.
- A called driver can tap **I'm on my way** or **I need a little more time**; both judges see it. It never blocks Start or No-show.
- **No-show** asks: **Swap with** the next driver, **Can't find** them (end of the line, and the organizer is asked what to do), or **Keep waiting**.
- **Run control → Driver Left/Remove From Schedule** takes a driver's remaining runs off the schedule ("Did not run", no score) and can put them back at the end of the line.

## Phone alerts

Drivers turn them on from the card shown right after registering, the same card under "Your next event" on Home, or the Schedule tab. Alerts are turned on **for each event**; on a phone that already has them for another event it's one tap. They get an alert when their run order changes, when they're 2 runs away, and when they're called to the line.
- **Android:** works in Chrome after tapping "Allow".
- **iPhone (iOS 16.4+):** only after Share → Add to Home Screen, then opening Switchback from the home screen. All three places show the steps. The home-screen app needs its own sign-in (Google or the 6-digit code).
- **Setup, once:** Admin → Bugs → **Phone alerts setup** makes a key pair in your browser. In Cloudflare → switchback → Settings → Variables and Secrets add `VAPID_PUBLIC_KEY` (Text) and `VAPID_PRIVATE_KEY` (Secret), then deploy. Re-publish `firestore.rules` (new `push` rules and judges' off-duty rule).
- Alerts are sent by Cloudflare directly; there's no cost and no third-party service.
- **Testing:** after turning alerts on, tap **Send me a test alert** on the Schedule tab. It sends a real alert to that person's own devices only and shows the result for each one (sent, expired, or refused). Lock the phone or switch apps to see it pop up. For a dress rehearsal, have everyone do this on their own phone.

## Stress test

`node test/stress/sim.mjs [seed]` runs a full simulated contest through the app's own schedule, queue, scoring and two-judge logic: 30 contestants (8 also judge, several sharing last names), 8 classes on 3 courses, youth runs, a scratch and a walk-in, breaks, timeouts and judge disagreements. It prints a report and checks the rules (no family judging, no judge driving while judging, no one on two courses, rest between runs, every run scored and ranked). `NJ=12` changes the number of judges and `BAL=2` the rotation setting.

## Score change history and disputes

Every score that is finalized, entered, edited, voided or deleted is recorded permanently (who, when, before, after). Changing or deleting a finished score requires a reason. Open a score on the Scores tab to see its history or log a dispute; open disputes are listed at the top of the Scores tab until someone resolves them (with a note).

## After-event numbers

The Dashboard shows them as the day goes: first call to last finish, average and longest wait in line, judge disagreements, edits and disputes, per course (runs, average drive time, call-to-done, call-to-call, idle time), runs per judge and per hour, and a runs-per-hour chart.

## Home-screen app

Phones get a one-time card on contest pages: Android shows an **Install** button; iPhone shows the Share → Add to Home Screen steps. "Not now" hides it for 14 days. Drivers registered for the event don't get it; they get the alerts card (`public/alertsetup.js`) until alerts are on, or until they tap "Not for this event".

## Driver profiles and garage (My garage)

Signed-in people get **My garage**: first and last name and a car number that carry over to every registration, a garage of cars (name, make and model, build details, photo), and a history of every event, run and placing (each car's record too). When registering, drivers pick which car runs each class. Car numbers show as "#12" in the schedule, Live, Results and TV.

## Class limits and waitlists

Setup → Classes: **Limit** (drivers; blank = no limit). When a class is full, new entries join its waitlist in order; the registration page shows spots left or the person's place in line. When a spot opens, the first in line who fits is moved in and emailed, and the admin gets a note. Check-in shows each class's waitlist with a **Move in** button. Moving people in automatically needs the service account (next section); without it, use Move in.

## Results wrap-up

Results tab (organizers): **Send me a sample**, then **Email everyone their results** (each driver's runs, placing, and the podiums). TV: **Podium** shows each class's top three in turn. Drivers get **Share** next to their results, which makes a picture for their phone's share sheet.

## Courses from Crawlagon

Setup → Courses: paste a course's Crawlagon share link and tap **Import**. Both kinds of link work: the short one (`/c/6KFk08yT`) and the long one that holds the whole course (`#course=z1…`). The course map (start, numbered, finish and bonus gate markers as placed, and the driving line) shows on the Info tab and on the judge screen, for everyone.

The link that opens the course in 3D (Info tab) stays hidden from drivers, judges and moderators until **3D course link opens to drivers** (under Courses): a date and time in the event's time zone, 10:00 AM on the first contest day unless you change it. Organizers and admins always see it. Links are saved in `contests/{cid}/courseLinks/all`, which the security rules keep closed until then; links on older events are moved there by the server within about 10 minutes. Someone who already has a link can still open it, because Crawlagon links aren't private themselves.

## Gate-by-gate scoring

Setup → Scoring → **Judges score each gate, one at a time**. Off unless you turn it on, per event; with it off, scoring works as before.

- Each course's gates come from its Crawlagon import (the highest numbered marker), or type the number under Courses. Courses built with the older 1 to 6 markers repeat numbers, so type the number for those. A course with neither is scored the usual way.
- Turning it on adds a **Skipped gate** scoring line, worth the same as a gate touch. Change its points like any other line. A ruleset that already has a gate skip or missed gate line uses that one.
- The judge taps **Gate 5 cleared**, **Gate touch** or **Skipped**, and the next gate comes up. A touched gate is dead: one gate touch, no progress, and the driver moves on. Other penalties are saved with the gate the driver is on. A touch at a bonus gate that isn't listed under Courses goes on the **Bonus gate touch** row. Tap a gate in the strip to fix it or to add a penalty there.
- **Bonus gates** between numbered gates are listed under each course in Setup: the gate they come after, how many there are, and how many on the other way round if it's a fork. An import fills this in from the driving line (a bonus gate is two markers the line runs between) and says if a marker was left out. After that gate, the judge picks the way the driver went, then marks each bonus gate made, missed or touched. Missed costs nothing; a touch is a gate touch with no bonus.
- Clearing a later gate, or finishing, marks any gate passed over as skipped. Gates never reached (time ran out, point out) cost nothing.
- **Finish** stops the lead judge's clock and leaves the card open for bonus taps until the judge moves on.
- With two judges, both must agree on every gate, not just the totals.
- You can turn it off in the middle of an event. Scores already in stay as they are, the run on the course finishes gate by gate, and the next run gets the usual card. The **Skipped gate** line stays in Setup because the earlier scores need it, but it isn't on the usual card.
- Turning it on during a run doesn't change that run.

## Automatic rules publishing (GitHub Actions)

`.github/workflows/rules.yml` runs on every push and pull request:
1. **Tests:** every `test/*.test.mjs`, every browser test in `test/smoke/` (add a file and it runs, there is no list to edit), and the Firestore rules tests in `test/rules/` on the Firebase emulator when they exist.
2. **Publish rules:** on a push to `main`, only if the rules tests pass, it publishes `firestore.rules` to project switchback-f1c93
   (the same as Firestore > Rules > Publish). If those tests fail, nothing is published and GitHub emails you.
3. **The app waits for its rules:** when a merge changes `firestore.rules`, Cloudflare's build waits (usually a minute or two, 12 at most)
   until they are live, then updates the app (`scripts/rules-live.mjs`). If they never go live, the build fails and the app stays on the
   version before: fix the publish step, then retry the build in Cloudflare. Rules pasted by hand don't count, because GitHub adds a mark
   to the ones it publishes. To deploy anyway, add the build variable `SKIP_RULES_WAIT` = `1` in Cloudflare (Settings > Build), and remove it afterwards.

Until the key below is added, the publish step is skipped with a yellow warning, and you keep publishing by hand.

One-time setup (about 5 minutes):
1. Google Cloud console → project switchback-f1c93 → IAM & Admin → Service accounts → **Create service account**.
   Name it `switchback-rules-ci`. On "Grant this service account access", add two roles: **Firebase Rules Admin** and
   **Service Usage Consumer**. Done. (Use this new account, not `switchback-worker`: it can only change rules, not read data.)
2. Open the new account → Keys → Add key → Create new key → JSON. A file downloads.
3. GitHub → DJAltimate/Switchback → Settings → Secrets and variables → Actions → **New repository secret**.
   Name `FIREBASE_RULES_SA_KEY`, paste the whole file's contents, Add secret. Delete the downloaded file.
4. GitHub → Actions → "Tests and Firestore rules" → **Run workflow** (branch main) to publish once and check it works.
   The "Publish firestore.rules" step should end with "Deploy complete!".

If the publish step fails with a permission error, the message names the missing permission: add the role that has it to
`switchback-rules-ci` in IAM (for example **Cloud Datastore Viewer** for a `datastore.databases...` permission) and run it again.
The repo is public, but secrets are never shown in logs or to pull requests from forks.

## Pull-request previews (Cloudflare)

Cloudflare builds a preview of every pull request. Previews use the `previews` section of `wrangler.jsonc`, which
points them at a separate R2 bucket so they can't touch real backups. One-time setup: Cloudflare → R2 → Create bucket
named `switchback-backups-preview`. Previews get no secrets (no email, no service account) and run no nightly jobs.

## Nightly backups (and the service account)

One-time setup:
1. **Service account** (also used for waitlists): Google Cloud console → project switchback-f1c93 → IAM & Admin → Service accounts → Create. Name it `switchback-worker`, give it the role **Cloud Datastore User**, then Keys → Add key → JSON. In Cloudflare → switchback → Settings → Variables and Secrets, add a **Secret** named `GOOGLE_SA_KEY` and paste the whole file's contents. Delete the downloaded file afterwards.
2. **R2 bucket:** Cloudflare → R2 → Create bucket named `switchback-backups`.
3. `wrangler.jsonc` connects the bucket as `BACKUPS` (done December 2026).

Backups run every night at 2 AM Central and are kept 30 days. Admin → Bugs → **Backups** lists them, makes one now, and downloads them (a gzipped JSON file with every document in every collection, exact Firestore values; only saved results, which rebuild from the scores, public driver and truck cards, judge PIN tries and clock checks are left out). If something fails or the backup is incomplete, the admin gets an email.

## Season standings

Each competition's page shows season standings: **Overall** and one table per class (classes are matched by name across events). Points by place in each class at each event: 25, 20, 16, 13, 11, 10, 9 ... 1 by default. Moderators can change the points list and choose whether every event counts or only each driver's best N (Competition settings). Ties go to more wins, then more 2nds, and so on. A parent and the child they enter are separate drivers. Results pages link to the standings.

## QR code check-in

Every registrant has a check-in code: in their confirmation email, and on the event's Info tab (signed in, until they're checked in). At the check-in table, an organizer either taps **Scan a check-in code** on the Check-in tab (Android Chrome), or points the phone's **Camera app** at the code and taps the link (iPhone). Either way Switchback marks the person present and shows what they still owe and which runs need tech. The code only checks people in when an organizer scans it.

## Device check

Judge tab → **Device check** (also on the TV): checks the newest version, connection speed, clock against the server, that the screen will stay awake, and that the countdown is loud enough (it plays 3-2-1-GO and asks). Results show in Run control under **Device checks**, so you can see which phones are ready.

## Practice runs

Judge tab → **Practice run**: a pretend driver with the full flow (countdown, timer, scoring buttons, stop, signature). Nothing is saved.

## Where judges' counts split

In two-judge mode each tap is recorded with the run time. When the cards don't match, each line that differs shows both judges' tap times (for example "You: 0:42 1:15 · Kim: 0:43"), with taps the other judge has no match for within 5 seconds highlighted.

## Sound packs (custom countdown sounds)

Each competition has one sound pack, shared by all its events. Moderators open it from the competition page
(**Sound pack → Edit sounds**) or from an event's **Setup → Sounds**. Address: `#/k/{competition}/sounds`.

Replaceable sounds: 3-2-1 beep, GO, 30 and 10 seconds left, last-seconds tick, time's up, point out,
called to the line, and on deck. Anything not replaced keeps the built-in sound.

- **Upload clip:** MP3, WAV, M4A and other formats the browser can read. The phone or computer decodes it, trims silence from
  both ends, keeps at most the sound's limit (3 s; 0.95 s for the 3-2-1 beep, 0.6 s for the tick), sets the
  loudness to match the built-in sounds, and saves it as a small 24 kHz WAV (under 200 KB). iPhones can play that format.
- **Design a tone:** notes with start time, length, tone (Smooth/Soft/Bright/Buzzy), slide and loudness. Chords can be
  added in one tap, and any built-in sound can be the starting point.
- **Loudness** slider per sound (30–200%). **Use built-in** removes the replacement.

Stored in Firestore at `competitions/{id}/sounds/{slot}`. Anyone can read it; only admins and that competition's
moderators can write. **Publish the updated firestore.rules** for saving to work. Sound packs are included in the nightly backups.
Devices load the pack when they open an event, so the countdown clips are booked on the audio clock like the built-in beeps.

### Saved sound sets

On the sound pack page, **Save this pack as a set…** stores the current sounds under a name (for example Standard,
Halloween, Finals night). An all-built-in pack can be saved too. Each saved set can be:
- previewed (**▶ Countdown**),
- **loaded into this pack**, which replaces the competition's sounds for every event using the pack,
- **shared with all competitions** (moderators of other competitions can then pick it or load it),
- deleted. Events that used it go back to their competition pack.

A single event can use a saved set instead of the competition pack: **Setup → Sounds → Sounds for this event**. This takes effect
on every device right away. Moderators see their own competitions' sets and shared ones.

Stored at `soundsets/{id}` (name, owning compId, shareAll, slots) with sounds in `soundsets/{id}/sounds/{slot}`.
Readable by anyone and written only by the owning competition's moderators and admins. **Publish the updated firestore.rules.** Included in nightly backups.

## Contest days and the registration window

**Setup → Basics** has **Contest days** (start, end, time zone) and **Other dates** (setup day and similar, shown on the
event page but not affecting registration). Under **Registration**:

- **Automatic** (default): opens at the **Opens** date and time, or as soon as the event is published if blank. It closes at
  **Closes early** if set, otherwise when the last contest day ends (11:59 pm in the event's time zone).
- **Open now / Closed now**: manual override. *Open now* still closes by itself after the last contest day.
- Staff can always add walk-ups at check-in.

The window is saved as plain times (`regFrom`, `regUntil`), and **firestore.rules checks them**, so nobody can register
outside it, even from an old page. Publish the updated rules. Older events (no `regMode`) keep their old switch until someone saves their Setup.
Their contest days then come from the dates labelled "Contest day", and the switch becomes a mode. The 10-minute job also turns
an old switch off once that event's days are over.

**After registration closes**, drivers can still edit their details (name, answers, car) but not their classes, number
of drivers or age group. **Withdraw** works any time before check-in. Check-in shows them as "withdrew", and the waitlist moves up.

**Opening announcement:** when an *Automatic* opening time arrives on a published event in a competition, a job every
10 minutes (third cron in wrangler.jsonc) tells drivers from the competition's 5 most recent earlier events:
one email each (Resend batch, up to 100 per run) and a phone alert on devices where they turned alerts on. It skips drivers
already registered and anyone who unticked "Tell me when registration opens" in My garage. Large lists are finished over a
few runs (progress in `contests/{id}/private/announce`), and moderators get a summary email when it's done. Moving the opening
time later announces again. Openings more than 3 days old are not announced. Needs GOOGLE_SA_KEY. Email needs Resend,
and phone alerts need the VAPID keys.

## Home button and duplicating an event

- **Home** (top bar, every page) goes to the events list, the same as tapping the Switchback logo.
- **Setup → Duplicate event…** (admins and the competition's moderators) makes a new event from this one's *saved* setup.
  The dialog asks for the new name, contest days (time zone carried over), registration (**Open right away**, the default,
  meaning as soon as the event is published; or **Open on a date** with an optional early close), the About text (pre-filled
  to check over), and whether to publish now (default: no).
  - Copied: location, banner, theme and accent, competition, sound set, classes and limits, courses (including Crawlagon maps),
    scoring, time limit and penalties, registration form, rules text, playlist.
  - Moved: other dates (setup night and similar) shift by the same number of days as the start date.
  - Not copied: entries, waitlists, runs, scores, check-ins, judge seats, schedule, and the registration announcement record.
  - The new event records `copiedFrom`, and opens in Setup when it's created.

## Share links

Every event page and competition page has a **Share** button. On phones it opens the phone's share sheet (Messages,
Facebook, and so on); elsewhere it copies the link. Links look like `https://events.minirockrumble.com/s/c/{event}` and
`/s/k/{competition}`. The Worker answers them with link-preview tags (name, contest days, place, the start of About, and the
event's banner if it has one) and then sends people on to the page. Unpublished events show only a generic "Switchback"
preview. Previews are cached for 5 minutes. Some apps (Facebook especially) keep their own copy longer.

## Prizes (phase 1)

**Manage → Prizes** (admins and the competition's moderators):
- Plan prizes for 1st, 2nd and 3rd in each class, plus special awards (staff choose the winner). Each prize has a kind
  (trophy, product, gift card, e-gift card, swag, other), title, details, value, sponsor name and link, and an optional
  photo (shrunk in the browser to about 100 KB).
- **Results are final** (per class) matches prizes to the top three by the rulesheet (lowest score, then faster time).
  A true tie (same score and time) asks staff to choose. **Give to next place** moves everyone below up one prize spot.
  **Change winner** sets a winner by hand, with a reason. **Reopen** clears automatic winners and keeps hand-set ones.
  Changes are kept in the score change history.
- Hand-off per prize: not handed out, picked up, owed (winner left), to ship, shipped (with a tracking number).
- The event page shows a Prizes section (values only if "Show prize values" is ticked). Results and the TV podium
  show what each driver won once their class is final.
- Duplicate event copies the prize plan, without winners or hand-off status.

Stored in `contests/{id}/prizes`, publicly readable and written by staff. The event keeps `prizeFinal`, `prizeSkip` and
`prizeShowValue`. **Publish the updated firestore.rules.** Included in backups and in event deletion.
Later phases (sponsor access, winner alerts and emails, e-gift codes, shipping addresses, templates, inventory,
Best in Show voting, raffle, discount codes) are in the "Switchback prizes" plan doc.

## Sponsors and Sponsor access (prizes phase 2)

- **Competition page → Sponsors and Sponsor access** (`#/k/{id}/sponsors`, moderators): add sponsors with a name,
  website, logo (shrunk to 320 px), staff notes, and **Sponsor access** emails (one per line). Logos show as a "Thanks
  to our sponsors" strip on the competition page and each event page, and beside prize credits.
- **Prize editor:** pick the sponsor from the list (or "Other" with a typed name). Tick "Someone needs to make or produce
  this" to set a **made-by date** (defaults to the day before the event) and a status: to do, made, or delivered to organizer.
  Manage → Prizes shows a **Make and deliver** board for the event.
- **Sponsor access:** someone signed in with one of those emails gets a **Sponsor** button and **My sponsor work**
  (`#/sponsor`). It shows the prizes they owe across the competition's events, with Mark made and Mark delivered buttons, and
  their numbers: prizes provided, total value, and class entries reached. They can change only the make-and-deliver
  status of their own prizes, and never see registrations or scores.
- **Reminders:** a daily job (cron `0 14 * * *`, about 8 am Central) emails each sponsor 14, 7 and 1 days before a
  made-by date for anything not yet made. The day before, the event's moderators get a list of everything still
  outstanding. Each reminder is sent once.

Stored in `competitions/{id}/sponsors` (public) and `sponsorAccess/{email}__{compId}` (that person and staff).
**Publish the updated firestore.rules.** Both are included in backups.

## Winner messages, e-gift codes and shipping (prizes phase 3)

- **E-gift codes:** for an "E-gift card" prize, staff (prize editor) or the prize's sponsor (My sponsor work → Enter code)
  add the code, any terms, and a use-by date or "No expiry". Codes live in `contests/{id}/prizeCodes/{prize}`, which only
  the organizers, that prize's sponsor and the winner can read. Prize cards show "code ready" or "code needed".
- **Results and prizes email** (Results tab, or the top of Manage → Prizes): one button emails everyone. Winners get one
  email with their prizes (codes, trophy text, pick-up or shipping) on top and their results below; everyone else gets
  their results. A parent gets one email covering all their youth drivers. **Preview and send** shows the real emails, the
  prizes nobody has yet, gift cards with no code, and winners without an email address. Every class with scores has to be
  marked final first.
  - On a contest day the emails wait until 6 PM in the event's time zone, and **Cancel** works until then. Pressed after
    that, or on another day, they go right away. Resend's free plan allows 100 emails a day and its day starts at midnight
    UTC: 6 PM Central in winter, 7 PM during daylight saving time, so in summer they wait until 7 PM.
  - Held emails go out with the 10-minute job, using the winners and prizes as they are then. If a class was reopened, they
    wait until it's final again (after three days they're stopped). If the daily limit runs out part-way, the rest go
    out by themselves after it resets, and nobody gets it twice. Needs GOOGLE_SA_KEY.
  - Endpoint: `POST /api/results-email` with `mode` `send`, `test` or `cancel`, organizers only. Progress is kept in
    `contests/{id}/private/resultsMail`.
- **A prize email on its own** (Manage → Prizes, on each final class and each award with a winner): **Tell winners now**
  sends sooner than the results email; after it has gone out, the button is for late changes and only emails winners who
  haven't been told. Winners with phone alerts on also get an alert. What was sent, and to whom, is recorded on the event
  (`prizeNotified`, `prizeNotifiedTo`), so a prize that changes hands counts as not sent. Endpoint: `POST /api/prize-notify`.
- **Shipping:** set a prize's hand-off to "To ship" or "Owed". The winner adds an address in **My garage → My prizes**
  (`contests/{id}/shipping/{uid}`, visible to them and the event's organizers, and optionally saved to
  `profiles/{uid}/private/address`). Staff see "Ship to: …" under the prize. The sponsor pays shipping, and the app doesn't track the cost.
- **My garage → My prizes:** each driver's prizes across events, with status, tracking, e-gift codes (with a copy button),
  and the shipping address form.

**Publish the updated firestore.rules.** Codes and shipping addresses are included in backups and in event deletion.

## Prize templates, inventory, costs and reports (prizes phase 4)

All on **Manage → Prizes**:
- **Prize plan templates:** "Save this plan as a template…" stores every prize (photos, sponsors, values, cost, made-by
  timing as days before the event) without winners or status. "Use it here" adds a template's prizes to an event,
  matching class prizes to classes with the same name (any it can't match are listed). Templates can be shared with all
  competitions. **Make default** gives every new event in the competition that prize table automatically.
  Duplicate event also copies costs and resets made-by status.
- **Inventory** (per competition, staff only): items with stock on hand and cost each. Link a prize to an item in the prize
  editor (its title, kind and cost fill in). Stock goes down by one when that prize is marked picked up or shipped, and back
  up if that's undone. The card warns when an event plans more than is on hand.
- **Costs:** "Cost to you" on each prize (staff only, `contests/{id}/prizeCosts`).
- **Numbers:** for the event, retail value, cost to you, value from sponsors, a per-sponsor table, and prizes not yet handed
  out. **Season totals** adds the competition's events into one table.

Stored in `prizeplans/{id}` (+ `items`), `competitions/{id}/inventory` and `contests/{id}/prizeCosts`.
**Publish the updated firestore.rules.** All are included in backups.

## Show and Shine, raffle, discount codes and season awards (prizes phase 5)

**Show and Shine (Best in Show by scale).** Turn it on in **Manage → Setup → Show and Shine**.
- Each contestant enters **one** truck in **one** scale (1/18, 1/24 or 1/30), so nobody can win more than one scale. They enter on the registration form (picking a truck from My garage brings its photo and scale), and staff can add, change or remove an entry at check-in (the "Show and Shine" button on a driver's card, with a photo).
- Cars in My garage have a scale (see "Brands, models and sorting"). A 1/32 truck competes with 1/30.
- **Open voting** in Setup. That turns on a big QR code on the **TV** tab and sends a phone alert to drivers with alerts on. "Hide QR code" puts the TV back to the scoreboard.
- Voters scan the code (no sign-in). Screen 1: who's voting on this phone (add kids by first name, up to 6). Screen 2: "I'm here with…", where they pick every driver they came with; there's no going back. Screen 3: one favorite per scale for each person, with the trucks of the people they came with greyed out. One set of ballots per phone.
- **Voting station:** "Open a voting station" opens the same flow for a shared tablet; it resets for the next person.
- **Gate-marker backup:** if you count paper votes instead, type the counts under "Counted gate markers instead?" They're added to the phone votes.
- **Close voting** shows the counts. A tie in a scale gives a **Start a runoff** button: voting reopens between the tied trucks only (the other scales keep their winners). Then **Confirm winners**: the Best in Show prizes for each scale (Prizes tab → Best in Show) go to the winners, and the winners show on the Info page. "Notify winners" works like the class prizes.
- Ballots are an honor system: someone determined could vote from several phones. Watch the count against the crowd size.

**Raffle and door prizes** (Prizes tab). Choose the mode: free door prizes (every checked-in driver gets one entry), paid tickets by name (record each buyer and how many tickets), or numbered paper tickets (enter the first and last number sold). Add raffle prizes, then **Draw**. Must be present to win: "Not here" skips that ticket and draws again. Someone who already won is out of the later draws. The draw history is kept for organizers only. Check your local raffle rules before selling tickets.

**Discount codes for everyone** (Prizes tab). Add one shared code (for example a sponsor's 15% off). Each driver sees it on the event's Info page and in My garage once they're checked in, and gets one email with it when they're marked present (needs RESEND_API_KEY and MAIL_FROM, already set up).

**Season awards.** In the competition settings, tick **Season awards**. The competition page then shows the season champions (top 3 overall and each class leader), marked "so far" until a moderator presses **Mark the season final**.

**After deploying:** publish the updated `firestore.rules` (new: ssEntries, ballots, perks, and the car scale field).

## Calendar invites for drivers

- In **Setup → Contest days**, set **Doors open** and **Contest ends** (leave blank for all-day entries).
- The registration confirmation email now carries a calendar invite. Gmail, Outlook and Apple Mail show an "Add to calendar" button for it (Gmail may add it on its own, depending on the driver's settings). It holds each contest day, plus setup day for drivers who said they'd help set up (any "Other date" whose label contains "setup").
- After registering, drivers also get **Google Calendar** and **Apple / Outlook (.ics)** buttons on the "You're in!" screen and on their registration page.
- If you change the dates, times, setup day, place or name of a published event and save Setup, you're asked whether to email registered drivers an updated invite. It replaces the old entry on their calendar. Each invite is one email toward Resend's 100 a day.
- When a driver withdraws, they get a cancellation that removes the entry from their calendar (and their Show and Shine entry is removed).
- No calendar access is asked of anyone: it all works through the email invite and the buttons.

## Common prizes

On **Manage → Prizes**, the **Common prizes** card lets you enter a prize once and give it to many class places.
- **+ Trophy for every class** adds a trophy ticked for 1st, 2nd and 3rd in every class. Each one is named by its class and place, like "Pro 1st Place Trophy". Tick what goes on the trophy (event name, contest date, class, place, winner's name, plus an extra line); that text goes in the winner's email and shows on the prize.
- **+ Common prize** (a gift card, a product…) starts with nothing ticked. Tick each class and place that gets it. The 1st/2nd/3rd buttons tick or untick a whole column, a class name ticks or unticks its row, and there are Tick all / Untick all.
- Editing the common prize changes every ticked box. Editing one from its class card makes that one **customized** (marked * in the grid); later common edits skip it until you press **Re-link to common**.
- Prizes added with **+ Prize** in a class card are given in addition to the common ones.
- Unticking a box removes that prize; you're asked first if it was customized or already handed out.
- New classes start unticked, except on prizes with **Tick classes added later too** (on by default for trophies).
- Prize plan templates and Duplicate event keep common prizes and their ticks (matched by class name in templates).
- E-gift codes are still entered on each class's prize, since every winner needs their own code.

**After deploying:** publish the updated `firestore.rules` (new: commonPrizes).

## Prize order

**Manage → Prizes → Prize order** lists the prize types (Trophy, Product, Gift card…). Use the arrows to put them in the order you want; prizes in each class place show in that order, then by value (highest first). **Make this the competition default** saves it for every new event; changing it on an event affects only that event (**Use the competition default** goes back). The ↑↓ arrows on a prize inside a class card give that class its own order; **Clear custom order** puts classes back on the default.

## Sponsor checklist

My sponsor work now shows a checklist with four color-coded statuses: **In progress** (amber, at the top), **Not started** (red), **Complete, but not delivered** (blue), and **Delivered** (green, folded away).
- Buttons on each prize move it along: Start → Mark complete → Mark delivered…, with Undo to step back.
- **Mark delivered** asks how: handed off to the contest organizer, dropped off at contest headquarters (who has it or where), or shipped (courier and tracking number; the number links to the UPS, USPS, FedEx or DHL tracking page). A note and a photo can go with it.
- **Note** on any prize sends the organizers a note.
- Tick prizes (or a whole group) and change them all at once.
- **Group by** Event, Award type or Class.
- Tracking numbers, notes and photos are visible only to the organizers and that sponsor.
- Organizers see the same colors, delivery details and notes on Manage → Prizes → Make and deliver.

**Organizer alerts:** each sponsor update sends the event's moderators one phone alert (only moderators who turned on phone alerts for that event; if you had alerts on before this update, open the event once so your alerts get linked to your email). At about 10 PM Central, the moderators get **one email** for the day listing every sponsor update with tracking links. No updates, no email.

**Overdue and received (organizers).** On Make and deliver, prizes past their made-by date that aren't complete get a red **Overdue** badge and go to the top. For each sponsor with overdue prizes there's a **Nudge** button: one reminder email to that sponsor's Sponsor-access contacts listing what's overdue (replies come to you), at most once a day per sponsor per event. Delivered prizes have a **Received** checkbox: tick it when the prize is in your hands, so a shipped prize shows as arrived. The sponsor sees "Organizer received it ✓".

**After deploying:** publish the updated `firestore.rules` (new: prizeDelivery, the In progress status, received, the email on alert sign-ups).

## Entry fees at check-in

- **Setup → Check-in and entry fees:** tick how the event takes money (Cash, PayPal, Zelle, Venmo, Cash App). **Use my payment codes** makes your codes the ones shown at the table.
- **My garage → Payment codes** (organizers only): your PayPal, Zelle, Venmo and Cash App handle and/or a picture of your QR code. They follow you to every event you run. Anyone signed in can see them, the same as showing your code at the table.
- **At check-in:** after you mark a driver present, the card shows **Collect $X. Payment method?** Tap the method (it lights up), then **Mark paid**. For PayPal, Zelle, Venmo and Cash App, **Show code** opens your code big enough to scan. **Split between two** lights up and shows two rows (method and amount; typing the first amount fills in the rest), then **Mark paid**. Nothing is saved until Mark paid. Recording a payment ticks Paid on all their entries. Once someone is paid in full they can't be charged again (Undo payment first to correct it); with payment methods turned on, the per-entry Paid boxes follow the recorded payment and can't be ticked by hand.
- **+ Donation** on a checked-in driver records extra money (amount and method, with Show code for non-cash) separately from entry fees. The ✕ next to a donation removes it. The Dashboard shows donations apart from fees.
- The Dashboard's Collected tile shows totals by method.

## No-show timer

**Setup → Check-in and entry fees → No-show timer:** turn it on and set the minutes. When a driver is called, run control counts down; once time is up it turns red, and **No-show (to back)** moves them to the back of the line with one tap. The driver's phone shows the same countdown.

## Email sign-in links from our own address

Firebase's own sign-in emails come from noreply@…firebaseapp.com and often land in Junk or arrive late (especially iCloud). Switchback now sends the sign-in link itself, from MAIL_FROM through Resend, and falls back to Firebase's email if it can't.

**One-time setup:** Google Cloud console → IAM & Admin → IAM → find the Switchback service account (the one in GOOGLE_SA_KEY) → Edit → **Add another role** → **Firebase Authentication Admin** → Save. Until that's done, sign-in emails keep coming from Firebase as before.

- One link per address per minute, 8 an hour from one connection.
- Each link counts toward Resend's 100 emails a day. If that's used up, Firebase sends the link instead.
- After sending, the sign-in page says where to look (Spam/Junk, Promotions), who it comes from, and lets you send again after 60 seconds.

## Registration: entries per class and youth drivers

**Form builder (Setup → Registration form → Class picker):**
- **Entries per driver in each class:** "Once" gives a checkbox per class; "Up to N" gives each driver a dropdown of how many entries (trucks) they enter.
- **Parents can bring youth drivers (12 and under)** and **Most youth drivers per registration** (up to 6, default 5).

**On the form:**
- "No, 17 or younger" shows the note that drivers 12 and under can't register themselves, and a required "I certify that I am 13 years of age or older" checkbox. Those drivers pay the youth fee and can't add youth drivers.
- "Yes, 18 or older" makes "Check here if you are a parent bringing youth drivers (12 and under)" available (off by default). Ticked: "How many youth drivers are you bringing?" (asked once), an optional consent to show first names or nicknames (first name or nickname only), and then each class has a row for You and for each youth driver. A parent doesn't have to enter any class themselves.
- The total updates as you go: the registrant's entries at their rate, youth drivers' at the youth rate.

**Afterwards:** check-in, the schedule, score cards and results show the nickname (with the parent's short name), or "Youth Driver 1, 2…" without consent. Staff can fill in or fix nicknames at check-in only when the parent consented. Registrations made before this change keep working: their extra entries show as Youth Driver 1, 2….

**After deploying:** publish the updated `firestore.rules`.

## Trucks and car numbers

- **My garage:** every truck has its own **Car number**. The driver's number is now the **Default car number**: the first truck starts with it, and it's used for a truck without a number or an entry with no truck picked. Two trucks with the same number get a warning.
- **Registration:** each entry has its own **car** picker, for you and for each youth driver (one per truck when several entries are allowed). The same truck can be picked for more than one driver; the form shows "Shared with …".
- **At the event:** runs show the number and name of the truck picked for that entry. At check-in, **Truck** under each entry lets staff switch to another of the registrant's trucks or type another number (for a swap on the day); the run updates.
- Show and Shine uses the chosen truck's number.

**After deploying:** publish the updated `firestore.rules` (the number field on garage trucks).

### Brands, models and sorting

- **Brand and Model** are menus. A listed model fills in its scale. **Other** (model), **Other brand** and **Custom Build** open a box to type in, and then the driver picks the scale. **Body or version** is optional.
- **Trucks saved before the menus** show a suggested match from their old text ("Is this Axial SCX24, Bronco?"). Nothing changes until the driver taps **Looks right**, **Change** or **Keep as written**.
- **Sort by** scale, brand and model (the default), car number, or name, in either direction. **Group by scale** adds a heading per scale. The choice is remembered on that phone.
- **To add a brand or model**, edit `LIST` in `public/lib/trucks.js` and the count in `test/trucks.test.mjs`.

## Sign-in codes for the home-screen app

On iPhone, an app added to the home screen keeps its own sign-in, and email links always open in Safari. So the sign-in email now also carries a **6-digit code** (when it's sent from our address). After "Send link", the sign-in page shows **"Using the app from your home screen?"** with a box for the code. The code signs into the same account as the link or Google (matched by email), works once, for 10 minutes, with 5 tries. Only a hash of the code is stored.

Needs: the service account with **Firebase Authentication Admin** (same as the emails from our address). If the email comes from Firebase instead, there's no code; use Continue with Google in the home-screen app.
