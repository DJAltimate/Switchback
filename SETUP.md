# RC Crawl Events: setup guide (about 45 minutes, all free tiers)

The app works right now in DEMO MODE with no accounts: open index.html through any web server
(for example `python3 -m http.server`) and click around. Follow these steps to make it real.

## 1. Firebase (database + login)
1. Go to console.firebase.google.com > Add project (turn Google Analytics off).
2. Build > **Firestore Database** > Create database > production mode > pick a US region.
3. Build > **Authentication** > Get started > enable **Google** and **Email/Password** (turn on "Email link (passwordless sign-in)").
4. Authentication > Settings > Authorized domains: add your Cloudflare domain (step 3) once you have it.
5. Project settings (gear) > Your apps > Web (</>) > register app. Copy the config values into `config.js`.
6. Firestore > Rules tab: paste the contents of `firestore.rules` and Publish. (Re-paste this after every update to the project.)
7. **Make yourself admin:** sign in to the site once with Google. Authentication > Users: copy your User UID.
   Firestore > Start collection `admins` > Document ID = your UID > add any field (e.g. `ok` = true).

## 2. Email (Resend, free tier)
1. resend.com > create account > API Keys > create a key.
2. To send from your own domain, add the domain in Resend and add the DNS records it shows (Cloudflare DNS makes this easy).
   Without a domain, Resend can only send to your own email address, so do this before real registration.

## 3. Cloudflare Pages (hosting + the email function)
1. Put this folder in a GitHub repo (or use Wrangler direct upload).
2. dash.cloudflare.com > Workers & Pages > Create > Pages > connect the repo. Build command: none. Output directory: `/`.
3. Settings > Environment variables (Production), add:
   - `FIREBASE_API_KEY` (same apiKey as config.js)
   - `FIREBASE_PROJECT_ID`
   - `RESEND_API_KEY`
   - `MAIL_FROM` (for example `Mini Rock Rumble <events@yourdomain.com>`)
4. Redeploy. Add the new `*.pages.dev` domain (or your own) to Firebase Authorized domains.

## 4. First run
1. Sign in with your admin account > **+ New contest** > Setup tab: fill in dates, courses, classes, rules, playlist link > check Published and Registration open > Save.
2. Register as a test contestant from another account and confirm the email arrives.
3. Day of: Check-in tab (present, paid, tech), then Run control to call people.

## Notes
- Apple sign-in is left out on purpose (it needs a paid Apple developer account). It can be added later.
- Child privacy: the form only asks the registrant for a number of extra young drivers. Never add fields for a child's name or birthday.
- Judging: set scoring buttons, time limit and a 6-digit judge PIN under Setup. Judges sign in, open the Judge tab and enter the PIN once.
  The PIN is checked by the database rules, not by the page. Use 6 digits and change it per event; rotate it in Setup and delete a judge under Firestore > contests > judges if needed.
- Admin can fix any score under the Scores tab (edits keep a history of earlier totals).
- Tests: `node test/queue.test.mjs`, `node test/email.test.mjs` and `node test/scoring.test.mjs`.
