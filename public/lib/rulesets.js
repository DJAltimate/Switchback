// Built-in rulesets. Point values come from each organization's published rules (see `source` and `checked`).
// Summaries are short paraphrases for judges and drivers; the organization's own rulebook is the authority.
// Rules change: re-check the source before a sanctioned event. Admins update these in the app (Admin > Rulesets, which
// saves to standards/{id}); once published there, that version is used instead of the one in this file.
//
// Fields map onto contest settings:
//   scoreButtons  judge buttons (negative pts = awards such as gate progress, positive = penalties)
//   timeLimitSec  course time
//   pointOut      run ends once penalty points reach this (awards don't count toward it)
//   dnfScore      a pointed-out run (or a timed-out run when timeoutRule is 'dnf') scores this plus its awards
//   timeoutRule   'dnf' or 'penalty' (adds timePenalty)
const b = (id, label, pts) => ({id, label, pts});

export const RULESETS = [
  {
    id: 'mrr', name: 'Mini Rock Rumble', version: 'House rules', checked: '2026-12-07',
    source: '', site: '', own: true,
    scale: 'Tabletop micro crawlers', timeLimitSec: 480, pointOut: 180, dnfScore: 180, timeoutRule: 'penalty', timePenalty: 20,
    scoreButtons: [b('prog', 'Progress (gate cleared)', -3), b('gate', 'Gate touch', 10), b('roll', 'Rollover', 5), b('hoj', 'Hand of Judge', 10), b('lava', 'LAVA!!!', 20), b('bonus', 'BONUS', -5)],
    summary: `Contestants pass through gates in numerical order through the course. Lowest score wins.
Each gate is either cleared, touched or skipped. Only a cleared gate earns the -3. Once a gate is touched it's done: the contestant takes one gate touch penalty and moves on to the next gate.
Rollovers are when the bottoms of all 4 wheels leave the ground. If a contestant can recover their vehicle from a rollover by driving skill then that is the only penalty. If the judge needs to pick their car up to reset it, that's a "hand of judge". Contestants are not allowed to touch their vehicle once their run has begun and until it ends.
LAVA!!! penalties are when any part of the vehicle touches the table below the tiles or falls off the course. A LAVA!!! penalty resulting from a rollover (vehicle rolls over from falling off an obstacle, and into Lava) only results in the LAVA penalty (no additional hand of judge or rollover points are added).
Bonus points are for bonus gates or bonus obstacles listed on the course, or at the finish line.
Where the course splits into two bonus paths, drivers pick one path and can't go back for the other. Missing a bonus gate costs nothing, but touching a bonus gate marker is still a gate touch.
The timer stops when the front wheels touch the finish line, and the course run is over. If there's a bonus obstacle after the finish, the contestant can then try it. Making it earns the bonus, and penalties don't count there.`,
  },
  {
    id: 'sorrca-2024', name: 'SORRCA', version: 'Living Rules, June 2024 revision', checked: '2026-12-06',
    source: 'https://geisharacing.com/wp-content/uploads/2024/06/SORRCA-RULES-2024-1.pdf', site: 'https://www.sorrca.com',
    scale: '1/10 scale', timeLimitSec: 360, pointOut: 60, dnfScore: 80, timeoutRule: 'dnf', timePenalty: 0,
    scoreButtons: [b('prog', 'Gate progress', -2), b('bonus', 'Bonus gate (only if finished)', -5), b('rev', 'Reverse', 1), b('recov', 'Self-recovery (winch, ladders, jack)', 3),
      b('roll', 'Rollover', 5), b('gate', 'Gate marker', 10), b('bound', 'Boundary marker', 10), b('dir', 'Course direction', 10), b('touch', 'Touch / reposition / repair', 10), b('assist', 'Assisted recovery', 10)],
    summary: `Scale rock crawling for 1/10 rigs, scored golf-style. Each gate cleared in order earns progress (-2); bonus gates (-5) count only if the course is finished. Penalties: reverse +1, self-recovery +3, rollover +5, and +10 for a gate marker, boundary marker, wrong course direction, a touch or reposition, a repair or an assisted recovery. An off-course repair is +10 and takes a minute off the clock.
Course time is at least 6 minutes. Reaching the point-out (60, or 80 if the organizer chooses) ends the run; a DNF scores the point-out plus 20, keeping gate progress. A did-not-start scores the point-out plus 50.
Classes 1 (daily driver), 2 (modified 4x4) and 3 (rock crawler) have their own gate widths and limits, and scale points can lower a rig's score. This app doesn't calculate scale points: add them by editing the score.`,
  },
  {
    id: 'wrcca-2024', name: 'WRCCA', version: 'Official rules 2024-2025', checked: '2026-12-06',
    source: 'https://docs.google.com/document/d/1w23pfh-5eU3EVw_xHwyT4FpYbqhNUs5LeJBRLAwtGak/mobilebasic', site: '',
    scale: '1/10 competition crawlers', timeLimitSec: 360, pointOut: 40, dnfScore: 40, timeoutRule: 'dnf', timePenalty: 0,
    scoreButtons: [b('prog', 'Gate progress', -2), b('rev', 'Reverse', 1), b('roll', 'Rollover', 5), b('gate', 'Gate marker', 10), b('bound', 'Boundary marker', 10), b('touch', 'Touch / reposition / repair', 10), b('dir', 'Course direction', 10)],
    summary: `Competition crawling (World Radio Controlled Crawler Association). Every gate cleared in its direction earns -2 progress. Penalties: reverse +1, rollover +5, and +10 for a gate marker, boundary marker, a touch, reposition or repair, or wrong course direction. If only part of the rig clears a gate, the gate still counts but takes a +10 marker penalty.
A DNF scores 40 plus progress earned; a did-not-start scores 50. Organizers may cap a course at 40 points (ends the run as a DNF) and a single gate at 20. The rulebook leaves course time to the organizer: 6 minutes is set here, change it under Setup.
Ties go to the driver with more perfect course scores, then a one-course shootout (or, optionally, lowest total time). Classes: Super, Pro, Mini, Sportsman and Performance Scale.`,
  },
  {
    id: 'rcmcca-2025', name: 'RCMCCA', version: '2025 season rules', checked: '2026-12-06',
    source: 'https://www.rcmcca.org', site: 'https://www.rcmcca.org',
    scale: '1/24 and 1/18 micro crawlers', timeLimitSec: 360, pointOut: 50, dnfScore: 50, timeoutRule: 'penalty', timePenalty: 50,
    scoreButtons: [b('prog', 'Gate progress', -2), b('bonus', 'Bonus gate (only if finished)', -10), b('rev', 'Reverse (V2 rules)', 1), b('swinch', 'Self winch (terrain)', 2), b('roll', 'Rollover', 5), b('stick', 'Winch stick', 5),
      b('gate', 'Gate marker', 10), b('touch', 'Vehicle touch', 10), b('repair', 'Repair', 10), b('skip', 'Gate skip', 30)],
    summary: `Micro crawler rules (Radio Control Micro Crawler Competition Association). Each gate passed in its direction earns -2 progress, even if a marker is touched. Bonus gates (-10, usually 2 or 3 per course) count only if the course is finished in time.
Penalties: gate marker +10, rollover the driver can recover +5, vehicle touch +10, self winch off terrain +2, winch stick +5, repair +10 (off-course repairs also lose a minute), gate skip +30. Reverse is free under V1 rules and +1 under V2; remove that button for V1.
Each attempt has 6 minutes; not finishing in time adds +50. A run ends at 50 penalty points (60 under V2), scored as the cap plus progress. Drivers usually get three attempts, added together; ties go to the faster time. Classes 1, 2 and 3 (plus optional Class 0 for stock SCX24s) set tire, wheel, body and gate sizes.`,
  },
  {
    id: 'werc-2024', name: 'W.E. R.C. Rock', version: '2024 rules', checked: '2026-12-06',
    source: 'https://rccrawler.com/forums/threads/we-rc-rock-rules-2024.633586', site: '',
    scale: '1.9 and 2.2 rock buggies', timeLimitSec: 360, pointOut: 50, dnfScore: 50, timeoutRule: 'dnf', timePenalty: 0,
    scoreButtons: [b('prog', 'Gate progress', -2), b('bonus', 'Bonus gate (only if finished)', -15), b('rev', 'Reverse', 1), b('roll', 'Rollover', 5), b('repo', 'Reposition', 10), b('gate', 'Gate touch', 10), b('oob', 'Out of bounds', 10)],
    summary: `Scale rock buggy competitions in the style of full-size W.E. Rock events, where realism matters. Each course usually has 5 progress gates (-2 each, both axles through, in the right direction) and 2 bonus gates (-15 each, counted only if the course is finished). Start and finish gates give no progress but are live.
Penalties: reverse +1, rollover +5, reposition +10, gate touch +10, out-of-bounds line +10. A run is a DNF once penalties reach 50, scored 50 minus progress; a did-not-start is 60. Course time is 6 minutes, timed axle to axle. The rules don't say how a time-out is scored: it's treated as a DNF here.
Realism bonuses and penalties (engine, moonbuggy, cage, interior) apply once per event, not per run; add them by editing scores. Classes: 1.9 Pro Mod, 1.9 Unlimited, 2.2 Unlimited. Rigs must weigh at least 7 lb.`,
  },
];
