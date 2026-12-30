import {init, DEMO} from './lib/store.js';
import {initBugs, bugsPage, watchBugCount, blog, feedSeen} from './bugs.js';
import {classRows, eventClassFrom, eventOnly, compClassOf} from './lib/classes.js';
import {normNumber, numberError, numberDocId, wanted, clashes} from './lib/numbers.js';
import {initOrgs, watchComps, watchTeam, onComps, compById, myComps, myModComps, isStaffOf, onTeamOf, canDo, roleOf, isOrgOf, applyPage, adminPage, compPage, orgClick, comps, contestSeasonId, seasonById, titlesOf, seasonsOf, seasonGroups, seasonPicker, seasonHead, seasonBody, SEASONVIEW, contestSeriesId, seriesById, allSeasons, today as todayDate} from './orgs.js';
import {seasonStatus} from './lib/seasons.js';
import {seasonsOn as seasonsOnDate, rangeText} from './lib/seasons.js';
import {usageLevel, eventUsage, limitsOf} from './lib/plans.js';
import {deriveQueue, applyFree} from './lib/queue.js';
import {calcTotal, rankClass, fmtTime, tvClock, runElapsed, endPause, runMarks} from './lib/scoring.js';
import {watchStandards, watchOwn, findRuleset, rulesetOptions, newerRuleset, newerRulesetHTML, saveScoringAs, askRulesetName} from './rulesets.js';
import {rulesetPatch, stampOf} from './lib/rulesetops.js';
import {pushPatch} from './lib/pushdown.js';
import {formOf, fieldsHTML, readAnswer, missingAnswers, cleanAnswers, answersText, builderHTML, BUILT_IN_FORMS, newFieldId} from './forms.js';
import {cardSig, compareCards, canFinalize} from './lib/twojudge.js';
import {MAX_GATES, SKIP_ID, keepFixes, gateCount, gateHoles, gateRepeats, usesGates, withSkipButton, keepGates, blankGates, fitGates, markGate, setGate, finishGates, gateCounts, gateTaps, gateLine, clearedButton, gateDiffs, touchButton, tally, ownTouches, BONUS_TOUCH, OTHER_BONUS, courseStops, stopName, stops, stopDiffs, numbered, stopDone} from './lib/gates.js';
import {initGates, isGateButton, tapGate, gateBarHTML, showGate, paintGatePartner, gateCompareHTML, gateEditTap, bonusTap, compareTap, chipAt} from './gates.js';
import {bonusAfter, bonusButton, fitAfter, setAfter, madeAfter, nudgeAfter, finishLabel} from './lib/finish.js';
import {initFinish, afterHTML, afterSetupHTML} from './finish.js';
import {BUILD} from './build.js';
import {setupBase, mergeSetup, unsavedKeys} from './lib/setupmerge.js';
import {initSetupBar, setupBarHTML, updateSetupBar, setupSaved, setupSaveFailed, mayLeaveSetup} from './setupbar.js';
import {manageHeadHTML} from './managehead.js';
import {topButtonsHTML, setTopCount} from './topbar.js';
import {pageTitle} from './lib/pagetitle.js';
import {paint, afterPaint} from './lib/paint.js';
import {initResultsMail} from './resultsmail.js';
import {initContacts, saveWithEmail, watchMine as watchMyEntry} from './contacts.js';
import {initBoard, exportCSV, exportText, resultsExtras, shareResult, podium, boardHTML} from './board.js';
import {entered} from './lib/nextevent.js';
import {initPush, isIOS, standalone, pushCard, pushState, pushOn, pushTest, pushOff} from './push.js';
import {initDevCheck, CHK, checkTab, runChecks, saveCheck, checksHTML, practiceTab, practiceClick} from './devcheck.js';
import {setupProblem, fixCourses, plainNumbers, plainScore} from './lib/setupcheck.js';
import {initScoreHist, audit, historyHTML, disputesHTML, saveScore} from './scorehist.js';
import {initScoreEdit, scoresTab} from './scoreedit.js';
import {initQrCheckin, ckCodeHTML, ckTab, ckScan, ckScanStop, myCard, myAlerts} from './qrcheckin.js';
import {initSchedTable, schedHTML, notReady, rosterStatus, judgeRoster, removeJudge, scheduleTab, moveRun, nudgeRun, pinJudge} from './schedtable.js';
import {initRunFlow, watchWrites, watchAllReplies, flowChanged, started, waitStart, answerHTML, noShow} from './runflow.js';
import {isLeft} from './lib/runalerts.js';
import {initPublish, publishSoon, sendPush, schedArrived} from './publish.js';
import {initSeriesForm, seriesFormHTML, afterSetupSave} from './seriesform.js';
import {initRegister, reg, register, isMinor, isAdultReg, ccFor, liveNumbers, regRedraw, spotsPill, submitReg, regCheck, calKey, calUpdate} from './register.js';
import {initCheckin, checkin, publishClassUse, ckList, entryById, slotById, setPresent} from './checkin.js';
import {initRunControl, dn, runsNow, queueNow, runControl, truckPick, setTruck, kidNamesHTML, saveKidName, collectedOf, noShowTimer, setState, callRun, judgeEdit} from './runcontrol.js';
import {initInfoTab, gateCountText, courseMapSVG, info} from './infotab.js';
import {OPEN_TIME, linksPath, linksFrom, pullLinks} from './lib/courselinks.js';
import {initSlots, slotsFor, runCar, baseRun, lateSlots, regChangeAlert, joinLine, patchRun} from './slots.js';
import {initHome, CONTESTS, watchContests, tellContests, onContests, listPage, newContest} from './home.js';
import {initPractice, watchJoined, practiceBar, practiceGate, joinPage, resumeJoin, practiceButton, practiceCard, practiceJob} from './practice.js';
import {isPractice, keepPractice} from './lib/practice.js';
import {initAudio, audioState, oscCapture, oscTake, pauseSnd, resumeSnd, sset, saveSnd, audio, unlockAudio, stopPack, followPack, stopPreview, previewSlot, beepLow, beepHigh, clink, warnTick, doubleBeep, buzzerEnd, pointOutSnd, submitChime, undoBloop, dingDong, onDeckChime, deckSnd, reliefAlert, checkTick, presentTick, popNew, sndPanel, runSounds, resultSounds} from './audio.js';
import {planSchedule, cycleTimes, orderChanged, sameFamily, openSeats} from './lib/schedule.js';
import {ROSTER, judgeStatus, nextRun, sortRoster} from './lib/roster.js';
import {eventStats} from './lib/stats.js';
import {makeIdentity, chosenName} from './lib/identity.js';
import {classUsage, splitRequest, placeInLine} from './lib/waitlist.js';
import {qrSVG} from './lib/qr.js';
import {initMyStats, statsPage} from './mystats.js';
import {initDriverCard, publicCard} from './drivercard.js';
import {initTruckCard, truckCardPage, publicTruck} from './truckcard.js';
import {initRivals} from './rivals.js';
import {initJudgeBars, watchJudgeRivals, syncJudgeRivals, saveJudgeBars, isRival, myBar, barAtLine, barredSeat, barReason, barMsg} from './judgebars.js';
import {resultChanges, stable} from './lib/driverstats.js';
import {recapOf} from './lib/recap.js';
import {initRecapCard} from './recapcard.js';
import {initFirstTime, asksFirst, earlierDrivers} from './firsttime.js';
import {initProfile, profilePage, profileClick, loadProfile, loadCars, saveProfile, shrinkPhoto, carNum, buildSaved} from './profile.js';
import {SLOTS, slotOf, mapsToNotes, parseWav, fromB64} from './lib/sounds.js';
import {ask} from './lib/ask.js';
import {leftoverIds, matchClass} from './lib/runmatch.js';
import {syncReg} from './regsync.js';
import {disp, totals, slotWho, kidName, slotLabel, nick, carKey, slotCar, regChange, runKid} from './lib/youth.js';
import {calEvents, icsText, googleLinks} from './lib/ics.js';
import {TZS, DEFAULT_TZ, tzOf, eventDays, eventStart, regState, regFields, regLine, fmtWhen, fmtDays, closeShown, liveWins} from './lib/regwindow.js';
import {initEarly, regFor, isReturning} from './early.js';
import {initSponsors, sponsorsPage, sponsorWork, watchSponsors, onSponsors, sponsorStrip, watchMine, onMine, mySponsorLinks} from './sponsors.js';
import {dropSponsorPhoto} from './lib/prizephoto.js';
import {photosWaiting} from './prizephoto.js';
import {initPrizes, prizesFollow, prizesTab, prizeInfoHTML, prizeLine, applyPlan, setBisWinners, addPrize} from './prizes.js';
import {initSS, ssRegSync, ssRegInit, ssRegHTML, ssCheck, ssSnapshot, ssSaveFromForm, ssCheckinBit, shineTab, voteTvHTML, votePage, bisWinnersHTML} from './showshine.js';
import {initRaffle, perksDriverHTML} from './raffle.js';
import {initFit, scaleOnlyHTML, scaleChanged} from './classfit.js';
import {initMove, moveBit, techStop} from './movedesk.js';
import {initWalkins, walkIn, addDriver, classSteps} from './walkins.js';
import {initWalkLinks, watchAsks, askNote} from './walklinks.js';
import {initPay, payCheckinHTML, byMethod, PAY, methodsOf} from './payments.js';
import {initSounds, soundsPage, watchSets, onSets, visibleSets, setById} from './sounds.js';
const $ = s => document.querySelector(s), app = $('#app');
initFirstTime({db: () => db, get esc() { return esc; }, get toast() { return toast; }, ST: () => ST, contests: () => CONTESTS});
initRecapCard({get esc() { return esc; }, get db() { return db; }, get dateStr() { return dateStr; }});
initHome({get app() { return app; }, get esc() { return esc; }, get uid8() { return uid8; }, get slug() { return slug; }, get db() { return db; }, get user() { return user; }, get unsubs() { return unsubs; }, get skLines() { return skLines; }, get dateStr() { return dateStr; }, get regPill() { return regPill; }, get browserTz() { return browserTz; }, get toast() { return toast; }});
initPractice({get db() { return db; }, get user() { return user; }, get esc() { return esc; }, get toast() { return toast; }, get ST() { return ST; }, get uid8() { return uid8; }, now: () => now(), slotsFor: e => slotsFor(e), baseRun: (e, s) => baseRun(e, s), route: () => route(),
  changed: id => { tellContests(); if (ST.c && ST.cid === id) { ST.drawn = null; draw(ST.tab); } }});
initRunFlow({get esc() { return esc; }, get db() { return db; }, get user() { return user; }, get unsubs() { return unsubs; }, get ST() { return ST; }, get STAFF() { return STAFF; }, get TEAM() { return TEAM; }, get CAN() { return CAN; }, get draw() { return draw; }, get now() { return now; }, get toast() { return toast; }, get isMe() { return isMe; }, get dn() { return dn; }, get jName() { return jName; }, get logAct() { return logAct; }, get snapDocs() { return snapDocs; }, get restoreDocs() { return restoreDocs; },
  get runsNow() { return runsNow; }, get queueNow() { return queueNow; }, get schedRows() { return schedRows; }, get moveRun() { return moveRun; }, judging: () => ST.tab === 'judge', seated: co => !!mySeat(co), scoring: () => (ST.tab === 'judge' && !!(J.runId || J.counting))});
initSlots({get $() { return $; }, get esc() { return esc; }, get db() { return db; }, get ST() { return ST; }, get disp() { return disp; }, get TEAM() { return TEAM; }, get CAN() { return CAN; }});
initInfoTab({get $() { return $; }, get esc() { return esc; }, get db() { return db; }, get user() { return user; }, get unsubs() { return unsubs; }, get ST() { return ST; }, get STAFF() { return STAFF; }, get draw() { return draw; }, get dateStr() { return dateStr; }, get regTimer() { return regTimer; }, get now() { return now; }});
initRunControl({get $() { return $; }, get esc() { return esc; }, get db() { return db; }, get user() { return user; }, get ST() { return ST; }, get disp() { return disp; }, get draw() { return draw; }, get slotsFor() { return slotsFor; }, get runCar() { return runCar; }, get patchRun() { return patchRun; }, get schedRows() { return schedRows; }, get schedRank() { return schedRank; }, get callable() { return callable; }, get dutyMap() { return dutyMap; }, get seatCourse() { return seatCourse; }, get now() { return now; }, get TWO() { return TWO; }, get seatDoc() { return seatDoc; }, get leadFirst() { return leadFirst; }, get toast() { return toast; }, get snapDocs() { return snapDocs; }});
initCheckin({get $() { return $; }, get esc() { return esc; }, get db() { return db; }, get ST() { return ST; }, get TEAM() { return TEAM; }, get slotsFor() { return slotsFor; }, get baseRun() { return baseRun; }, get lateSlots() { return lateSlots; }, get patchRun() { return patchRun; }, get truckPick() { return truckPick; }, get kidNamesHTML() { return kidNamesHTML; }, get collectedOf() { return collectedOf; }});
initRegister({get $() { return $; }, get esc() { return esc; }, get db() { return db; }, get user() { return user; }, get ST() { return ST; }, get shortDay() { return shortDay; }, get regTimer() { return regTimer; }, get youthIds() { return youthIds; }, get now() { return now; }, get toast() { return toast; }, contests: () => CONTESTS});
initGates({get esc() { return esc; }});
initFinish({get esc() { return esc; }});
initEarly({db: () => db, user: () => user, redraw: () => { if (ST.c && ['info', 'register'].includes(ST.tab)) { ST.drawn = null; draw(ST.tab); } }});
initSeriesForm({db: () => db, get esc() { return esc; }, get toast() { return toast; }, contests: () => CONTESTS});
initPublish({get started() { return started; }, get saveJudgeBars() { return saveJudgeBars; }, get db() { return db; }, get user() { return user; }, get ST() { return ST; }, get TEAM() { return TEAM; }, get draw() { return draw; }, get DEVICE() { return DEVICE; }, get personName() { return personName; }, get isMe() { return isMe; }, get shortName() { return shortName; }, get fmtClock() { return fmtClock; }, get schedRows() { return schedRows; }, get swapBanner() { return swapBanner; }, get now() { return now; }, get toast() { return toast; }});
initJudgeBars({get personName() { return personName; }, get db() { return db; }, get user() { return user; }, get ST() { return ST; }, get draw() { return draw; }, get runsNow() { return runsNow; }, get samePerson() { return samePerson; }, get swapBanner() { return swapBanner; }});
initSchedTable({get $() { return $; }, get esc() { return esc; }, get db() { return db; }, get user() { return user; }, get ST() { return ST; }, get STAFF() { return STAFF; }, get CAN() { return CAN; }, get draw() { return draw; }, get logAct() { return logAct; }, get lateSlots() { return lateSlots; }, get dn() { return dn; }, get runsNow() { return runsNow; }, get judgeEdit() { return judgeEdit; }, get personName() { return personName; }, get samePerson() { return samePerson; }, get isMe() { return isMe; }, get shortName() { return shortName; }, get judgeLabel() { return judgeLabel; }, get fmtClock() { return fmtClock; }, get onDutyJudges() { return onDutyJudges; }, get seatsNow() { return seatsNow; }, get freeRunIds() { return freeRunIds; }, get checkStatus() { return checkStatus; }, get PLAN() { return PLAN; }, get schedRows() { return schedRows; }, get dutyMap() { return dutyMap; }, get seatCourse() { return seatCourse; }, get dutyCourse() { return dutyCourse; }, get courseName() { return courseName; }, get courseBusy() { return courseBusy; }, get now() { return now; }, get TWO() { return TWO; }, get seatDoc() { return seatDoc; }, get toast() { return toast; }});
initQrCheckin({get $() { return $; }, get esc() { return esc; }, get user() { return user; }, get ST() { return ST; }, get CAN() { return CAN; }, get slotsFor() { return slotsFor; }, get entryById() { return entryById; }, get setPresent() { return setPresent; }, get noShowTimer() { return noShowTimer; }, get myRuns() { return myRuns; }, get toast() { return toast; }});
initScoreEdit({get $() { return $; }, get esc() { return esc; }, get ST() { return ST; }, get queueNow() { return queueNow; }, get toLabel() { return toLabel; }, get canFinal() { return tabOk('prizes') && CAN('prizes'); }});
initScoreHist({get $() { return $; }, get esc() { return esc; }, get db() { return db; }, get user() { return user; }, get ST() { return ST; }, get queueNow() { return queueNow; }, get pauseTxt() { return pauseTxt; }, get toast() { return toast; }, get rulesOf() { return rulesOf; }, get scoresTab() { return scoresTab; }});
initDevCheck({get $() { return $; }, get esc() { return esc; }, get db() { return db; }, get user() { return user; }, get ST() { return ST; }, get DEVICE() { return DEVICE; }, get OFFSET() { return OFFSET; }, get now() { return now; }, get CLOCK_RTT() { return CLOCK_RTT; }, get syncClock() { return syncClock; }, get jName() { return jName; }, get sigPad() { return sigPad; }, get wl() { return wl; }, get wake() { return wake; }, get rulesOf() { return rulesOf; }});
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid8 = () => Math.random().toString(36).slice(2, 8);
const slug = n => n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'x';
let db, user = null, unsubs = [], ST = {}, tmr = null, wt = null, tvt = null, tvi = 0, J = {}; // ST = live data for the current contest

// Leaving a contest also hides its judge banners: a left-over "Take the lead seat" button would write to no contest.
function clearSubs() { stopPack(); unsubs.forEach(u => u()); unsubs = []; ST = {}; for (const id of ['#brk', '#swp']) { const el = $(id); if (el) { el.hidden = true; el.innerHTML = ''; } } clearInterval(tmr); clearTimeout(wt); clearInterval(tvt); tvt = null; }

async function main() {
  try { db = await init(); } catch (e) { return window.sbStuck?.(e); }   // index.html: says so and tries again
  initAudio({db: () => db, ST: () => ST, now: () => now(), counting: () => !!CD?.t});
  initPush({db: () => db, ST: () => ST, user: () => user, toast: (...x) => toast(...x)});
  initContacts({name: () => (n => n === 'Judge' ? '' : n)(jName()), db: () => db, toast: (...x) => toast(...x)});
  initResultsMail({get ST() { return ST; }, get db() { return db; }, STAFF: () => STAFF(), esc, toast: (...x) => toast(...x), now: () => now(), demo: DEMO});
  initBoard({ST: () => ST, user: () => user, toast: (...x) => toast(...x), CAN: p => CAN(p), STAFF: () => STAFF(), dateStr: c => dateStr(c), dn: x => dn(x), isMe: u => isMe(u)});
  // Every live feed notes when it last delivered data, so a bug report can show a stalled feed.
  watchWrites(db);
  { const w = db.watch.bind(db); db.watch = (p, cb) => w(p, v => { feedSeen(p); cb(v); }); }
  initBugs({db: () => db, user: () => user, esc, toast, state: diagState});
  initDriverCard({db: () => db, user: () => user, esc, toast, ask, sk: skLines, seasons: () => allSeasons().filter(s => s.published), contestsReady: () => !!CONTESTS, onContests});
  initTruckCard({db: () => db, user: () => user, esc, toast, sk: skLines, contestsReady: () => !!CONTESTS, onContests});
  initRivals({db: () => db, user: () => user, esc, toast, contestsReady: () => !!CONTESTS, onContests});
  initMyStats({db: () => db, user: () => user, esc, toast, seasons: () => allSeasons().filter(s => s.published), seasonsNow: () => allSeasons().filter(s => s.published && !s.final && seasonStatus(s, todayDate()) !== 'past').sort((a, b) => String(a.start).localeCompare(String(b.start))), contests: () => CONTESTS || [], contestsReady: () => !!CONTESTS, onContests, onComps, seasonKey: c => contestSeasonId(c), seasonName: id => seasonById(id)?.name || '', titles: titlesOf, onTeam: onTeamOf, today: todayDate, seasonOver: id => { const s = seasonById(id); return !!s && (!!s.final || seasonStatus(s, todayDate()) === 'past'); }});
  initProfile({db: () => db, user: () => user, hello: (f, l) => setHelloName(f, l), esc, toast, contests: () => CONTESTS || [], contestsReady: () => !!CONTESTS, onContests, onComps, rankClass, fmtTime, state: ST, isOrg: () => !!user?.admin || myComps().length > 0});
  document.addEventListener('click', e => { const t = e.target.closest?.('[data-a],[data-bug],button,a.tab'); if (t) blog('tap ' + (t.dataset.a || t.dataset.bug || '') + ' "' + (t.textContent || '').trim().slice(0, 30) + '"'); }, true);
  initOrgs({db: () => db, user: () => user, esc, toast, idToken: () => db.idToken(), sk: n => skLines(n), setApps: n => setTopCount('appn', n),
    addUnsub: f => unsubs.push(f), theme: t => applyTheme(t), titleHtml: c => titleHtml(c), themes: () => THEMES, dateStr: c => dateStr(c).replace(/&amp;/g, '&'), contests: () => CONTESTS, onContests,
    newContest: (...x) => newContest(...x)});
  document.addEventListener('click', orgClick);
  initSounds({db: () => db, user: () => user, esc, toast, sk: n => skLines(n), theme: t => applyTheme(t), preview: previewSlot, stop: stopPreview, unlock: unlockAudio,
    isMod: id => isOrgOf(id), isStaffOf: c => isStaffOf(c), compName: id => compById(id)?.name || '', contests: () => CONTESTS || []});
  initPrizes({db: () => db, name: () => jName(), full: () => STAFF(), can: p => CAN(p), esc, toast, ST: () => ST, dn, user: () => user, $tb: () => $('#tabbody'), audit: (...x) => audit(...x), redraw: () => draw(ST.tab), addUnsub: f => unsubs.push(f), demo: () => DEMO, idToken: () => db.idToken(), comp: id => compById(id), contests: () => CONTESTS || []});
  initSS({db: () => db, esc, toast, ST: () => ST, $tb: () => $('#tabbody'), user: () => user, full: () => STAFF(), contests: () => CONTESTS || [], refresh: () => ssRefresh(), qrSVG, shrink: f => shrinkPhoto(f), setBisWinners,
    seasonKey: x => contestSeasonId(x), seasonName: x => seasonById(contestSeasonId(x))?.name || '',
    onVoteOpen: () => sendPush([...new Set((ST.entries || []).filter(e => !e.withdrawn).map(e => e.id))].map(uid => ({uid, title: 'Best in Show voting is open', body: `Vote for your favorite truck in each scale at ${ST.c?.name || 'the event'}.`, tag: 'vote-' + ST.cid, tab: 'vote'})))});
  initPay({db: () => db, log: (a, w) => logAct(a, w), esc, toast, ST: () => ST, user: () => user, slotsFor: e => slotsFor(e), patchRun: (e, s, p) => patchRun(e, s, p), shrink: (f, m, t) => shrinkPhoto(f, m, t),
    setPayTo: () => { if (!D) return; D.payTo = {uid: user.uid, name: user.name || jName()}; ST.drawn = null; setup(); }});
  initFit({db: () => db, user: () => user, esc, toast, state: () => ST, compClass: k => ST.c && ccFor(k), redrawReg: () => regRedraw('cls'), garage: buildSaved});
  initMove({db: () => db, esc, toast, ST: () => ST, can: p => CAN(p), isOrg: () => STAFF(), log: (a, w) => logAct(a, w), slotsFor: e => slotsFor(e), baseRun: (e, s) => baseRun(e, s), compClass: k => ccFor(k)});
  initWalkins({db: () => db, esc, toast, ST: () => ST, slotsFor: e => slotsFor(e), baseRun: (e, s) => baseRun(e, s), entry: id => entryById(id), added: name => { ST.q = name; ST.ckf = 'all'; const qi = $('#q'); if (qi) qi.value = name; checkin(); }});
  initWalkLinks({db: () => db, user: () => user, esc, toast, contests: () => CONTESTS || [], compName: id => compById(id)?.name || ''});
  initRaffle({db: () => db, esc, toast, ST: () => ST, redraw: () => draw(ST.tab), addUnsub: f => unsubs.push(f), addPrize});
  initSponsors({db: () => db, demo: () => DEMO, idToken: () => db.idToken(), esc, toast, dn, user: () => user, sk: n => skLines(n), comp: id => compById(id), isStaffComp: id => !!user?.admin || isOrgOf(id), onComps, contests: () => CONTESTS || [], onContests});
  onMine(() => who());
  onSets(() => { const el = $('#ssel'); if (el && D) el.innerHTML = soundSetOptions(); });
  watchComps(); watchContests(); onContests(() => { if (ST.c && ['shine', 'vote'].includes(ST.tab)) ssRefresh(); }); onComps(() => { if (ST.c) { staffSubs(); draw(ST.tab); } else nameTab(); who(); });
  initSetupBar({open: () => ST.tab === 'setup' && ST.drawn === 'setup' && !!D && D._cid === ST.cid, dirty: setupDirty, home: () => `#/c/${ST.cid}/setup`});
  if (DEMO) { $('#demo').hidden = false; seedDemo(); }
  let bugSub = null;
  netBanner(); if (db.stuck) stuckNote(db.stuck);
  db.onAuth(u => { window.sbUp?.(); user = u; watchTeam(); watchMine(u); ST.profile = undefined; ST.cars = undefined; watchJoined(); resumeJoin(); if (u) syncClock(); bugSub?.(); bugSub = null; clearSubs(); who(); if (u?.admin) bugSub = watchBugCount(n => setTopCount('bugn', n)); route(); });
  addEventListener('hashchange', () => { if (mayLeaveSetup()) route(); });
}
// "Hi, Alton" in the top bar, so it's plain you're signed in. First name from My garage, else the Google name, else the email.
// HELLO also keeps the last name: judges show under the name they chose here, not their Google account's name.
let HELLO = {uid: '', first: '', last: ''};
// A class moved to another course in Setup takes its waiting runs along. Runs already called, running or done stay where they are.
async function moveClassRuns(before, c) {
  const to = Object.fromEntries((c.classes || []).filter(k => k.courseId && (before?.classes || []).some(o => o.id === k.id && o.courseId && o.courseId !== k.courseId)).map(k => [k.id, k.courseId]));
  if (!Object.keys(to).length) return; const l = (await db.list(`contests/${ST.cid}/runs`)).filter(r => r.state === 'waiting' && r.courseId && to[r.classId] && r.courseId !== to[r.classId]);
  if (!l.length) return; await db.batch(l.map(r => ({path: `contests/${ST.cid}/runs/${r.id}`, update: {courseId: to[r.classId]}})));
  toast(`${l.length} waiting run${l.length > 1 ? 's' : ''} moved to the new course.`);
}
function setHelloName(first, last) { if (user) { HELLO = {uid: user.uid, first: String(first || '').trim(), last: String(last ?? HELLO.last ?? '').trim()}; who(); } }
function helloName() {
  if (!user) return '';
  if (HELLO.uid !== user.uid) { HELLO = {uid: user.uid, first: '', last: ''}; loadProfile(user.uid).then(p => { if (HELLO.uid === user?.uid && (p?.first || p?.last)) { HELLO.first = p.first || ''; HELLO.last = p.last || ''; who(); } }); }
  return HELLO.first || String(user.name || '').split(' ')[0] || String(user.email || '').split('@')[0];
}
function who() {
  // "Hi, Alton" and the email sit beside the logo, apart from the buttons.
  { const h = $('#hello'); if (h) { h.hidden = !user; h.innerHTML = user ? `<b>Hi, ${esc(helloName())}</b><span>${esc(user.email)}${user.admin ? ' \u00b7 admin' : myComps().length ? ' \u00b7 organizer' : myModComps().length ? ' \u00b7 moderator' : ''}</span>` : ''; if (user) h.title = 'Signed in as ' + user.email + ': My garage'; } }
  $('#who').innerHTML = topButtonsHTML(user, !!user && mySponsorLinks().length > 0);
}
let lastHash = '';
const THEMES = {'': 'Switchback (default)', rumble: 'Mini Rock Rumble'};
function applyTheme(t, cid) {
  t = THEMES[t] && t ? t : '';
  if (cid) try { localStorage.setItem('sb_theme_' + cid, t); } catch (e) {}   // remembered so the next visit paints in the right theme at once
  if ((document.documentElement.dataset.theme || '') === t) return;
  if (t) document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme;
  const ic = document.querySelector('link[rel="icon"]'), ap = document.querySelector('link[rel="apple-touch-icon"]');
  if (ic) { ic.href = t === 'rumble' ? 'mrr/favicon.png' : 'favicon.svg'; ic.type = t === 'rumble' ? 'image/png' : 'image/svg+xml'; }
  if (ap) ap.href = t === 'rumble' ? 'mrr/icon-192.png' : 'icon-192.png';
}
const cachedTheme = cid => { try { return localStorage.getItem('sb_theme_' + cid) || ''; } catch (e) { return ''; } };
// In the Mini Rock Rumble theme, the words "Mini Rock Rumble" are shown as the lettering from the logo.
const WM = '<img class="wm" src="mrr/wordmark.png" alt="Mini Rock Rumble">';
const titleHtml = (c) => c.theme === 'rumble' ? esc(c.name).replace(/mini\s+rock\s+rumble/i, WM) : esc(c.name);
let ST_last = null;
function nameTab(tab = '') {
  const p = location.hash.split('/'), t = pageTitle(location.hash, {tab, event: p[1] === 'c' && ST.cid === p[2] ? ST.c?.name : '', comp: p[1] === 'k' ? compById(p[2])?.name : ''});
  if (document.title !== t) document.title = t;
}
function route() {
  nameTab();
  if (!location.hash.startsWith('#/signin')) lastHash = location.hash;
  const p = location.hash.replace(/^#\/?/, '').split('/');
  // Switching tabs inside the same contest keeps the live data connections open and redraws at once from what
  // is already loaded. Tearing them down and waiting for fresh data on every tab tap is what left the page
  // stuck on the old tab now and then (most often in Safari).
  if (p[0] === 'c' && p[1] && ST.cid === p[1] && ST.c) {
    clearInterval(tmr); clearTimeout(wt); clearInterval(tvt); tvt = null;
    document.body.classList.remove('tv'); ST.editing = false; ST.drawn = null; ST.tab = p[2] || 'info'; ST.station = p[3] === 'station';
    return draw(ST.tab);
  }
  clearSubs(); document.body.classList.remove('tv'); practiceBar(null);
  if (p[0] === 'c' && p[1]) { if (ST_last !== p[1]) { applyTheme(cachedTheme(p[1])); document.documentElement.style.removeProperty('--acc'); } ST_last = p[1]; { const r = contestPage(p[1], p[2] || 'info'); ST.station = p[3] === 'station'; return r; } }
  ST_last = null; applyTheme(''); { const bk = $('#brk'); if (bk) bk.hidden = true; } document.documentElement.style.removeProperty('--acc');
  if (p[0] === 'signin') return signInPage();
  if (p[0] === 'join') return joinPage(app, p[1], p[2]);
  if (p[0] === 'bugs') return bugsPage(app, unsubs);
  if (p[0] === 'me' && ['stats', 'badges', 'goals', 'trucks', 'truck', 'run', 'card', 'rivals'].includes(p[1])) return statsPage(app, p, unsubs);
  if (p[0] === 'me' && p[1] === 'share' && user) return truckCardPage(app, p[2], unsubs);
  if (p[0] === 'me') return profilePage(app);
  if (p[0] === 'd') return publicCard(app, p[1], unsubs);
  if (p[0] === 't') return publicTruck(app, p[1], unsubs);
  if (p[0] === 'apply') return applyPage(app, unsubs);
  if (p[0] === 'admin') return adminPage(app, unsubs);
  if (p[0] === 'k' && p[1] && p[2] === 'sponsors') return sponsorsPage(app, unsubs, p[1]);
  if (p[0] === 'sponsor') return sponsorWork(app, unsubs);
  if (p[0] === 'k' && p[1] && p[2] === 'sounds') return soundsPage(app, unsubs, p[1]);
  if (p[0] === 'k' && p[1]) return compPage(app, unsubs, p[1]);
  listPage();
}

// ---------- sign in ----------
function signInPage(msg = '', o = {}) {
  const from = o.how === 'ours' ? 'our minirockrumble.com address' : 'noreply@\u2026firebaseapp.com';
  app.innerHTML = `<h1>Sign in</h1><div class="card"><p>Sign in so we can verify your email and keep one registration per person.</p>
  <button class="btn pri big" data-a="google">Continue with Google</button>
  <h2>Or get an email link</h2><div class="row"><input type="email" id="em" class="grow" placeholder="you@example.com" value="${esc(o.sent || '')}"><button class="btn" data-a="elink" ${o.sent ? 'disabled' : ''}>${o.sent ? 'Sent' : 'Send link'}</button></div>
  ${o.sent ? `<div class="note good"><b>Link sent to ${esc(o.sent)}.</b> It usually arrives within a minute, but can take up to five.
    <ul style="margin:6px 0 0 18px;padding:0"><li>Not there? Check <b>Spam</b> or <b>Junk</b> (and Promotions in Gmail). It comes from <b>${esc(from)}</b>.</li>
    <li>Open the link in this same browser. If it asks, type your email again.</li><li>In a hurry? <b>Continue with Google</b> signs you in right away.</li></ul>
    <p class="sub" id="resend" style="margin-bottom:0">You can send another link in <span id="rsn">60</span> s.</p></div>` : ''}
  ${o.sent && o.how === 'ours' ? `<div class="card codebox"><b>Using the app from your home screen?</b><p class="sub">Tapping the link opens Safari, not the app. Type the 6-digit code from the email here instead.</p>
    <div class="row"><input id="scode" class="grow" inputmode="numeric" autocomplete="one-time-code" maxlength="7" placeholder="123 456" aria-label="6-digit code"><button class="btn pri" data-a="scode">Sign in</button></div><div id="scerr" class="sub bad"></div></div>` : ''}
  <div id="sm" class="note" ${msg ? '' : 'hidden'}>${esc(msg)}</div></div>`;
  if (o.sent) { let n = 60; const tick = setInterval(() => { n--; const el = $('#rsn'), b = document.querySelector('[data-a=elink]');
    if (!el || !b) return clearInterval(tick);
    if (n > 0) { el.textContent = n; return; }
    clearInterval(tick); b.disabled = false; b.textContent = 'Send again'; $('#resend').textContent = 'Still nothing? Send another link, or check the address is right.'; }, 1000); }
}

// ---------- contest page ----------
// STAFF = admin or organizer of this event's competition (everything, including setup).
// TEAM = anyone on its team, moderators included; CAN(job) = a moderator job (always true for STAFF). See lib/roles.js.
const STAFF = () => isStaffOf(ST.c);
const TEAM = () => onTeamOf(ST.c);
const CAN = p => canDo(ST.c, p);
// Which Manage tabs each person sees: organizers all of them, moderators only those their jobs use.
const CHECKIN_JOBS = ['present', 'tech', 'pay', 'undopay', 'free', 'walkin'];
const TAB_JOBS = {dash: null, setup: ['setup'], checkin: CHECKIN_JOBS, run: ['judges', 'order', 'calls'], scores: ['editscore', 'disputes'], prizes: ['prizes', 'vote', 'prizephotos'], shine: ['vote']};
const tabOk = t => !(t in TAB_JOBS) || STAFF() || (!!TAB_JOBS[t] && CAN(TAB_JOBS[t]));
// Organizer-only data starts once we know this person runs the event (admin or organizer); moderators get what their jobs need.
// Driver stats read one saved results document per class (lib/driverstats.js). An organizer's open screen keeps them right:
// written when a class is marked final, rewritten when a score, name or truck changes later, removed when it's reopened.
let settleT = null;
function settleSoon() {
  if (!ST.results || settleT) return;   // only screens that may write them watch them
  settleT = setTimeout(async () => { settleT = null; const cid = ST.cid;
    if (!ST.c || !ST.results || !ST.loaded.runs || !ST.loaded.scores || navigator.onLine === false) return;
    for (const x of resultChanges({contest: ST.c, runs: ST.runs, scores: ST.scores, saved: ST.results})) {
      const k = x.classId, was = (ST.settled = ST.settled || {})[k], v = x.doc ? stable(x.doc) : '', n = was?.v === v ? was.n + 1 : 1; if (n > 3) continue;   // refused by the server: don't try forever
      ST.settled[k] = {v, n}; await (x.doc ? db.setQuiet(`contests/${cid}/results/${x.classId}`, x.doc, false) : db.del(`contests/${cid}/results/${x.classId}`)).catch(() => {});
    }
    await settleRecap(cid);
  }, 2000);
}
// The winners card on Home reads contest.recap (lib/recap.js), kept right by the same screens.
async function settleRecap(cid) {
  if (cid !== ST.cid || !ST.c || !ST.loaded.classUse || !ST.loaded.entries || !(STAFF() || CAN('prizes'))) return;
  const args = () => ({contest: ST.c, runs: ST.runs, scores: ST.scores, use: ST.classUse}); let now = recapOf(args());
  if (now && asksFirst(ST.c)) { const earlier = await earlierDrivers({...ST.c, id: cid}).catch(() => null); if (cid !== ST.cid || !ST.c) return; now = recapOf({...args(), entries: earlier && ST.entries, earlier}); }
  const v = stable(now); if (v === stable(ST.c.recap)) return;
  const was = (ST.settled = ST.settled || {})['~recap'], n = was?.v === v ? was.n + 1 : 1; if (n > 3) return;
  ST.settled['~recap'] = {v, n}; await db.setQuiet('contests/' + cid, {recap: now}).catch(() => {});
}
function staffSubs() {
  const cid = ST.cid; if (!cid || ST.staffOn || !TEAM()) return; ST.staffOn = true;
  const full = STAFF();
  if (full || CAN(['calls', 'order'])) watchAllReplies(cid);
  if (full || CAN(['judges', 'editscore'])) judgeWatch(cid);
  if (full) {
    const fresh = () => { const sel = $('#rssel'); if (sel) { const v = sel.value; sel.innerHTML = rulesetOptions(ST.c?.compId || ''); sel.value = v; } const n = $('#rsnew'); if (n && D) n.innerHTML = newerRulesetHTML(D, rulesLocked()); };
    unsubs.push(watchStandards(fresh), watchOwn(ST.c?.compId || '', fresh));
    unsubs.push(db.watch(linksPath(cid), x => { ST.courseLinks = x?.links || {}; if (ST.tab === 'info') { ST.drawn = null; draw('info'); }
      if (D && D._cid === cid) D.courses.forEach((co, i) => { const el = $('#cg_' + i); if (el && !el.value && el !== document.activeElement) el.value = courseLink(co); }); }));
  }
  unsubs.push(db.watch(`contests/${cid}/judges`, j => { ST.unlocked = j; if (ST.tab === 'run') draw(ST.tab); }));
  unsubs.push(db.watch(`contests/${cid}/judgeBars/all`, b => { ST.judgeBars = b; swapBanner(); draw(ST.tab); }));
  // Emails only for those allowed to see them; the others get which accounts are the same person.
  if (full || CAN('contacts')) unsubs.push(db.watch(`contests/${cid}/contacts`, l => { ST.contacts = l; draw(ST.tab); }));
  else unsubs.push(db.watch(`contests/${cid}/links/same`, d => { ST.links = d?.same || {}; draw(ST.tab); }));
  unsubs.push(db.watch(`contests/${cid}/judgeRivals`, l => { ST.judgeRivals = l; if (ST.tab === 'run') draw(ST.tab); }));
  unsubs.push(db.watch(`contests/${cid}/checks`, x => { ST.checks = x; if (['run', 'dash'].includes(ST.tab) && !ST.dragging) draw(ST.tab); }));
  if (full || CAN('prizes') || CAN('editscore')) unsubs.push(() => { clearTimeout(settleT); settleT = null; }, db.watch(`contests/${cid}/results`, x => { ST.results = x; settleSoon(); }));
  if (full || CAN('editscore')) unsubs.push(db.watch(`contests/${cid}/audit`, x => { ST.audit = x.sort((p, q) => q.at - p.at); if (ST.tab === 'scores' && !ST.editingLock) draw(ST.tab); }));
  if (full && ST.c?.compId) { unsubs.push(watchAsks(ST.c.compId, () => { if (ST.tab === 'dash') draw('dash'); })); unsubs.push(db.watch('plans/' + ST.c.compId, p => { ST.plan = p; })); unsubs.push(db.watch('config/tiers', d => { ST.tiers = d?.list || null; })); }
  if (full) unsubs.push(db.watch(`contests/${cid}/activity`, x => { ST.activity = x.sort((p, q) => q.at - p.at).slice(0, 200); if (ST.tab === 'dash') draw(ST.tab); }));
  unsubs.push(() => { ST.spUn?.(); ST.spUn = null; ST.spComp = undefined; }, onSponsors(() => { if (['info', 'results', 'prizes'].includes(ST.tab)) { ST.drawn = null; draw(ST.tab); } }));
  unsubs.push(db.watch(`contests/${cid}/prizes`, x => { ST.prizes = x; if (['prizes', 'info', 'results'].includes(ST.tab) || ST.pics?.length) { if (ST.tab === 'prizes') ST.drawn = null; draw(ST.tab); } }));
  if (full || CAN('prizephotos')) unsubs.push(() => { ST.pics = null; }, db.watch(`contests/${cid}/prizePhotos`, x => { const had = ST.pics?.length; ST.pics = x; if (had || x.length) { if (ST.tab === 'prizes') ST.drawn = null; draw(ST.tab); } }));
  if (full || CAN('vote')) unsubs.push(db.watch(`contests/${cid}/ballots`, x => { ST.ballots = x; ssRefresh(); }));
  if (full || CAN('disputes')) unsubs.push(db.watch(`contests/${cid}/disputes`, x => { ST.disputes = x.sort((p, q) => q.at - p.at); if (ST.tab === 'scores') draw(ST.tab); }));
  if (full) unsubs.push(db.watch('forms', f => { ST.forms = f.sort((a, b) => a.name.localeCompare(b.name)); }));
  unsubs.push(db.watch(`contests/${cid}/entries`, e => { if (ST.prevEntryN !== undefined && e.length > ST.prevEntryN) popNew(); ST.prevEntryN = e.length; if (ST.loaded.entries) regChangeAlert(ST.entries || [], e); ST.entries = e; ST.loaded.entries = true; shownRuns(); publishClassUse(); settleSoon(); draw(ST.tab); }));
}
// Two-judge data (seats and each judge's scorecard) is only readable by judges and admins, so it is watched once the person is one.
const judgeFeed = (p, cb) => db.watchRetry(p, v => { feedSeen(p); cb(v); });
// Starts as soon as this phone has the judge record, which can be before the server does (slow signal): hence watchRetry.
function judgeWatch(cid) {
  if (ST.jw) return; ST.jw = true; watchAllReplies(cid);
  watchJudgeRivals(cid, unsubs);
  if (!TEAM()) unsubs.push(judgeFeed(`contests/${cid}/judgeBars/all`, b => { ST.judgeBars = b; swapBanner(); draw(ST.tab); }));
  unsubs.push(judgeFeed(`contests/${cid}/seats`, s => { ST.seats = s; syncJudgeRivals(); breakBanner(); swapBanner(); draw(ST.tab); }));
  unsubs.push(judgeFeed(`contests/${cid}/breaks`, b => { ST.breaks = b; breakAlerts(b); breakBanner(); applyCovers(); draw(ST.tab); }));
  unsubs.push(judgeFeed(`contests/${cid}/cards`, c => { const old = new Map((ST.cards || []).map(k => [k.id, k])); ST.cards = c.map(k => { const o = old.get(k.id); return o && (o.ts || 0) > (k.ts || 0) && o.uid !== user?.uid ? o : k; });   // never step back to an older copy than a server fetch gave us
 if (ST.c && J.runId) { if (ST.tab === 'judge' && !J.finishing) paintPartner(); } draw(ST.tab); }));
}
function contestPage(cid, tab) {
  clearSubs(); ST = {cid, tab, runs: [], allRuns: [], entries: [], scores: [], live: null, c: null, loaded: {}};
  unsubs.push(db.watch('contests/' + cid, c => { ST.c = c = plainNumbers(withSkipButton(c)); if (!c) { app.innerHTML = '<p class="muted">Event not found.</p>'; return; } settleSoon(); liveSync(cid, c); followPack(c.compId || '', c.soundSet || ''); if ((c.compId || '') !== ST.spComp) { ST.spUn?.(); ST.spComp = c.compId || ''; ST.spUn = watchSponsors(ST.spComp); } staffSubs(); if (ST.staffOn && ST.mineSub) { ST.mineSub(); ST.mineSub = null; } draw(ST.tab); }));
  unsubs.push(db.watch(`contests/${cid}/ssEntries`, x => { ST.ssEntries = x; ssRegSync(); ssRefresh(); }));
  unsubs.push(db.watch(`contests/${cid}/runs`, r => { r = r.filter(x => x.classId); /* not what a late tap leaves behind after the run is deleted */ if (ST.prevRuns) runSounds(ST.prevRuns, r, ST.tab); ST.prevRuns = Object.fromEntries(r.map(x => [x.id, x])); ST.allRuns = r; shownRuns(); ST.loaded.runs = true; settleSoon(); syncJudgeRivals(); resultSounds(ST.tab); myAlerts(); flowChanged(); if (ST.breaks) applyCovers(); swapBanner(); draw(ST.tab); }));
  unsubs.push(db.watch(`contests/${cid}/live/start`, s => { ST.start = s; flowChanged(); draw(ST.tab); }));
  unsubs.push(db.watch(`contests/${cid}/live/state`, l => { ST.live = l; draw(ST.tab); }));
  unsubs.push(db.watch(`contests/${cid}/live/classes`, u => { ST.classUse = u?.use || null; ST.loaded.classUse = true; settleSoon(); if (ST.tab === 'register') document.querySelectorAll('.spots[data-k]').forEach(el => { const k = (ST.c.classes || []).find(x => x.id === el.dataset.k); if (k) el.innerHTML = spotsPill(k); }); }));
  unsubs.push(db.watch(`contests/${cid}/live/schedule`, s => { const prev = ST.sched; ST.sched = s; schedArrived(prev, s); }));
  unsubs.push(db.watch(`contests/${cid}/scores`, r => { ST.scores = r.map(plainScore); ST.loaded.scores = true; settleSoon(); resultSounds(ST.tab); draw(ST.tab); }));
  if (user) unsubs.push(db.watch(`contests/${cid}/judges/${user.uid}`, j => { if (ST.judgeDoc && !j && !STAFF()) { J = {}; toast('An organizer removed you from judging. Enter the judge PIN to judge again.', null, 12000); } ST.judgeDoc = j; if (j) { judgeWatch(cid); syncJudgeRivals(); } swapBanner(); draw(ST.tab); }));
  if (user) unsubs.push(watchMyEntry(db, cid, user.uid, e => { ST.mine = e; draw(ST.tab); }));
}
// ST.runs = the runs every screen works with. A driver can drop a class or a youth driver after check-in: on the team's
// screens (which know the registrations) that waiting run goes at once, and the Worker then deletes it (regsync.js).
function shownRuns() { const gone = TEAM() && ST.loaded.entries ? leftoverIds(ST.entries, ST.c?.classes, ST.allRuns) : new Set(); ST.runs = gone.size ? ST.allRuns.filter(r => !gone.has(r.id)) : ST.allRuns; }
let drawLock = false;
function draw(tab) {
  const c = ST.c; if (!c) { if (!app.querySelector('.sk-hero')) app.innerHTML = skPage(); return; }
  practiceBar(c);
  if (['dash', 'checkin', 'run', 'scores', 'setup', 'prizes'].includes(tab) && !tabOk(tab)) tab = TEAM() ? (Object.keys(TAB_JOBS).find(tabOk) || 'info') : 'info';
  if (tab === 'judge' && !user) tab = 'info';
  if (tab === 'scores' && ST.editing && ST.drawn === 'scores') return;
  if (tab === 'judge' && J.counting) return;
  if (ST.c && TEAM()) publishSoon();
  setTimeout(installNudge, 1500);
  if ((tab === 'run' || tab === 'schedule') && ST.dragging) return;   // a judge chip being dragged (a focused judge picker is left alone by paint)
  if (tab === 'judge' && J.signing && ST.drawn === 'judge') return;   // never wipe a signature in progress
  if (tab === 'judge' && ST.drawn === 'judge' && J.runId && !J.finishing) { const r = curRun(); if (r && r.state === 'running' && r.startedAt === J.runAt) return; }
  // Do not redraw a form the person is typing in.
  if (tab === 'register' && ST.mine && !ST.mineApplied) { ST.mineApplied = true; reg.init = false; ST.drawn = null; }
  if (['setup', 'register'].includes(tab) && ST.drawn === tab) { if (tab === 'setup') updateSetupBar(); else regCheck(); return; }
  $('#tabbody')?.classList.remove('judgev'); wake(tab === 'judge' || tab === 'tv'); document.body.dataset.tab = tab; nameTab(tab);
  const tabs = [['info', 'Info'], ['register', 'Register'], ['live', 'Live'], ['schedule', 'Schedule'], ['results', 'Results'], ['media', 'Videos'], ['tv', 'TV']];
  if (user) tabs.push(['judge', 'Judge']);
  const ADM = [['dash', 'Dashboard'], ['checkin', 'Check-in'], ['run', 'Run control'], ['scores', 'Scores'], ['prizes', `Prizes${photosWaiting() ? ` (${photosWaiting()})` : ''}`], ['shine', 'Show & Shine'], ['setup', 'Setup']].filter(x => tabOk(x[0])), inAdm = ADM.some(x => x[0] === tab);
  if (inAdm) ST.lastAdm = tab;
  if (TEAM() && ADM.length) tabs.push([ST.lastAdm || ADM[0][0], 'Manage \u25be', 'manage']);
  const acc = /^#[0-9a-f]{6}$/i.test(c.accent || '') ? c.accent : '';
  applyTheme(ST.themePreview ?? c.theme, ST.cid);
  if (acc) document.documentElement.style.setProperty('--acc', acc); else document.documentElement.style.removeProperty('--acc');
  document.body.classList.toggle('tv', tab === 'tv');
  const bg = /^https:\/\//.test(c.bannerUrl || '') ? `background-image:linear-gradient(rgba(35,37,31,.6),rgba(35,37,31,.88)),url('${encodeURI(c.bannerUrl).replace(/'/g, '%27')}')` : '';
  if (tab === 'tv') { if (!(ST.drawn === 'tv' && $('#tabbody .tvroot'))) app.innerHTML = '<div id="tabbody"></div>'; ST.shell = null; ST.drawn = tab; return tv(); }
  // Only rebuild the banner and tab bar when they actually change. Rebuilding them on every live update
  // replaced the tab links mid-click, so a tap was sometimes lost.
  const shell = TEAM() && inAdm ? manageHeadHTML({cid: ST.cid, name: c.name, tabs: ADM, tab, waiting: photosWaiting(), esc}) : `<div class="hero" style="${bg}"><button class="btn sm sharebtn" data-a="share" data-k="c" data-id="${esc(ST.cid)}"><i aria-hidden="true">\u21AA</i> Share</button><div class="kicker">${dateStr(c) || 'Dates coming soon'}</div><h1>${titleHtml(c)}</h1><div class="where">${esc(c.location)}</div></div><div class="tabs">${tabs.map(t => `<a class="tab ${t[2] ? 'mg' : ''} ${t[0] === tab ? 'on' : ''}" href="#/c/${ST.cid}/${t[0]}">${t[1]}</a>`).join('')}</div>`;
  if (ST.shell !== shell || !$('#tabbody')) { app.innerHTML = shell + '<div id="tabbody"></div>'; ST.shell = shell; }
  ST.drawn = tab;
  if ((NEEDS[tab] || []).some(k => k === 'entries' ? TEAM() && !ST.loaded.entries : !ST.loaded[k])) { $('#tabbody').innerHTML = skLines(4); ST.drawn = null; return; }
  { const shut = practiceGate({...c, id: ST.cid}, tab, {staff: STAFF(), team: TEAM(), mine: ST.mine}); if (shut) { $('#tabbody').innerHTML = shut; ST.drawn = null; return; } }
  ({ck: ckTab, check: checkTab, practice: practiceTab, info, register, live, schedule: scheduleTab, results, media, tv, judge, dash, checkin, run: runControl, scores: scoresTab, prizes: prizesTab, shine: shineTab, setup, vote: () => votePage(/\/vote\/station$/.test(location.hash))}[tab] || info)();
  gateControls();
}
// Moderators only see the buttons for the jobs they have. Each control names its action in data-a; this maps
// actions to jobs (the database rules refuse the rest anyway). Organizers and admins see everything.
const ACT_JOBS = {here: 'present', fp: 'free', fm: 'free', walkin: 'walkin', dp: 'walkin', dm: 'walkin', truck: 'walkin', kidname: 'walkin', wlin: 'walkin', rate: 'pay',
  delentry: '', delcontest: '', genpin: '',
  sjudge: 'judges', addj: 'judges', clearseat: 'judges', relieve: 'judges', swap: 'judges', joff: 'judges', jon: 'judges', jrm: '',
  up: 'order', down: 'order', smove: 'order', st: ['calls', 'order'], rcstart: 'calls',
  editscore: 'editscore', savescore: 'editscore', cancelscore: 'editscore', delscore: 'editscore', dresolve: 'disputes', dlog: 'disputes'};
function actOk(el) {
  if (STAFF()) return true;
  // Judge screen buttons (Call, No-show): a judge in a seat on this course may use them whatever their moderator jobs.
  if (el.dataset.j && (ST.judgeDoc || mySeat(J.courseId)) && ['called', 'back'].includes(el.dataset.v)) return true;
  const a = el.dataset.a; if (a === 'ck') return el.dataset.f === 'tech' ? CAN('tech') : CAN(el.checked ? 'undopay' : ['pay', 'undopay']);
  if (!(a in ACT_JOBS)) return true;
  const job = ACT_JOBS[a]; return !!job && CAN(job);
}
// Screens often redraw only part of a tab (a check-in card opening, the queue moving), so re-check after any change.
let gateT = 0;
afterPaint(() => gateControls());
new MutationObserver(() => { if (!gateT) gateT = requestAnimationFrame(() => { gateT = 0; gateControls(); }); }).observe(document.getElementById('app') || document.body, {childList: true, subtree: true});
function gateControls() {
  if (STAFF() || !TEAM() || !document.body.dataset.tab || !['checkin', 'run', 'scores', 'prizes'].includes(document.body.dataset.tab)) return;
  document.querySelectorAll('#tabbody [data-a]').forEach(el => { if (!actOk(el)) { if (el.dataset.a === 'ck') el.disabled = true; else el.hidden = true; } });
  document.querySelectorAll('#tabbody [data-job]').forEach(el => { el.hidden = !CAN(el.dataset.job); });
  if (!CAN('walkin')) document.querySelectorAll('#tabbody details.drv').forEach(el => { el.hidden = true; });
  if (!CAN('free')) document.querySelectorAll('#tabbody [data-a=fp]').forEach(b => { const st = b.closest('.step'); if (st) st.hidden = true; });
}
// What each logged action says (t = the button, en = its registration when it has one).
const runName = t => ST.runs.find(r => r.id === (t.dataset.r || t.dataset.id))?.display || 'a run';
const LOG_ACTS = {
  here: (t, en) => en && `${en.name} marked ${en.present ? 'not here' : 'present'}`,
  fp: (t, en) => en && `${en.name}: one more free entry`, fm: (t, en) => en && `${en.name}: one less free entry`,
  walkin: () => 'Added a walk-in', wlin: (t, en) => en && `${en.name} moved in from the waitlist`,
  dp: (t, en) => en && `${en.name}: added a driver in ${(ST.c.classes || []).find(k => k.id === t.dataset.k)?.name || 'a class'}`,
  dm: (t, en) => en && `${en.name}: took a driver out of ${(ST.c.classes || []).find(k => k.id === t.dataset.k)?.name || 'a class'}`,
  delentry: (t, en) => en && `Deleted ${en.name}\u2019s registration`,
  st: t => `${runName(t)}: ${({called: 'called', running: 'started', done: 'finished', back: 'sent back to the line', waiting: 'sent back to the line', noshow: 'marked no-show'})[t.dataset.v] || t.dataset.v}`,
  smove: t => `Moved ${runName(t)} in the line`, clearseat: t => `Cleared the judge seats on ${t.dataset.c}`,
  relieve: () => 'Relieved a judge', swap: () => 'Swapped a judge', joff: () => 'Took a judge off duty', jon: () => 'Put a judge back on duty',
  savescore: () => `Changed the score for ${ST.runs.find(r => r.id === ST.editing?.runId)?.display || 'a run'}`, delscore: () => `Deleted the score for ${ST.runs.find(r => r.id === ST.editing?.runId)?.display || 'a run'}`,
  dlog: () => 'Logged a dispute', dresolve: () => 'Resolved a dispute'
};
// Activity log: one line per staff action, in the person's own name. Organizers read it on the Dashboard.
function logAct(act, what) {
  if (!user || !ST.cid || !TEAM()) return;
  db.add(`contests/${ST.cid}/activity`, {by: user.uid, byName: String(jName()).slice(0, 60), act, what: String(what).slice(0, 300), at: Date.now()}).catch(() => {});
}
// ---------- loading skeletons ----------
const skLines = (n = 3) => Array.from({length: n}, (_, i) => `<div class="sk sk-card"><i class="sk-l w${60 + (i * 13) % 35}"></i><i class="sk-l s w${30 + (i * 17) % 40}"></i></div>`).join('');
const skPage = () => `<div class="sk sk-hero"><i class="sk-l w40 s"></i><i class="sk-l w70 big"></i><i class="sk-l w30 s"></i></div><div class="tabs">${'<span class="sk sk-pill"></span>'.repeat(5)}</div>${skLines(4)}`;
const NEEDS = {ck: ['entries', 'runs'], schedule: ['runs'], checkin: ['entries', 'runs'], dash: ['entries', 'runs', 'scores'], live: ['runs', 'scores'], run: ['runs'], judge: ['runs', 'scores'], results: ['runs', 'scores'], scores: ['runs', 'scores'], prizes: ['runs', 'scores', 'entries']};
// Contest days first, then other dates (setup day...). Older events just list their dates.
const shortDay = d => { try { return new Intl.DateTimeFormat('en-US', {timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric'}).format(new Date(d + 'T12:00:00Z')); } catch (e) { return d; } };
const dateStr = c => c.start
  ? [esc(fmtDays(c)), ...(c.dates || []).filter(d => d.date).map(d => `${esc(d.label || 'Also')}: ${esc(shortDay(d.date))}`)].join(' · ')
  : (c.dates || []).filter(d => d.date).map(d => `${esc(d.label || '')} ${esc(d.date)}`).join(' · ');
const regPill = c => { const r = regState(c, now()); return r.open ? '<span class="pill">registration open</span>' : r.why === 'before' ? `<span class="pill w">registration opens ${esc(new Intl.DateTimeFormat('en-US', {timeZone: r.tz, month: 'short', day: 'numeric'}).format(new Date(r.from)))}</span>` : ''; };
// Redraws the page when registration opens or closes while someone is looking at it.
function regTimer(c) {
  clearTimeout(ST.regT); const r = regFor(c, now()), next = [r.why === 'before' && r.earlyFrom && isReturning(c.compId) ? r.earlyFrom : r.from, r.until].filter(t => t > now()).sort((a, b) => a - b)[0];
  if (next && next - now() < 864e5) ST.regT = setTimeout(() => { if (ST.c) { ST.drawn = null; draw(ST.tab); } }, next - now() + 500);
}

// ---------- schedule ----------
// Organizers' screens work out the schedule (they can see everyone's full names, which the family rule needs)
// and publish it to live/schedule. Everyone else reads that copy. One organizer screen publishes at a time.
const DEVICE = Math.random().toString(36).slice(2, 10);
// Who an account is in this contest. A judge's Google name can differ from their registration, and they may be signed in
// on a different account (Google vs email code), so people are matched by account or email and named by their registration.
let ID_C = null;
function ID() {
  const e = ST.entries || [], j = ST.unlocked || [], s = ST.seats || [], m = ST.contacts || null, l = ST.links || null;
  if (!ID_C || ID_C.m !== m || ID_C.l !== l || ID_C.e !== e || ID_C.j !== j || ID_C.s !== s || ID_C.u !== user) ID_C = {e, j, s, m, l, u: user, id: makeIdentity({entries: e, judges: j, seats: s, me: user, contacts: m || [], same: l || {}})};
  return ID_C.id;
}
const personName = uid => ID().nameOf(uid);
const samePerson = (a, b) => ID().samePerson(a, b);
const isMe = uid => !!user && samePerson(uid, user.uid);
const shortName = n => { const w = String(n || '').trim().split(/\s+/).filter(Boolean); return w.length > 1 ? `${w[0]} ${w[w.length - 1][0]}.` : (w[0] || 'Judge'); };
const judgeLabel = u => ST.sched?.names?.[u] || shortName(personName(u));
const fmtClock = ms => new Date(ms).toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'});
function onDutyJudges() {
  const ids = new Set();
  (ST.unlocked || []).forEach(j => ids.add(j.id));
  (ST.seats || []).forEach(s => ['lead', 'second'].forEach(k => { if (s[k]?.uid) ids.add(s[k].uid); }));
  Object.values(ST.live?.judges || {}).flat().forEach(u => ids.add(u));
  (ST.unlocked || []).filter(j => j.off).forEach(j => ids.delete(j.id));
  (ST.breaks || []).filter(b => b.status === 'open').forEach(b => ids.delete(b.uid));   // asked for a break: not planned for later runs
  return [...ids].sort();
}
function seatsNow() {
  const m = {}, two = TWO(), duty = dutyMap();
  (ST.c.courses || []).forEach(co => { const s = seatDoc(co.id); m[co.id] = two ? [s.lead?.uid || null, s.second?.uid || null] : [s.lead?.uid || (duty[co.id] || [])[0] || null]; });
  return m;
}
function judgeLoads() {
  const l = {}, fin = new Map((ST.scores || []).filter(s => s.status === 'final').map(s => [s.runId || s.id, s]));
  fin.forEach(s => { if (s.judgeUid) l[s.judgeUid] = (l[s.judgeUid] || 0) + 1; });
  if (TWO()) (ST.cards || []).forEach(cd => { const i = cd.id.lastIndexOf('_'), rid = cd.id.slice(0, i), u = cd.id.slice(i + 1), s = fin.get(rid); if (s && u !== s.judgeUid) l[u] = (l[u] || 0) + 1; });
  return l;
}
// Fully checked in: present, through tech, and paid (or the run is one of their free entries).
// Competition hours (judges' and moderators' alerts): an organizer's screen keeps the contest's saved liveWins up to date,
// so events set up before this existed, or edited elsewhere, get them without a re-save.
let liveSynced = '';
function liveSync(cid, c) {
  if (DEMO || !c || !user || !isStaffOf(c)) return;
  const lw = liveWins(c), want = JSON.stringify(lw || null), have = JSON.stringify(c.liveWins || null);
  if (want === have || liveSynced === cid + want) return;
  liveSynced = cid + want;
  db.set('contests/' + cid, {liveWins: lw || null}).catch(() => {});
}
// Only fully checked-in runs go on the schedule and can be called.
function freeRunIds() { const s = new Set(); (ST.entries || []).forEach(e => slotsFor(e).forEach(x => { if (x.free) s.add(x.id); })); return s; }
function checkStatus(r, free = freeRunIds()) { const miss = []; if (isLeft(r)) miss.push('left'); if (!r.present) miss.push('not here'); if (!r.tech) miss.push('no tech'); if (!r.paid && !free.has(r.id)) miss.push('not paid'); return miss; }
let PLAN = null, PLANKEY = '';
function schedPlan(withJudges = true) {
  const c = ST.c; if (!c) return null;
  const free = withJudges ? freeRunIds() : new Set((ST.sched?.rows || []).map(r => r.id)), runs = runsNow().filter(r => r.state !== 'waiting' || !checkStatus(r, free).length), duty = withJudges ? onDutyJudges() : [], seats = withJudges ? seatsNow() : {}, loads = withJudges ? judgeLoads() : {};
  const key = JSON.stringify([withJudges, Math.floor(now() / 60e3), runs.map(r => [r.id, r.state, r.seq, !!r.present, !!r.tech, !!r.paid, r.calledAt || 0, r.courseId, r.judges || null, !!r.judgesPinned, !!r.pinOrder, r.movedAt || 0, r.uid]), (ST.sched?.rows || []).map(r => [r.id, r.seq, r.movedAt]),
    duty, seats, loads, withJudges ? ST.judgeRivals || 0 : 0, TWO(), c.minGap, c.judgeBlock, (c.courses || []).map(x => x.id), withJudges ? duty.map(personName).concat(runs.map(r => personName(r.uid))) : 0]);
  if (key === PLANKEY && PLAN) return PLAN;
  PLANKEY = key;
  PLAN = planSchedule({now: now(), courses: c.courses || [], runs, slots: TWO() ? 2 : 1, minGap: Number(c.minGap ?? 2), cycle: cycleTimes(runs, c.courses || [], Number(c.timeLimitSec) || 480),
    nameOf: personName, personOf: uid => ID().personKey(uid), onDuty: duty, seats, loads, balance: Number(c.judgeBlock ?? 4), barred: isRival, prev: ST.sched?.rows});
  return PLAN;
}
// The rows everyone works from: organizers use their own fresh plan; others use the published copy, or work out the order alone.
function schedRows() {
  if (!ST.c) return [];
  if (TEAM()) return schedPlan(true)?.rows || [];
  // A swap or a missed call since the copy was made moved the line: work it out here until the next copy.
  const p = ST.sched, at = p?.at || 0; if (p?.rows && now() - at < 10 * 60e3 && !ST.runs.some(r => Math.max(r.swapAt || 0, r.missedAt || 0, r.leftAt || 0, r.movedAt || 0) > at)) return p.rows;
  return schedPlan(false)?.rows || [];
}
function schedRank() { const r = schedRows(); return r.length ? Object.fromEntries(r.map((x, i) => [x.id, i])) : null; }
// May this run be called now? It must be on the schedule, and its driver must have had their rest since their last run
// (unless an organizer placed it by hand).
function callable() { const m = new Map(schedRows().map(r => [r.id, r])), t = now(); return r => { const x = m.get(r.id); return !!x && (x.pinOrder || !x.restUntil || t >= x.restUntil); }; }

// ---- judges: "you're scheduled for the next run" ----
let swapSeen = new Set();
function swapBanner() {
  const el = $('#swp'); if (!el) return;
  const rows = ST.sched?.rows, iJudge = !!ST.judgeDoc || (ST.seats || []).some(s => s.lead?.uid === user?.uid || s.second?.uid === user?.uid);
  // Someone scoring a run is left alone until it ends: nobody swaps mid-run, and the message would cover the scoring rows.
  if (!user || !ST.c || !iJudge || (seatCourse(user.uid) && courseBusy(seatCourse(user.uid)))) { el.hidden = true; el.innerHTML = ''; return; }
  const items = [];
  (ST.c.courses || []).forEach(co => {
    if (!rows) return;
    if (courseBusy(co.id) || rows.some(r => r.courseId === co.id && r.state === 'running')) return;   // never swap mid-run (the published rows can be a step behind the run itself)
    const r = rows.find(x => x.courseId === co.id && x.state === 'called') || rows.find(x => x.courseId === co.id && x.state === 'waiting' && x.present);
    if (!r) return; const sd = seatDoc(co.id);
    (r.judges || []).forEach((u, s) => {
      const k = s ? 'second' : 'lead', label = TWO() ? (s ? 'second seat' : 'lead seat') : 'judge seat';
      if (u === user.uid && sd[k]?.uid !== user.uid) items.push({key: r.id + k, take: true, c: co.id, k, html: `You’re scheduled to judge <b>${esc(r.display)}</b> on ${esc(co.name)} (${label}). <button class="btn pri sm" data-a="swtake" data-cid="${ST.cid}" data-c="${co.id}" data-k="${k}">Take the ${label}</button>`});
      else if (u && u !== user.uid && sd[k]?.uid === user.uid) items.push({key: r.id + k + 'o', html: `<b>${esc(judgeLabel(u))}</b> is scheduled to judge <b>${esc(r.display)}</b> in your ${label}. Hand it over when they get there.`});
      else if (!u && sd[k]?.uid === user.uid && !myBreak()) items.push({key: r.id + k + 'n', html: `You can’t judge <b>${esc(r.display)}</b> (your own run, family, a rival, or you’re driving then) and no other judge is free for your ${label}. Ask an organizer to find one before this run starts.`});
    });
  });
  // An empty seat: every standby judge (on duty, not seated, no break) is asked, whatever the schedule says.
  if (ST.judgeDoc && !ST.judgeDoc.off && !dutyCourse(user.uid) && !myBreak()) {
    openSeats({courses: ST.c.courses || [], seats: seatsNow(), slots: TWO() ? 2 : 1, runs: ST.runs || []}).forEach(({courseId, seat}) => {
      if (items.some(i => i.take && i.c === courseId && i.k === seat)) return;   // already asked by name above
      const nx = (rows || []).find(r => r.courseId === courseId && r.state === 'waiting' && r.present);
      if (barAtLine(courseId) || myBar(nx && ST.runs.find(r => r.id === nx.id))) return;   // I can't judge the seat's next run
      const co = ST.c.courses.find(x => x.id === courseId), label = TWO() ? seat + ' seat' : 'judge seat';
      items.push({key: 'open' + courseId + seat, take: true, c: courseId, k: seat, html: `The <b>${label}</b> on ${esc(co.name)} is empty. <button class="btn pri sm" data-a="swtake" data-cid="${ST.cid}" data-c="${courseId}" data-k="${seat}" data-open="1">Take the ${label}</button>`});
    });
  }
  [...swapSeen].forEach(k => { if (k.startsWith('open') && !items.some(i => i.key === k)) swapSeen.delete(k); });   // ding again if it empties again later
  if (!items.length) { el.hidden = true; el.innerHTML = ''; return; }
  if (items.some(i => i.take && !swapSeen.has(i.key))) { dingDong(); try { navigator.vibrate?.([300, 120, 300]); } catch (e) {} }
  items.forEach(i => swapSeen.add(i.key));
  el.hidden = false; el.innerHTML = items.map(i => `<div class="brkrow"><span>${i.html}</span></div>`).join('');
}

// ---- home-screen app: everyone on a phone gets a one-time nudge to install it ----
let installEvt = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; installNudge(); });
addEventListener('appinstalled', () => { installEvt = null; const el = $('#inst'); if (el) el.hidden = true; toast('Switchback is on your home screen.'); });
function installNudge() {
  const el = $('#inst'); if (!el) return;
  const phone = isIOS || /Android/i.test(navigator.userAgent), until = Number((() => { try { return localStorage.getItem('sb_inst_snooze'); } catch (e) { return 0; } })() || 0);
  if (!phone || standalone() || !ST.c || !['info', 'live', 'schedule', 'register', 'results'].includes(ST.tab) || Date.now() < until || (!installEvt && !isIOS) || entered(ST.mine)) {   // registered drivers get the alerts card instead (alertsetup.js)
    el.hidden = true; return; }
  if (!el.hidden) return;
  el.innerHTML = `<img src="icon-192.png" alt=""><div class="grow"><b>Add Switchback to your home screen</b><div class="sub">${installEvt ? 'Opens full screen like an app, and lets you get alerts when you\u2019re up.' : 'In Safari, tap <b>\u2022\u2022\u2022</b> then <b>Share</b> (or just the Share button), then <b>Add to Home Screen</b>. Opening it from there gives you full screen and phone alerts when you\u2019re up.'}</div></div>
    ${installEvt ? '<button class="btn pri sm" data-a="instgo">Install</button>' : ''}<button class="btn sm" data-a="instno" aria-label="Not now">Not now</button>`;
  el.hidden = false;
}
document.addEventListener('click', async e => {
  const t = e.target.closest?.('[data-a=instgo],[data-a=instno]'); if (!t) return;
  if (t.dataset.a === 'instgo' && installEvt) { installEvt.prompt(); const r = await installEvt.userChoice.catch(() => null); installEvt = null; if (r?.outcome !== 'accepted') snooze(3); }
  else snooze(14);
  $('#inst').hidden = true;
  function snooze(days) { try { localStorage.setItem('sb_inst_snooze', String(Date.now() + days * 864e5)); } catch (x) {} }
});

// ---------- live (public) ----------
function live() {
  const c = ST.c, {q} = queueNow(), cls = id => (c.classes.find(k => k.id === id) || {}).name || '';
  paint($('#tabbody'), myCard() + `<p class="sub">Updates automatically. Use <a href="#/c/${ST.cid}/live" data-a="bigscreen">big screen mode</a> on a TV.</p>` + c.courses.map(co => { const o = q.courses[co.id];
    return `<div class="course"><h3>${esc(co.name)}</h3><div class="sub">Running now</div><div class="now">${o.running ? esc(o.running.display) : '—'}</div><div class="sub">${o.running ? esc(cls(o.running.classId)) : ''}</div>
    ${o.called ? `<div class="sub" style="margin-top:8px">At the line</div><div class="now" style="font-size:20px">${esc(dn(o.called))}</div>` : ''}
    <div class="sub" style="margin-top:8px">On deck</div>${o.onDeck.map(r => `<div class="deck"><b>${esc(dn(r))}</b> <span class="sub">${esc(cls(r.classId))}</span></div>`).join('') || '<div class="muted">—</div>'}</div>`; }).join('')
    + '<h2>Leaderboard</h2>' + boardHTML());
}
function results() { const sid = contestSeasonId(ST.c), xs = seriesById(contestSeriesId(ST.c))?.series;
  paint($('#tabbody'), (ST.c.compId ? `<p class="row wrap">${xs ? `<a class="btn sm" href="#/k/${ST.c.compId}/s/${sid}/${xs.id}">${esc(xs.name)} standings \u2192</a>` : ''}<a class="btn sm" href="#/k/${ST.c.compId}${sid ? '/s/' + sid : ''}">${esc(seasonById(sid)?.name || 'Season')} standings \u2192</a></p>` : '') + resultsExtras() + `<div class="row exrow"><span class="sub grow">Lowest score wins. Ties are broken by the faster time.</span>${ST.scores.some(s => s.status === 'final') ? '<button class="btn sm" data-a="excopy">Copy as text</button><button class="btn sm" data-a="excsv">Download CSV</button>' : ''}</div>` + boardHTML()); }
// ---------- my runs (signed-in racer) ----------
const ord = n => { const x = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (x[(v - 20) % 10] || x[v] || x[0]); };
function myRuns() {
  if (!user || !ST.c) return [];
  const c = ST.c, {q, runs} = queueNow(), mine = runs.filter(r => isMe(r.uid));
  const course = id => (c.courses || []).find(x => x.id === id)?.name || 'the course', cls = id => (c.classes || []).find(k => k.id === id)?.name || '';
  return mine.map(r => {
    const o = q.courses[r.courseId] || {onDeck: [], line: []}, deck = o.onDeck.findIndex(x => x.id === r.id), pos = (o.line || []).findIndex(x => x.id === r.id);
    let lvl = 0, text;
    if (r.state === 'running') { lvl = 4; text = `Running now on ${course(r.courseId)}. Good luck!`; }
    else if (r.state === 'called') { lvl = 3; text = `You\u2019re up! Go to ${course(r.courseId)} now.`; }
    else if (isLeft(r)) text = 'Did not run. If you\u2019re back, see the organizer.';
    else if (deck >= 0 && !started()) { lvl = 1; text = `In line on ${course(r.courseId)}: ${deck + 1}. The contest hasn\u2019t started yet.`; }
    else if (deck >= 0) { lvl = 2; text = deck === 0 ? `On deck: you\u2019re next on ${course(r.courseId)}. Head to the start.` : `On deck on ${course(r.courseId)} (${deck + 1} away). Get your rig ready.`; }
    else if (r.state === 'done') { const sc = ST.scores.find(s => s.id === r.id && s.status === 'final'), rk = sc && rankClass(ST.scores.filter(s => s.classId === r.classId)).find(x => x.id === r.id);
      text = sc ? `Done: ${sc.total} pts, ${fmtTime(sc.timeMs)}${rk ? ` \u00b7 ${ord(rk.rank)} place so far` : ''}` : 'Done. Waiting for the score.'; }
    else if (!r.present) text = 'Check in at the front table first.';
    else if (!r.tech) text = 'Get your tech inspection done to join the schedule.';
    else if (pos < 0 && !r.paid) text = 'Pay your entry fee at the check-in table to join the schedule.';
    else if (pos >= 0) { lvl = 1; text = `In line on ${course(r.courseId)}: ${pos + 1}${pos ? ` (${pos} ahead of you)` : ''}.`; }
    else text = 'Waiting to be placed in line.';
    const me = ST.mine, slot = me ? matchClass(me, r.classId, ST.allRuns).slots.find(s => s.run?.id === r.id) : null, lab = slot ? slotLabel(me, r.classId, slot.i) : runKid(r) || me?.name || '';
    return {r, lvl, text, cls: cls(r.classId), driver: me && lab !== me.name ? lab : r.k > 0 ? `Driver ${r.k + 1}` : ''};
  });
}
// ---------- contest-day dashboard (admin) ----------
// After-event numbers (they fill in as the day goes): pace per course, waits, judges' work, busiest hour.
function numbersHTML(runs) {
  const nameOf = u => (ST.entries || []).find(e => e.id === u)?.name || (ST.unlocked || []).find(j => j.id === u)?.name || '';
  const s = eventStats({runs, scores: ST.scores || [], courses: ST.c.courses || [], nameOf, audit: ST.audit || [], disputes: ST.disputes || []});
  if (!s.runs) return '';
  const m = ms => ms == null ? '\u2013' : ms < 60e3 ? Math.round(ms / 1e3) + 's' : (ms / 60e3).toFixed(1) + ' min';
  const hm = ms => `${Math.floor(ms / 3600e3)}h ${Math.round(ms % 3600e3 / 60e3)}m`, clock = t => new Date(t).toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'});
  const maxH = Math.max(...s.perHour.map(h => h.runs));
  return `<h2>${s.waiting ? 'Event numbers so far' : 'After-event numbers'}</h2>
  <div class="dgrid">
    <div class="dtile"><b>${hm(s.lengthMs)}</b><span>first call to last finish</span><i>${clock(s.start)} \u2013 ${clock(s.end)}</i></div>
    <div class="dtile"><b>${s.runs}</b><span>runs by ${s.drivers} drivers</span><i>${s.timeouts} timed out \u00b7 ${s.pointOuts} pointed out</i></div>
    <div class="dtile"><b>${m(s.avgWaitMs)}</b><span>average wait in line</span><i>longest ${m(s.maxWaitMs)}</i></div>
    <div class="dtile"><b>${s.disagreed}</b><span>judge disagreements</span><i>${s.edits} score edits \u00b7 ${s.disputes} disputes${s.openDisputes ? ` (${s.openDisputes} open)` : ''}</i></div>
  </div>
  <div class="card"><table class="ntab"><tr><th>Course</th><th>Runs</th><th>Avg drive</th><th>Avg call\u2192done</th><th>Call to call</th><th>Idle</th></tr>
    ${s.courses.map(c => `<tr><td>${esc(c.name)}</td><td>${c.runs}</td><td>${m(c.avgDriveMs)}</td><td>${m(c.avgTurnMs)}</td><td>${m(c.medianCycleMs)}</td><td>${m(c.idleMs)}${c.longGaps ? ` <span class="sub">(${c.longGaps} gap${c.longGaps > 1 ? 's' : ''} over 5 min)</span>` : ''}</td></tr>`).join('')}</table></div>
  ${s.judges.length ? `<div class="card"><table class="ntab"><tr><th>Judge</th><th>Runs</th><th>Per hour</th></tr>${s.judges.map(j => `<tr><td>${esc(j.name)}</td><td>${j.runs}</td><td>${j.perHour ? j.perHour.toFixed(1) : '\u2013'}</td></tr>`).join('')}</table></div>` : ''}
  <div class="card"><b>Runs per hour</b>${s.busiestHour ? ` <span class="sub">\u00b7 busiest: ${clock(s.busiestHour.hour)} (${s.busiestHour.runs} runs)</span>` : ''}
    <div class="hbars">${s.perHour.map(h => `<div class="hb"><i style="height:${Math.round(100 * h.runs / maxH)}%"></i><span>${h.runs}</span><small>${new Date(h.hour).toLocaleTimeString([], {hour: 'numeric'})}</small></div>`).join('')}</div></div>`;
}
// Plan size check for organizers: a warning from 80% of the plan's drivers per event. Never blocks anyone.
function planNote() {
  if (!STAFF() || !ST.plan) return '';
  const lim = Number(limitsOf(ST.plan, ST.tiers).drivers) || 0; if (!lim) return '';
  const u = eventUsage(ST.entries || []), lv = usageLevel(u.drivers, lim);
  return lv.level === 'ok' ? '' : `<div class="note"><b>${u.drivers} of ${lim} drivers</b> on this competition\u2019s plan${lv.level === 'over' ? ': over the limit' : ` (${lv.pct}%)`}. Registration stays open; the plan can be changed afterwards.</div>`;
}
// Who did what, newest first (organizers only).
function activityCard() {
  const l = ST.activity || []; if (!STAFF()) return '';
  const when = t => new Date(t).toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'});
  return `<details class="card" ${ST.actOpen ? 'open' : ''} data-a="actopen"><summary><b>Activity</b> <span class="sub">${l.length ? `${l.length} action${l.length > 1 ? 's' : ''} by the team` : 'Nothing yet'}</span></summary>
    ${l.slice(0, 100).map(x => `<div class="deck row"><span class="sub" style="min-width:64px">${when(x.at)}</span><div class="grow"><b>${esc(x.byName || '')}</b> ${esc(x.what)}</div></div>`).join('')}</details>`;
}
function dash() {
  const c = ST.c, {q, runs} = queueNow(), es = ST.entries;
  let owed = 0, coll = 0, freeN = 0, freeVal = 0, slots = 0;
  es.forEach(e => { let o = 0, c = 0; slotsFor(e).forEach(s => { slots++; if (s.free) { freeN++; freeVal += s.fee; } else { o += s.fee; if (s.run.paid) c += s.fee; } }); owed += o; coll += collectedOf(e, o, c); });
  const here = es.filter(e => e.present), owesN = es.filter(e => slotsFor(e).some(s => !s.free && !s.run.paid)).length;
  const techN = here.filter(e => slotsFor(e).some(s => !s.run.tech)).length, away = es.length - here.length;
  const done = runs.filter(r => r.state === 'done').length, liveRuns = runs.filter(r => r.present !== false && !isLeft(r));
  const vols = es.filter(e => e.present && e.judge && e.judge !== 'no').length, onDuty = Object.values(ST.live?.judges || {}).flat().length;
  const tile = (n, l, sub = '', href = '') => `<${href ? `a href="${href}"` : 'div'} class="dtile">${''}<b>${n}</b><span>${l}</span>${sub ? `<i>${sub}</i>` : ''}</${href ? 'a' : 'div'}>`;
  const ck = f => `#/c/${ST.cid}/checkin" data-a="ckgo" data-f="${f}`;
  paint($('#tabbody'), `${planNote()}${askNote(c)}<div class="dgrid">
    ${tile(`${here.length}/${es.length}`, 'checked in', away ? `${away} not here yet` : 'everyone is here', ck('away'))}
    ${tile('$' + coll, 'collected', `of $${owed} owed${freeN ? ` \u00b7 ${freeN} free ($${freeVal})` : ''}${byMethod(es) ? ' \u00b7 ' + byMethod(es) : ''}`, ck('owes'))}
    ${tile(owesN, owesN === 1 ? 'person owes money' : 'people owe money', owesN ? '$' + (owed - coll) + ' outstanding' : 'all paid up', ck('owes'))}
    ${tile(techN, 'here, need tech', techN ? 'tap to see who' : 'all teched', ck('tech'))}
    ${tile(`${done}/${liveRuns.length}`, 'runs done', liveRuns.length ? Math.round(100 * done / liveRuns.length) + '% complete' : '', `#/c/${ST.cid}/run`)}
    ${tile(`${onDuty}`, 'judges on duty', `${vols} volunteer${vols === 1 ? '' : 's'} here`, `#/c/${ST.cid}/run`)}
  </div>
  ${photosWaiting() ? `<div class="note"><b>${photosWaiting()} sponsor photo${photosWaiting() > 1 ? 's' : ''} waiting for approval.</b> <a href="#/c/${ST.cid}/prizes">Open Prizes</a></div>` : ''}
  ${q.alerts.length ? `<div class="note"><b>${q.alerts.length} judge relief alert${q.alerts.length > 1 ? 's' : ''}.</b> <a href="#/c/${ST.cid}/run">Open Run control</a></div>` : ''}
  ${activityCard()}<h2>Courses</h2>${(c.courses || []).map(co => { const o = q.courses[co.id];
    return `<div class="card drow"><b>${esc(co.name)}</b><span>${o.running ? 'Running: ' + esc(o.running.display) : o.called ? 'At the line: ' + esc(o.called.display) : '<span class="muted">Idle</span>'}</span><span class="sub">${o.waitingCount} waiting</span></div>`; }).join('')}
  <h2>Classes</h2>${(c.classes || []).map(k => { const rs = liveRuns.filter(r => r.classId === k.id), d = rs.filter(r => r.state === 'done').length, pct = rs.length ? Math.round(100 * d / rs.length) : 0;
    return `<div class="card dcls"><div class="row"><b class="grow">${esc(k.name)}</b><span class="sub">${d}/${rs.length} done</span></div><div class="bar"><i style="width:${pct}%"></i></div></div>`; }).join('') || '<p class="muted">No classes yet.</p>'}
  <p class="sub">Updates live. Tap a box to jump to that list.</p>` + numbersHTML(runs));
}

function tv() {
  if (ST.c?.vote?.state === 'open' && ST.c.vote.qr && ST.c.showShine?.on) {
    const html = voteTvHTML(), tb = $('#tabbody'); if (tb && tb.dataset.vh !== html) { tb.innerHTML = html; tb.dataset.vh = html; } return;
  }
  { const tb = $('#tabbody'); if (tb?.dataset.vh) { tb.innerHTML = ''; delete tb.dataset.vh; } }
  const c = ST.c, {q} = queueNow(), cls = id => (c.classes.find(k => k.id === id) || {}).name || '', cl = c.classes || [];
  const PAGE = 8, pages = Math.max(1, Math.ceil(cl.length / PAGE)), pg = tvi % pages, shown = cl.slice(pg * PAGE, pg * PAGE + PAGE);
  const rowsN = shown.length <= 4 ? 8 : (shown.length <= 6 ? 7 : 6);
  if (!tvt) tvt = setInterval(() => { tvi++; if (ST.drawn === 'tv') tv(); }, 12000);
  const active = new Set(); (c.courses || []).forEach(co => { const o = q.courses[co.id]; if (o?.running) active.add(o.running.classId); if (o?.called) active.add(o.called.classId); });
  const done = ST.runs.filter(r => r.state === 'done').length, total = ST.runs.filter(r => !isLeft(r)).length;
  const left = (c.courses || []).map(co => { const o = q.courses[co.id] || {onDeck: []}, r = o.running, sc = r && ST.scores.find(x => x.id === r.id);
    return `<div class="tvc"><div class="tvc-h">${esc(co.name)}</div>
    <div class="lbl">Running now</div>${r ? `<div class="tvbig">${esc(dn(r))}</div><div class="tvcls">${esc(cls(r.classId))}</div>
      <div class="tvlive"><span class="tvtimer" data-st="${r.startedAt || 0}" data-stop="${r.stoppedMs ?? ''}" data-pa="${r.pausedAt || ''}" data-pm="${r.pausedMs || 0}" data-lim="${(c.timeLimitSec || 180) * 1000}">--:--</span><span class="tvscore">${sc ? sc.total : 0} pts${sc?.pointOut ? ' · OUT' : ''}</span></div>` : '<div class="tvbig dim">—</div>'}
    ${o.called ? `<div class="lbl">At the line</div><div class="tvmid">${esc(dn(o.called))} <span class="tvcls">${esc(cls(o.called.classId))}</span></div>` : ''}
    <div class="lbl">On deck</div>${o.onDeck.map(x => `<div class="tvdeck"><b>${esc(dn(x))}</b> <span class="tvcls">${esc(cls(x.classId))}</span></div>`).join('') || '<div class="tvdeck dim">—</div>'}</div>`; }).join('');
  const board = shown.map(k => { const rows = rankClass(ST.scores.filter(s => s.classId === k.id));
    return `<div class="tvk ${active.has(k.id) ? 'live' : ''}"><div class="tvk-h"><span>${esc(k.name)}</span>${active.has(k.id) ? '<span class="onair">LIVE</span>' : ''}</div>
    ${rows.length ? rows.slice(0, rowsN).map(r => `<div class="tvr"><b class="rk r${Math.min(r.rank, 4)}">${r.rank}</b><span class="nm">${esc(dn(r))}${r.pointOut ? ' <i class="out">OUT</i>' : ''}</span><b class="sc">${r.total}</b><span class="tm">${fmtTime(r.timeMs)}</span></div>`).join('') + (rows.length > rowsN ? `<div class="more">+${rows.length - rowsN} more</div>` : '') : '<div class="none">No scores yet</div>'}</div>`; }).join('');
  // Only the parts that change are redrawn, so the logo and title never reload (they flickered on every update).
  const title = `${c.theme === 'rumble' ? '<img class="jeepmark" src="mrr/jeep-320.png" alt="">' : ''}${titleHtml(c)}`, prog = `Runs done ${done} / ${total}${pages > 1 ? ` · page ${pg + 1}/${pages}` : ''}`;
  const withScores = cl.filter(k => ST.scores.some(s => s.classId === k.id && s.status === 'final')), pk = withScores.length ? withScores[tvi % withScores.length] : null;
  const podMain = pk ? `<div class="tvpodium"><div class="tvpod-h">${esc(pk.name)}</div>${podium(rankClass(ST.scores.filter(s => s.classId === pk.id)))}<div class="sub">${withScores.length > 1 ? `Class ${withScores.indexOf(pk) + 1} of ${withScores.length}` : ''}</div></div>` : '<div class="none">No results yet</div>';
  const snd = audioState() === 'running' ? '' : '<span class="sub">Tap anywhere once to enable sound</span> ', main = ST.tvPodium ? podMain : `<div class="tvleft">${left}</div><div class="tvboard">${board || '<div class="none">No classes yet</div>'}</div>`;
  const root = $('#tabbody .tvroot'), put = (sel, html) => { const el = root.querySelector(sel); if (el && el.dataset.h !== html) { el.innerHTML = html; el.dataset.h = html; } };
  if (!root) $('#tabbody').innerHTML = `<div class="tvroot"><div class="tvhead"><div class="t" data-h="${esc(title)}">${title}</div><div class="prog">${prog}</div><div><span class="tvsnd">${snd}</span><a class="btn sm" href="#/c/${ST.cid}/check">Check</a> <button class="btn sm" data-a="tvpod">${ST.tvPodium ? 'Live board' : 'Podium'}</button> <button class="btn sm" data-a="fs">Full screen</button> <a class="btn sm" href="#/c/${ST.cid}/live">Exit</a></div></div>
  <div class="tvmain">${main}</div></div>`;
  else { const t = root.querySelector('.tvhead .t'); if (t.dataset.h !== title) { t.innerHTML = title; t.dataset.h = title; } put('.prog', prog); put('.tvsnd', snd); put('.tvmain', main); }
  clearInterval(tmr);
  // The lead judge's stop writes run.stoppedMs; the TV freezes there (it kept counting down before). A time out holds it, marked PAUSED.
  const tick = () => document.querySelectorAll('.tvtimer').forEach(el => { const st = Number(el.dataset.st); if (!st) return; const k = tvClock(st, el.dataset.stop === '' ? null : el.dataset.stop, Number(el.dataset.lim), now(), {pausedAt: Number(el.dataset.pa) || null, pausedMs: Number(el.dataset.pm) || 0}); el.textContent = k.text; el.classList.toggle('paused', k.paused); el.style.color = k.stopped ? 'var(--moss)' : (k.warn ? 'var(--acc)' : ''); });
  tick(); tmr = setInterval(tick, 250);
}
// ---------- media ----------
function media() {
  const url = ST.c.playlistUrl || '', m = /[?&]list=([\w-]+)/.exec(url);
  paint($('#tabbody'), m ? `<iframe class="yt" src="https://www.youtube.com/embed/videoseries?list=${m[1]}" allowfullscreen loading="lazy"></iframe><p><a class="btn" href="${esc(url)}" target="_blank" rel="noopener">Open playlist on YouTube</a></p>` : '<p class="muted">No videos posted yet.</p>');
}

// ---------- setup / builder (admin) ----------
let D = null;
const formTemplates = () => (ST.forms || []).filter(f => user?.admin || !f.compId || f.compId === ST.c?.compId);
async function formAction(t) {
  const a = t.dataset.fb, F = D.regForm, i = Number(t.dataset.i);
  if (a === 'add') F.fields.push({id: newFieldId(), type: 'text', label: 'New question', required: false, options: []});
  else if (a === 'del') { if (!confirm(`Remove "${F.fields[i].label}"? Answers already given stay on those registrations.`)) return; F.fields.splice(i, 1); }
  else if (a === 'up' && i > 0) [F.fields[i - 1], F.fields[i]] = [F.fields[i], F.fields[i - 1]];
  else if (a === 'down' && i < F.fields.length - 1) [F.fields[i + 1], F.fields[i]] = [F.fields[i], F.fields[i + 1]];
  else if (a === 'load') { const v = $('#fbsel')?.value; if (!v) return toast('Choose a form first.');
    const src = v.startsWith('b:') ? BUILT_IN_FORMS.find(f => f.id === v)?.regForm : (ST.forms || []).find(f => f.id === v.slice(2))?.regForm; if (!src) return;
    if (!confirm('Replace this event\u2019s registration form? Press Save afterwards to keep it.')) return; D.regForm = JSON.parse(JSON.stringify(formOf({regForm: src}))); }
  else if (a === 'save') { const name = await ask({title: 'Save form template', message: 'Name for this form template:', value: (compById(ST.c.compId)?.name || D.name || 'Registration') + ' form', ok: 'Save'}); if (!name?.trim()) return;
    await db.add('forms', {name: name.trim(), regForm: JSON.parse(JSON.stringify(F)), compId: ST.c.compId || '', createdBy: user.uid, ts: Date.now()}); toast(`Saved "${name.trim()}".`); return; }
  ST.drawn = null; setup();
}
// Once a run is scored or a judge has a card open, a new version of the ruleset isn't offered.
const rulesLocked = () => (ST.scores || []).length > 0 || (ST.cards || []).length > 0;
function soundSetOptions() {
  watchSets(); const cur = D?.soundSet || '', sets = visibleSets(D?.compId || ''), comp = compById(D?.compId);
  return `<option value="">${comp ? `${esc(comp.name)} pack` : 'Built-in sounds'}</option>${sets.map(x => `<option value="${esc(x.id)}" ${x.id === cur ? 'selected' : ''}>Saved set: ${esc(x.name)}${x.compId !== D?.compId ? ` (from ${esc(compById(x.compId)?.name || 'another competition')})` : ''}</option>`).join('')}
    ${cur && !setById(cur) ? `<option value="${esc(cur)}" selected>Saved set (deleted or not shared): using the ${comp ? 'competition pack' : 'built-in sounds'}</option>` : ''}`;
}
// Older events: contest days come from the dates list, and the Registration open switch becomes a mode.
function migrateDates(d) {
  if (!d.start) {
    const {start, end} = eventDays(d), contest = (d.dates || []).filter(x => x?.date && /contest|race|event|comp/i.test(x.label || ''));
    d.start = start; d.end = end;
    if (start) d.dates = (d.dates || []).filter(x => x?.date && !(contest.length ? contest.includes(x) : true));
  }
  d.dates = (d.dates || []).filter(x => x && (x.date || x.label));
  if (!d.regMode) d.regMode = d.regOpen ? 'auto' : 'closed';
  d.tz = tzOf(d); d.regOpenAt = d.regOpenAt || {date: '', time: ''}; d.regCloseAt = d.regCloseAt || {date: '', time: ''}; d.regEarlyAt = d.regEarlyAt || {date: '', time: ''};
  d.courseOpenAt = d.courseOpenAt || {date: '', time: OPEN_TIME};
}
// Setup: a course's Crawlagon link (they're saved apart from the event, see lib/courselinks.js). D._links holds the ones changed here (null = removed).
const courseLink = co => (co.id in (D._links || {}) ? D._links[co.id] : ST.courseLinks?.[co.id]) || '';
const linksOpenHTML = d => { const from = linksFrom(d), tz = tzOf(d); return from ? `Drivers, judges and moderators can open the 3D course from <b>${esc(fmtWhen(from, tz))}</b>. Until then they see only the map with the gates. Organizers can always open it.` : 'Add the contest days or a date here. Until then only organizers can open the 3D course.'; };
const browserTz = () => { try { const z = Intl.DateTimeFormat().resolvedOptions().timeZone; return TZS.some(([k]) => k === z) ? z : DEFAULT_TZ; } catch (e) { return DEFAULT_TZ; } };
function regNowHTML(d) {
  const s = regState({...d, ...regFields(d)}), {start} = eventDays(d), warn = [];
  if (!start) warn.push('Add the contest days so registration closes by itself after the event.');
  if (d.regMode === 'auto' && s.from && s.until && s.from >= s.until) warn.push('The opening time is after registration closes, so it will never open.');
  if (d.regMode === 'auto' && d.regEarlyAt?.date && !regFields(d).regEarlyFrom) warn.push('The returning drivers\u2019 time needs to be before Opens, so it isn\u2019t used.');
  return `<div class="${s.open ? 'good' : 'note'}"><b>Right now:</b> ${esc(regLine(s))}${s.why === 'before' && s.until ? `, until ${esc(fmtWhen(closeShown(s.until, s.tz), s.tz))}` : ''}.</div>${warn.map(w => `<div class="note">${esc(w)}</div>`).join('')}`;
}
// ---------- share ----------
// Short links (/s/c/{id}, /s/k/{id}) show the event's name, dates and banner in text-message and social previews.
async function shareLink(kind, id) {
  const c = kind === 'c' ? ((ST.cid === id && ST.c) || CONTESTS?.find(x => x.id === id) || {}) : (compById(id) || {}), name = c.name || 'Switchback';
  const url = DEMO ? `${location.origin}/#/${kind}/${id}` : `${location.origin}/s/${kind}/${id}`;
  const text = kind === 'c' ? [fmtDays(c), c.location].filter(Boolean).join(' \u00b7 ') : 'Events, results and season standings';
  if (navigator.share) { try { await navigator.share({title: name, text: name + (text ? ' \u2014 ' + text : ''), url}); return; } catch (e) { if (e?.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(url); toast('Link copied. Paste it anywhere to share.'); }
  catch (e) { ask({title: 'Share link', message: 'Copy this link to share it:', value: url, readonly: true, ok: 'Done', cancel: ''}); }
}
// ---------- duplicate an event ----------
// Copies the saved setup of this event to a new one. Not copied: entries, runs, scores, check-ins and other event-day
// data (they live in sub-collections), the announcement record, and publishing (asked in the dialog).
// Setup: which season this event is in (by its date unless the organizer picks one, or its series' season), which
// series, and whether it counts toward the season. src is the Setup draft (organizers, saved with Save event) or the
// event itself (moderators with Event setup: each change saves at once, data-ms).
function seasonSetupHTML(src = D, attr = 'data-p') {
  const list = seasonsOf(src?.compId || ''); if (!src?.compId) return '';
  if (!list.length) return `<p class="sub">Seasons are set up on the <a href="#/k/${esc(src.compId)}">competition page</a> under Seasons.</p>`;
  const start = eventDays(src).start, auto = seasonsOnDate(list, start), xs = seriesById(src.seriesId || '');
  const pick = xs?.season || (src.seasonId && list.find(x => x.id === src.seasonId)), cur = pick || auto[0];
  const outside = pick && start && (start < pick.start || start > pick.end);
  const warn = outside ? `<p class="sub warnline">${esc(start)} is outside ${esc(pick.name)} (${esc(rangeText(pick))}). Change the date, pick another season, or extend the season on the competition page.</p>`
    : !pick && auto.length > 1 ? `<div class="note warnline">This date is in ${auto.length} seasons: ${auto.map(x => esc(x.name)).join(' and ')}. Which one is this event in?<div class="row wrap" style="margin-top:6px">${auto.map(x => `<button class="btn sm" data-a="pickseason" data-v="${esc(x.id)}" data-m="${attr === 'data-p' ? '' : '1'}">${esc(x.name)}</button>`).join('')}</div></div>` : '';
  const series = cur ? (cur.series || []) : [];
  return `<div id="seasonbox"><div class="row wrap"><label class="f2">Season<select ${attr}="seasonId" ${xs ? 'disabled' : ''}><option value="">${auto[0] ? `By date: ${esc(auto[0].name)}` : 'By date: no season covers it yet'}</option>${list.slice().sort((x, y) => String(y.start).localeCompare(String(x.start))).map(x => `<option value="${esc(x.id)}" ${pick?.id === x.id && (src.seasonId || xs) ? 'selected' : ''}>${esc(x.name)} (${esc(rangeText(x))})</option>`).join('')}</select></label>
  <label class="f2">Series<select ${attr}="seriesId"><option value="">${series.length ? 'Not in a series (one-off event)' : 'No series in this season'}</option>${series.map(x => `<option value="${esc(x.id)}" ${xs?.series.id === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label></div>${xs ? `<p class="sub">A series round is always in its series\u2019 season (${esc(xs.season.name)}).</p>` : ''}${warn}
  <label class="f" style="font-weight:400"><input type="checkbox" ${attr}="countsSeason" ${src.countsSeason === false ? '' : 'checked'}> Counts toward ${cur ? esc(cur.name) : 'season'} standings <span class="muted">(off for a fun run)</span></label>
  <p class="sub">A truck that wins Best in Show can\u2019t win again until the next season. Seasons and series are managed on the <a href="#/k/${esc(src.compId)}">competition page</a>.</p></div>`;
}
// Setup: the competition's classes, each switched on or off for this event (m = a moderator's change, saved at once).
function classPickHTML(src, m = '') {
  const comp = compById(src?.compId || ''); if (!comp?.classes?.length) return '';
  const se = seasonById(contestSeasonId(src)), rows = classRows(src.classes, comp.classes, se).filter(r => r.cc);
  return `<div id="clpick"><p class="sub" style="margin-top:0">The competition\u2019s classes. Tick the ones this event runs.${se ? ` Classes ${esc(se.name)} has off are event-only here.` : ''}</p><div class="row wrap">${rows.map(r => `<label class="chip" style="font-weight:400"><input type="checkbox" data-a="clson" data-id="${esc(r.cc.id)}" data-m="${m}" ${r.on ? 'checked' : ''}> ${esc(r.cc.name)}${r.inSeason ? '' : ' <span class="pill w">off this season</span>'}</label>`).join('')}</div></div>`;
}
// Switches a competition class on or off in a class list; returns the new list, or null when cancelled.
function toggleClass(list, comp, ccId, courseId) {
  const cc = comp.classes.find(x => x.id === ccId); if (!cc) return null;
  const i = list.findIndex(k => compClassOf(k, comp.classes)?.id === ccId);
  if (i < 0) return [...list, eventClassFrom(cc, courseId, 'k' + uid8())];
  const kid = list[i].id, n = (ST.entries || []).filter(e => !e.withdrawn && (e.counts?.[kid] || Object.values(e.kidCounts?.[kid] || {}).some(Boolean))).length;
  if (n && !confirm(`${n} driver${n > 1 ? 's are' : ' is'} entered in ${list[i].name}. Take it off this event anyway? Their entry in that class is dropped.`)) return null;
  return list.filter((_, j) => j !== i);
}
// Moderators with the Event setup job see only this part of Setup.
function modSetup() {
  $('#tabbody').innerHTML = `<div class="card"><h3>Season and series</h3><p class="sub">You can pick this event\u2019s season and series, whether it counts toward standings, and which classes it runs. Changes save right away. Everything else in Setup is up to the organizers.</p>${seasonSetupHTML(ST.c, 'data-ms')}</div>`;
}
const redrawSeasonBox = () => { const el = $('#seasonbox'); if (el) el.outerHTML = STAFF() ? seasonSetupHTML() : seasonSetupHTML(ST.c, 'data-ms'); };
// A season or series change: keep them consistent (picking a series also puts the event in its season; picking a
// season drops a series from another season).
function seasonPatch(src, key, v) {
  const p = {[key]: v};
  if (key === 'seriesId' && v) p.seasonId = seriesById(v)?.season.id || src.seasonId || '';
  if (key === 'seasonId' && src.seriesId && seriesById(src.seriesId)?.season.id !== v) p.seriesId = '';
  return p;
}
// Permanent ids for this registration's youth drivers: kept when the name didn't change, else the parent's saved youth
// driver with the same nickname, else a new one (queued in ST.newKids to save to the profile). Unnamed: ''.
function youthIds(nk, names) {
  const key = x => nick(x).toLowerCase(), old = ST.mine || {}, saved = ST.profile?.kids || [], used = new Set(), use = id => { used.add(id); return id; }; ST.newKids = [];   // two with the same nickname are still two drivers
  return Array.from({length: nk}, (_, j) => {
    const n = names[j]; if (!n) return '';
    if (old.kidIds?.[j] && key(old.kidNames?.[j]) === key(n) && !used.has(old.kidIds[j])) return use(old.kidIds[j]);
    const hit = [...saved, ...ST.newKids].find(k => key(k.nick) === key(n) && !used.has(k.id)); if (hit) return use(hit.id);
    const id = 'y' + uid8() + uid8(); ST.newKids.push({id, nick: n}); return use(id);
  });
}
const DUP_SKIP = ['id', '_cid', '_pin', 'createdBy', 'createdAt', 'published', 'regOpen', 'regMode', 'regFrom', 'regUntil', 'regAnnounced', 'emailsAt', 'tidyAt', 'regOpenAt', 'regCloseAt', 'regEarlyAt', 'regEarlyFrom', 'returningAt', 'requestsDone', 'start', 'end', 'dates', 'about', 'name', 'prizeFinal', 'prizeSkip', 'prizeNotified', 'prizeNotifiedTo', 'resultsMail', 'vote', 'recap', 'calSeq', 'seasonId', 'season', 'seriesId'];
// Fields other screens change live (prizes, voting). Saving Setup keeps their current values instead of the copy it opened with.
const LIVE_KEYS = ['prizeFinal', 'recap', 'prizeSkip', 'prizeNotified', 'prizeNotifiedTo', 'resultsMail', 'vote', 'showShine', 'raffle', 'regAnnounced', 'emailsAt', 'tidyAt', 'prizeOrder', 'prizeSeq', 'nudges', 'practice'];
const dayDiff = (a, b) => Math.round((Date.UTC(...b.split('-').map((x, i) => i === 1 ? x - 1 : +x)) - Date.UTC(...a.split('-').map((x, i) => i === 1 ? x - 1 : +x))) / 864e5);
const addDays = (d, n) => { const [y, m, dd] = d.split('-').map(Number); return new Date(Date.UTC(y, m - 1, dd + n)).toISOString().slice(0, 10); };
function dupDialog() {
  const c = ST.c; if (!c) return; const old = eventDays(c);
  const ov = document.createElement('div'); ov.className = 'modal'; ov.id = 'dupm';
  ov.innerHTML = `<div class="modalbox" role="dialog" aria-label="Duplicate event"><h2 style="margin-top:0">Duplicate event</h2>
  <p class="sub">Makes a new event with this one’s saved setup: classes and limits, courses, scoring, registration form, theme, competition and sounds. Entries, runs and scores are not copied.</p>
  <label class="f">Name of the new event</label><input type="text" id="dp_name" value="${esc(c.name || '')}">
  <h4 style="margin:14px 0 4px">Contest days</h4>
  <div class="row wrap"><label class="f2">Start<input type="date" id="dp_start"></label><label class="f2">End<input type="date" id="dp_end"></label>
  <label class="f2">Time zone<select id="dp_tz">${TZS.map(([k, v]) => `<option value="${k}" ${tzOf(c) === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label></div>
  <p class="sub">Leave End blank for a one-day event.</p>
  ${(c.dates || []).filter(d => d.date).length ? `<p class="sub" id="dp_other">Other dates (${(c.dates || []).filter(d => d.date).map(d => esc(d.label || 'date')).join(', ')}) move by the same number of days as the start.</p>` : ''}
  <h4 style="margin:14px 0 4px">Registration</h4>
  <div class="radio"><label><input type="radio" name="dp_reg" value="now" checked> Open right away (as soon as the event is published)</label><label><input type="radio" name="dp_reg" value="at"> Open on a date</label></div>
  <div id="dp_at" class="regat off"><label class="f">Opens</label><div class="row"><input type="date" id="dp_od"><input type="time" id="dp_ot" value="19:00"></div>
    <label class="f">Closes early <span class="muted">(optional)</span></label><div class="row"><input type="date" id="dp_cd"><input type="time" id="dp_ct"></div></div>
  <p class="sub">Either way, registration closes by itself when the last contest day ends.</p>
  <label class="f">About this event <span class="muted">(check it over: dates, prices, anything that changed)</span></label><textarea id="dp_about" rows="7">${esc(c.about || '')}</textarea>
  <div class="radio"><label><input type="checkbox" id="dp_pub"> Publish the new event now (visible to the public)</label></div>
  <div id="dp_msg"></div>
  <div class="row" style="margin-top:12px"><button class="btn pri" data-a="dupgo">Create the new event</button><button class="btn" data-a="dupx">Cancel</button></div></div>`;
  document.body.appendChild(ov);
  ov.addEventListener('change', e => { if (e.target.name === 'dp_reg') $('#dp_at').classList.toggle('off', e.target.value !== 'at');
    if (e.target.id === 'dp_start') { const en = $('#dp_end'); en.min = e.target.value; if (en.value && en.value < e.target.value) en.value = ''; } });
  setTimeout(() => $('#dp_start')?.focus(), 50);
}
async function dupCreate() {
  const c = ST.c, msg = $('#dp_msg'), bad = t => { msg.innerHTML = `<div class="note">${esc(t)}</div>`; };
  const name = $('#dp_name').value.trim(), start = $('#dp_start').value, end = $('#dp_end').value || start, tz = $('#dp_tz').value;
  if (!name) return bad('Give the new event a name.');
  if (!start) return bad('Pick the first contest day.');
  if (end < start) return bad('The end date is before the start date.');
  const at = document.querySelector('input[name=dp_reg]:checked')?.value === 'at';
  const regOpenAt = at ? {date: $('#dp_od').value, time: $('#dp_ot').value} : {date: '', time: ''}, regCloseAt = at ? {date: $('#dp_cd').value, time: $('#dp_ct').value} : {date: '', time: ''};
  if (at && !regOpenAt.date) return bad('Pick the date registration opens, or choose "Open right away".');
  const old = eventDays(c).start, shift = old ? dayDiff(old, start) : 0;
  const dates = old ? (c.dates || []).filter(d => d.date).map(d => ({...d, date: addDays(d.date, shift)})) : [];
  const keep = Object.fromEntries(Object.entries(c).filter(([k]) => !DUP_SKIP.includes(k)));
  const {courses, links: onEvent} = pullLinks(keep.courses), links = {...(ST.courseLinks || (await db.get(linksPath(ST.cid)).catch(() => null))?.links), ...onEvent};
  const doc = {...keep, courses, courseOpenAt: {date: '', time: c.courseOpenAt?.time || OPEN_TIME}, name, about: $('#dp_about').value, start, end, tz, dates, published: $('#dp_pub').checked, regMode: 'auto', regOpenAt, regCloseAt, regAnnounced: 0, createdBy: user.uid, copiedFrom: ST.cid};
  Object.assign(doc, regFields(doc), {regOpen: true});
  const w = regState(doc, now());
  if (w.until && w.until <= now()) return bad('Those contest days are already over.');
  if (at && w.from && w.until && w.from >= w.until) return bad('Registration would open after it closes. Check the dates.');
  const id = slug(name).slice(0, 24) + '-' + uid8();
  $('[data-a=dupgo]').disabled = true; msg.innerHTML = '<p class="muted">Creating…</p>';
  try { await db.set('contests/' + id, doc, false); if (Object.keys(links).length) await db.set(linksPath(id), {links, from: linksFrom(doc)}, false); }
  catch (e) { $('[data-a=dupgo]').disabled = false; return bad('Could not create the event: ' + e.message); }
  for (const p of ST.prizes || []) { const {id: _p, winner: _w, handoff: _h, handoffAt: _ha, tracking: _t, stockTaken: _st, ...plan} = dropSponsorPhoto(p); await db.set(`contests/${id}/prizes/${_p}`, {...plan, ...(plan.make?.needed ? {make: {...plan.make, status: 'todo', reminded: {}}} : {}), ts: Date.now()}, false).catch(() => {}); if (ST.costs?.[_p]) await db.set(`contests/${id}/prizeCosts/${_p}`, {cost: ST.costs[_p]}, false).catch(() => {}); }
  for (const g of (await db.list(`contests/${ST.cid}/commonPrizes`).catch(() => [])) || []) { const {id: gid, ...rest} = g; await db.set(`contests/${id}/commonPrizes/${gid}`, rest, false).catch(() => {}); }
  $('#dupm')?.remove(); toast(`Created "${name}". Check the setup, then publish when it’s ready.`); location.hash = `#/c/${id}/setup`;
}
// Show and Shine data changed: refresh whatever screen shows it.
function ssRefresh() {
  const t = ST.tab;
  if (t === 'shine') { draw(t); return; }
  if (t === 'vote') { if (!document.activeElement?.matches?.('#ss_kid')) draw(t); return; }
  if (['prizes', 'info', 'checkin'].includes(t)) { ST.drawn = null; draw(t); }
}
let setBase = null;   // the event as it was when the Setup form opened
const setDrafts = new Map();   // unsaved Setup edits of other events, kept while the app is open
const setupDirty = () => !!D && !!setBase && (JSON.stringify(D._links || {}) !== JSON.stringify(setBase.form._links || {}) || (D._pin || '') !== (setBase.pin || '') || unsavedKeys(D, setBase, ST.cid === D._cid ? ST.c : null, LIVE_KEYS).length > 0);
function setup() {
  if (!STAFF()) return modSetup();
  if (!ST.c) return;
  if (D && ST.cid !== D._cid) { if (setupDirty()) setDrafts.set(D._cid, {D, setBase}); D = null; }
  if (!D && setDrafts.has(ST.cid)) { ({D, setBase} = setDrafts.get(ST.cid)); setDrafts.delete(ST.cid); }
  if (!D) { D = JSON.parse(JSON.stringify(ST.c)); D._cid = ST.cid; D.regForm = JSON.parse(JSON.stringify(formOf(D))); D.scoreButtons = D.scoreButtons || []; D.timePenalty = D.timePenalty ?? 10; D.pointOut = D.pointOut ?? 0; migrateDates(D); { const p = pullLinks(D.courses); D.courses = p.courses; D._links = p.links; } setBase = setupBase(ST.c, D); db.get(`contests/${ST.cid}/private/judging`).then(p => { if (p && D && !D._pin) { D._pin = setBase.pin = p.pin; const i = document.querySelector('[data-p=_pin]'); if (i) i.value = p.pin; } }).catch(() => {}); }
  const t = (path, label, type = 'text') => `<label class="f">${label}</label><input type="${type}" data-p="${path}" value="${esc(get(D, path))}">`;
  $('#tabbody').innerHTML = `${isPractice(D) ? practiceCard(D) : practiceButton()}${!isPractice(D) && (user?.admin || isOrgOf(D.compId || '')) ? '' : '<!--'}<div class="card dupbar"><div><b>Running this event again?</b><div class="sub">Copy its setup (classes, courses, scoring, registration form, theme, sounds) to a new date.</div></div><button class="btn" data-a="dupe">Duplicate event\u2026</button></div>${!isPractice(D) && (user?.admin || isOrgOf(D.compId || '')) ? '' : '-->'}<div class="card"><h3>Basics</h3>${t('name', 'Event name')}${t('location', 'Location')}${t('bannerUrl', 'Banner image link (optional, https://)', 'url')}<label class="f">Theme</label><select data-p="theme">${Object.entries(THEMES).map(([k, v]) => `<option value="${k}" ${(D.theme || '') === k ? 'selected' : ''}>${v}</option>`).join('')}</select><label class="f">Accent color <span class="muted">(${D.accent ? 'custom' : 'using the theme\u2019s color'})</span></label><div class="row"><input type="color" data-p="accent" value="${esc(D.accent || (D.theme === 'rumble' ? '#44d62c' : '#c4501b'))}">${D.accent ? '<button class="btn sm" data-a="accreset">Use theme color</button>' : ''}</div>
  <label class="f">About</label><textarea data-p="about">${esc(D.about)}</textarea>
  <h4 style="margin:16px 0 4px">Contest days</h4>
  <div class="row wrap"><label class="f2">Start<input type="date" data-p="start" value="${esc(D.start || '')}"></label><label class="f2">End<input type="date" data-p="end" value="${esc(D.end || '')}" min="${esc(D.start || '')}"></label>
    <label class="f2">Time zone<select data-p="tz">${TZS.map(([k, v]) => `<option value="${k}" ${D.tz === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label></div>
  <div class="row wrap"><label class="f2">Doors open<input type="time" data-p="dayStart" value="${esc(D.dayStart || '')}"></label><label class="f2">Contest starts<input type="time" data-p="contestStart" value="${esc(D.contestStart || '')}"></label><label class="f2">Contest ends<input type="time" data-p="dayEnd" value="${esc(D.dayEnd || '')}"></label></div>
  ${isPractice(D) ? '' : seasonSetupHTML()}
  <p class="sub">Drivers see when doors open and when the contest starts on the event page and in their calendar. 10 minutes before the contest starts, organizers get a pop-up to start it. Same times each day.</p>
  <p class="sub">The times go on drivers’ calendars. Leave them blank for all-day calendar entries. They also set competition hours: judges and moderators can only send drivers phone alerts from an hour before doors open to two hours after the end of each contest day (all day when blank). Organizers can send any time.</p>
  <p class="sub">For a one-day event, leave End blank or the same as Start. Registration always closes when the last contest day ends.</p>
  <label class="f">Other dates <span class="muted">(setup day, practice night… shown on the event page; they don’t affect registration)</span></label>${(D.dates || []).map((d, i) => `<div class="row"><input type="date" data-p="dates.${i}.date" value="${esc(d.date)}"><input type="text" class="grow" data-p="dates.${i}.label" value="${esc(d.label)}" placeholder="Label (e.g. Setup night)"><button class="rm" data-a="deldate" data-i="${i}">remove</button></div>`).join('')}<button class="btn sm" data-a="adddate">+ Add date</button>
  ${isPractice(D) ? '' : `<div class="radio"><label><input type="checkbox" data-p="published" ${D.published ? 'checked' : ''}> Published (visible to the public)</label></div>`}
  <h4 style="margin:16px 0 4px">Registration</h4>
  <div class="radio">${[['auto', 'Automatic: follow the dates below'], ['open', 'Open now'], ['closed', 'Closed now']].slice(isPractice(D) ? 1 : 0).map(([v, l]) => `<label><input type="radio" name="regMode" data-p="regMode" value="${v}" ${D.regMode === v ? 'checked' : ''}> ${l}</label>`).join('')}</div>
  <div class="regat ${D.regMode === 'auto' ? '' : 'off'}" id="regat">
    <label class="f">Opens <span class="muted">(blank: as soon as the event is published)</span></label><div class="row"><input type="date" data-p="regOpenAt.date" value="${esc(D.regOpenAt?.date || '')}"><input type="time" data-p="regOpenAt.time" value="${esc(D.regOpenAt?.time || '')}"></div>
    <label class="f">Returning drivers can register from <span class="muted">(optional, before Opens: drivers who checked in at an earlier event of this competition, and drivers you add on the competition page)</span></label><div class="row"><input type="date" data-p="regEarlyAt.date" value="${esc(D.regEarlyAt?.date || '')}"><input type="time" data-p="regEarlyAt.time" value="${esc(D.regEarlyAt?.time || '')}"></div>
    <label class="f">Closes early <span class="muted">(blank: when the last contest day ends)</span></label><div class="row"><input type="date" data-p="regCloseAt.date" value="${esc(D.regCloseAt?.date || '')}"><input type="time" data-p="regCloseAt.time" value="${esc(D.regCloseAt?.time || '')}"></div>
    <p class="sub">A blank time means midnight for opening, and the end of that day for closing. When registration opens on a set date, drivers from this competition’s past events get an email and a phone alert (if they turned alerts on) the day before, saying when it opens.</p></div>
  <p class="sub">${D.regMode === 'open' ? 'Open now still closes by itself when the last contest day ends.' : D.regMode === 'closed' ? 'Nobody can register until you change this. Staff can still add walk-ups at check-in.' : ''}</p>
  <div id="regnow">${regNowHTML(D)}</div></div>
  ${user?.admin ? `<div class="card"><h3>Competition</h3><p class="sub">Which competition this event belongs to. Its organizers run it, with the moderators they add. Only admins can change this.</p><select data-p="compId"><option value="">None (admins only)</option>${comps().map(k => `<option value="${k.id}" ${D.compId === k.id ? 'selected' : ''}>${esc(k.name)}</option>`).join('')}</select></div>` : (compById(D.compId) ? `<p class="sub">Part of <a href="#/k/${D.compId}">${esc(compById(D.compId).name)}</a>.</p>` : '')}
  <div class="card"><h3>Sounds</h3><p class="sub">${compById(D.compId) ? `By default this event uses the ${esc(compById(D.compId).name)} sound pack for the countdown, timer and call sounds. Pick a saved set to give just this event different sounds.` : 'Pick a saved set of sounds for this event, or keep the built-in sounds.'}</p>
  <label class="f">Sounds for this event</label><select id="ssel" data-p="soundSet">${soundSetOptions()}</select><p class="sub">Changes apply right away on every device.</p>
  ${compById(D.compId) ? `<a class="btn sm" href="#/k/${D.compId}/sounds">Edit sound pack and sets</a>` : ''}</div>
  <div class="card"><h3>Check-in and entry fees</h3>
    <label class="f">How this event takes entry fees</label><div class="row wrap">${PAY.map(([m, l]) => `<label style="font-weight:400"><input type="checkbox" data-p="fees.${m}" ${D.fees?.[m] ? 'checked' : ''}> ${l}</label>`).join('')}</div>
    <p class="sub">At check-in, after a driver is marked present, you pick how they paid (or split it between two). For PayPal, Zelle, Venmo and Cash App, the payment code shows for them to scan.</p>
    <div class="row wrap" style="align-items:center"><span>Payment codes shown: <b>${D.payTo?.name ? esc(D.payTo.name) + '\u2019s' : 'whoever is checking people in'}</b></span><button class="btn sm" data-py="payme">Use my payment codes</button><a class="btn sm" href="#/me">Edit my codes in My garage</a></div>
    <h4>No-show timer</h4>
    <label class="f" style="font-weight:400"><input type="checkbox" data-p="noShow.on" ${D.noShow?.on ? 'checked' : ''}> When a driver is called, count down the time they have to reach the line</label>
    <label class="f2">Minutes to reach the line<input type="number" min="1" max="30" step="1" data-p="noShow.mins" data-n="1" value="${Number(D.noShow?.mins) || 3}"></label>
    <p class="sub">When time runs out, run control shows it in red, and one tap on <b>No-show (to back)</b> moves them to the back of the line. The driver's phone shows how long they have.</p></div>
  <div class="card"><h3>Show and Shine</h3><p class="sub">${ST.c?.showShine?.on ? 'This event has a Show and Shine.' : 'No Show and Shine at this event yet.'} Turn it on, run the voting and see this season\u2019s past winners in <a href="#/c/${esc(ST.cid)}/shine">Manage \u2192 Show &amp; Shine</a>.</p></div>
  <div class="card"><h3>Courses</h3>${(D.courses || []).map((co, i) => `<div class="row"><input type="text" class="grow" data-p="courses.${i}.name" value="${esc(co.name)}"><button class="rm" data-a="delcourse" data-i="${i}">remove</button></div>
    <div class="row cgrow"><input type="url" class="grow" id="cg_${i}" placeholder="Crawlagon share link (optional)" value="${esc(courseLink(co))}"><button class="btn sm" data-a="cgimport" data-i="${i}">${co.map ? 'Re-import' : 'Import'}</button></div>
    ${co.map ? `<details><summary class="sub">Course map from Crawlagon: ${esc(gateCountText(co.map))}</summary>${courseMapSVG(co.map)}<button class="btn sm" data-a="cgclear" data-i="${i}">Remove map</button></details>` : ''}${gateSetupHTML(co, i)}`).join('')}${(D.courses || []).some(co => co.map) ? `<label class="f">3D course link opens to drivers <span class="muted">(no date: the first contest day)</span></label><div class="row"><input type="date" data-p="courseOpenAt.date" aria-label="Date the 3D course opens" value="${esc(D.courseOpenAt?.date || '')}"><input type="time" data-p="courseOpenAt.time" aria-label="Time the 3D course opens" value="${esc(D.courseOpenAt?.time || OPEN_TIME)}"></div><p class="sub" id="cgopen">${linksOpenHTML(D)}</p>` : ''}<button class="btn sm" data-a="addcourse">+ Add course</button></div>
  <div class="card"><h3>Classes</h3>${classPickHTML(D)}${(D.classes || []).map((k, i) => { const only = eventOnly(k, compById(D.compId)?.classes, seasonById(contestSeasonId(D))); return `<div class="card"><div class="row"><input type="text" class="grow" data-p="classes.${i}.name" value="${esc(k.name)}" placeholder="Class name">${only ? '<span class="pill w">event-only</span>' : ''}<button class="rm" data-a="delclass" data-i="${i}">remove</button></div>${only ? `<label class="f" style="font-weight:400;margin-top:4px"><input type="checkbox" data-p="classes.${i}.counts" ${k.counts ? 'checked' : ''}> Counts toward season and series standings</label>` : ''}
   <div class="row"><select data-p="classes.${i}.courseId">${(D.courses || []).map(co => `<option value="${co.id}" ${k.courseId === co.id ? 'selected' : ''}>${esc(co.name)}</option>`).join('')}</select>
   <span class="sub">18+ $</span><input type="number" style="width:80px" data-p="classes.${i}.feeAdult" data-n="1" value="${k.feeAdult}"><span class="sub">17 &amp; under $</span><input type="number" style="width:80px" data-p="classes.${i}.feeYoung" data-n="1" value="${k.feeYoung}"><span class="sub">Limit (drivers, blank = none)</span><input type="number" min="0" style="width:80px" data-p="classes.${i}.limit" data-nn="1" value="${k.limit ?? ''}"></div>
   <label class="f">Rules for this class (shown on the sign-up page and in the confirmation email)</label><textarea data-p="classes.${i}.rules">${esc(k.rules)}</textarea></div>`; }).join('')}<button class="btn sm" data-a="addclass">${compById(D.compId)?.classes?.length ? '+ Event-only class' : '+ Add class'}</button></div>
  <div class="card"><label class="f" style="margin-top:0"><input type="checkbox" data-p="regNew" ${D.regNew ? 'checked' : ''}> Use the new registration form</label><p class="sub">Drivers answer who they are once, and it\u2019s filled in next time from their earlier registrations. It asks the same questions as below. You can switch back at any time; registrations from both forms are the same.</p></div>
  ${scaleOnlyHTML(D, k => ccFor(k, D))}
  ${seriesFormHTML(D)}
  ${builderHTML(D.regForm, esc, formTemplates())}
  <div class="card"><h3>Scoring (lowest total wins)</h3>
  <div class="rsbox"><label class="f" style="margin-top:0">Start from a ruleset</label><div class="row"><select id="rssel" class="grow">${rulesetOptions(D.compId || '')}</select><button class="btn sm" data-a="applyrs">Apply</button></div>
  ${D.ruleset?.name ? `<p class="sub">Using <b>${esc(D.ruleset.name)}</b>${D.ruleset.version ? ` (${esc(D.ruleset.version)})` : ''}. Changes below are fine: they only affect this event.</p>` : ''}
  <div id="rsnew">${newerRulesetHTML(D, rulesLocked())}</div>
  <button class="btn sm" data-a="savers">Save this scoring as a ruleset</button>${D.compId ? ` <a class="btn sm" href="#/k/${esc(D.compId)}">Manage rulesets</a>` : ''}</div>
  <p class="sub">Each button adds its points per tap; the judge can also tap minus. Negative points are awards, such as gate progress.</p><div id="sbrows">${(D.scoreButtons || []).map((b, i) => `<div class="row sbrow" data-i="${i}"><button type="button" class="grip" data-grip="${i}" aria-label="Drag to reorder ${esc(b.label)} (or use the arrow keys)" title="Drag to reorder">\u2630</button><input type="text" class="grow" data-p="scoreButtons.${i}.label" value="${esc(b.label)}"><span class="sub">pts</span><input type="number" style="width:80px" data-p="scoreButtons.${i}.pts" data-n="1" value="${b.pts}"><button class="rm" data-a="delbtn" data-i="${i}">remove</button></div>`).join('')}</div><p class="sub">Drag \u2630 to change the order judges see the buttons in.</p><button class="btn sm" data-a="addbtn">+ Add scoring button</button>
  <h4>Gate by gate</h4><label class="f" style="font-weight:400"><input type="checkbox" data-p="gateScoring" ${D.gateScoring ? 'checked' : ''}> Judges score each gate, one at a time</label>
  <p class="sub">${D.gateScoring ? `Judges mark every gate cleared, touched or skipped, and then the next gate comes up. A touched gate is done: it takes one gate touch and no progress. Other penalties are saved with the gate they happened at. ${clearedButton(D.scoreButtons) ? 'Set the points for a skipped gate on its line above, and check each course\u2019s number of gates under Courses.' : '<b>This needs a scoring button for clearing a gate, such as \u201cGate progress\u201d with negative points. Until there is one, judges score the usual way.</b>'}` : D.gatesUsed ? 'Off: from the next run on, judges count gates with the buttons above. Runs already scored gate by gate keep their scores, and a run on the course now finishes gate by gate. The Skipped gate line stays here because those scores need it, but judges won\u2019t see it on the usual card.' : 'Off: judges count gates with the buttons above.'}</p>
  ${afterSetupHTML(D)}
  ${t('timeLimitSec', 'Run time limit (seconds)', 'number')}
  <label class="f">When time runs out</label><select data-p="timeoutRule"><option value="penalty" ${D.timeoutRule === 'dnf' ? '' : 'selected'}>Add penalty points</option><option value="dnf" ${D.timeoutRule === 'dnf' ? 'selected' : ''}>Score it as a DNF</option></select>
  ${t('timePenalty', 'Penalty points for running out of time (when adding penalty points)', 'number')}${t('pointOut', 'Point OUT: stop the run when penalty points reach this (0 = off; awards don\u2019t count)', 'number')}
  <label class="f">DNF score (blank = keep the actual points)</label><input type="text" inputmode="numeric" data-p="dnfScore" data-nn="1" value="${D.dnfScore ?? ''}"><p class="sub">A pointed-out run, or a timed-out run scored as a DNF, gets this plus any awards (gate progress) already earned.</p>
  <label class="f">How scoring works (shown on the Info page)</label><textarea data-p="scoringSummary" rows="5">${esc(D.scoringSummary || '')}</textarea>
  <label class="f">Runs between a driver's own runs</label><input type="number" min="0" max="10" style="width:80px" data-p="minGap" data-n="1" value="${D.minGap ?? 2}"><p class="sub">The schedule keeps at least this many runs' worth of time between one driver's runs, across all courses.</p>
  <label class="f">Rotate judges every</label><div class="row"><input type="number" min="0" max="50" style="width:80px" data-p="judgeBlock" data-n="1" value="${D.judgeBlock ?? 4}"><span class="sub">runs of difference (0 = never rotate). A standby judge takes over a seat when the seated judge has scored this many more runs.</span></div>
  <label class="f">Judges per run</label><select data-p="judgesPerRun"><option value="1" ${Number(D.judgesPerRun) === 2 ? '' : 'selected'}>1 judge</option><option value="2" ${Number(D.judgesPerRun) === 2 ? 'selected' : ''}>2 judges (both must agree before a score is final)</option></select>
  <label class="f">Judge PIN (judges enter this once to unlock scoring; use 6 digits)</label><div class="row"><input type="text" inputmode="numeric" class="grow" data-p="_pin" value="${esc(D._pin || '')}"><button class="btn sm" data-a="genpin">Generate</button></div></div>
  <div class="card"><h3>Rules, run settings, videos</h3><label class="f">General rules (everyone sees these)</label>${D.compId ? `<p class="sub">This is this event\u2019s own copy. To change it for several events at once, edit General rules on the <a href="#/k/${esc(D.compId)}">competition page</a>.</p>` : ''}<textarea data-p="generalRules">${esc(D.generalRules)}</textarea>
  ${t('deckSize', 'People on deck per course', 'number')}
  <div class="radio"><label><input type="checkbox" data-p="requireTech" ${D.requireTech ? 'checked' : ''}> Only queue entries that have passed tech inspection</label></div>
  ${t('playlistUrl', 'YouTube playlist link', 'url')}</div>
  <button class="btn pri big" data-a="savesetup">Save event</button>
  <div class="card danger"><h3>Delete this event</h3><p class="sub">Removes the event with its registrations, runs, scores, judge cards and signatures. This can\u2019t be undone. To just hide it, untick Published above instead.</p>
  <button class="btn warn" data-a="delcontest">Delete event\u2026</button></div>${setupBarHTML}`;
  setTimeout(updateSetupBar, 0);
}
// What an import found, with anything the organizer has to sort out.
const importMsg = j => { const n = gateCount({map: j}), s = j.bonus?.steps || [], b = j.bonus || {};
  return ['Course imported' + (n ? `: ${n} gates` : '') + (s.length ? `${n ? ', with ' : ': '}bonus gates ${s.map(stopName).join(' and ')}` : '') + '.', b.end ? `${b.end} bonus gate${b.end > 1 ? 's come' : ' comes'} after the finish: set that number under Scoring.` : '', b.loose && n ? `${b.loose} bonus marker${b.loose > 1 ? 's aren\u2019t' : ' isn\u2019t'} part of a gate and ${b.loose > 1 ? 'were' : 'was'} left out.` : '', 'Save setup to keep it.'].filter(Boolean).join(' '); };
// The course's bonus gates, from the import or typed in. Judges are asked about them after the gate they follow.
function bonusSetupHTML(co, i, n) {
  if (!bonusButton(D.scoreButtons)) return '';
  const f = (k, key, label, min, max, v) => `<label class="f2">${label}<input type="number" min="${min}" max="${max}" style="width:70px" data-p="courses.${i}.bonus.${k}.${key}" data-nn="1" value="${v ?? ''}"></label>`;
  return `<b>Bonus gates</b><p class="sub">Judges mark these between two numbered gates. On a fork, they first pick which way the driver went. Leave \u201cOther way\u201d blank if there\u2019s no fork.</p>${(co.bonus || []).map((x, k) => `<div class="row bonusrow">${f(k, 'after', 'After gate', 0, n, x.after)}${f(k, 'a', 'Bonus gates', 0, 9, x.a)}${f(k, 'b', 'Other way', 0, 9, x.b)}${x.an && x.bn ? `<span class="sub">${esc(x.an)} and ${esc(x.bn)}</span>` : ''}<button type="button" class="btn sm" data-a="delbonus" data-i="${i}" data-k="${k}">Remove</button></div>`).join('')}<button type="button" class="btn sm" data-a="addbonus" data-i="${i}">+ Add bonus gates</button>`;
}
function gateSetupHTML(co, i) {
  if (!D.gateScoring) return '';
  const n = gateCount(co), own = Number(co.gateCount) > 0, fromMap = gateCount({map: co.map}), holes = gateHoles(co), rep = gateRepeats(co);
  return `<label class="f2">Gates on this course<input type="number" min="1" max="30" style="width:90px" data-p="courses.${i}.gateCount" data-nn="1" value="${own ? co.gateCount : ''}" placeholder="${fromMap || ''}"></label>
    <p class="sub">${fromMap ? `The Crawlagon map has gates up to ${fromMap}. Leave this blank to use that.${holes.length && !own ? ` <b>The map has no marker for gate ${holes.join(', ')}.</b> Fix the course or type the number of gates.` : ''}` : n ? 'Not counting Start, Finish and Bonus.' : `<b>${rep.length ? `The map uses the same number for more than one gate (${rep.join(', ')}), so type the number of gates.` : 'Import a course with gate markers or type the number of gates.'}</b> Until then, judges score this course the usual way.`}</p>` + bonusSetupHTML(co, i, n || MAX_GATES);   // shown before the number of gates is typed, too: typing it doesn't redraw Setup
}
function get(o, p) { return p.split('.').reduce((a, k) => a?.[k], o) ?? ''; }
function put(o, p, v) { const ks = p.split('.'); ks.slice(0, -1).reduce((a, k) => (a[k] = a[k] ?? {}), o)[ks.at(-1)] = v; }

// ---------- judging ----------
// ---------- judges on duty ----------
// Who is judging a course = anyone the organizer added in Run control plus whoever holds a seat there.
function dutyMap() {
  const m = {}; Object.entries(ST.live?.judges || {}).forEach(([co, us]) => { m[co] = [...us]; });
  (ST.seats || []).forEach(s => ['lead', 'second'].forEach(k => { const u = s[k]?.uid; if (u) { m[s.id] = m[s.id] || []; if (!m[s.id].includes(u)) m[s.id].push(u); } }));
  return m;
}
const seatCourse = uid => (ST.seats || []).find(s => s.lead?.uid === uid || s.second?.uid === uid)?.id || null;
const dutyCourse = uid => seatCourse(uid) || Object.entries(ST.live?.judges || {}).find(([, us]) => us.includes(uid))?.[0] || null;
let jPick = null;   // a course the judge chose by tapping its tab; otherwise the Judge screen follows their assignment

// ---------- break requests ----------
// A seated judge asks for a break; every judge who isn't seated (standby) and every organizer is alerted.
// A standby judge taps "I'll cover" and takes over the seat as soon as no run is in progress on that course.
const openBreaks = () => (ST.breaks || []).filter(b => b.status === 'open' || b.status === 'covered');
const myBreak = () => openBreaks().find(b => b.uid === user?.uid);
const amStandby = () => !!user && (STAFF() || ST.judgeDoc) && !seatCourse(user.uid);
const courseName = co => (ST.c?.courses || []).find(x => x.id === co)?.name || 'a course';
const seatLabel = b => TWO() ? (b.seat === 'lead' ? 'lead judge' : 'second judge') : 'judge';
function standbyNote() { return amStandby() ? '<p class="sub">You\u2019re on standby. You\u2019ll be alerted when a judge asks for a break.</p>' : ''; }
function breakNote() {
  const b = myBreak(); if (!b) return '';
  return b.status === 'covered' ? `<p class="note"><b>${esc(b.coverName)}</b> is covering you. They\u2019ll take your seat ${courseBusy(b.courseId) ? 'when this run ends' : 'now'}.</p>`
    : `<p class="note">Break requested. Waiting for a standby judge\u2026 <button class="btn sm" data-a="brkcancel" data-id="${b.id}">Cancel</button></p>`;
}
const courseBusy = co => ST.runs.some(r => r.state === 'running' && (r.courseId || (ST.c.classes.find(k => k.id === r.classId) || {}).courseId) === co);
function breakBanner() {
  const el = $('#brk'); if (!el) return;
  const list = openBreaks().filter(b => b.uid !== user?.uid && (amStandby() || CAN('judges')));
  if (!list.length || !ST.c) { el.hidden = true; el.innerHTML = ''; return; }
  el.hidden = false;
  el.innerHTML = list.map(b => `<div class="brkrow"><span><b>${esc(b.name)}</b> (${seatLabel(b)}, ${esc(courseName(b.courseId))}) ${b.status === 'covered' ? `is being covered by <b>${esc(b.coverName)}</b>.` : 'needs a break.'}</span>
    ${b.status === 'open' && amStandby() ? `<button class="btn pri sm" data-a="brkcover" data-id="${b.id}">I\u2019ll cover</button>` : ''}${b.status === 'open' && CAN('judges') ? `<button class="btn sm" data-a="brkcancel" data-id="${b.id}">Dismiss</button>` : ''}</div>`).join('');
}
function breakAlerts(list) {
  const seen = ST.brSeen || new Set(), first = !ST.brSeen; ST.brSeen = seen;
  list.forEach(b => {
    const key = b.id + ':' + b.status; if (seen.has(key)) return; seen.add(key); if (first) return;
    if (b.status === 'open' && b.uid !== user?.uid && (amStandby() || CAN('judges'))) { dingDong(); try { navigator.vibrate?.([300, 120, 300, 120, 300]); } catch (e) {} }
    if (b.status === 'covered' && b.uid === user?.uid) { onDeckChime(); toast(`${b.coverName} is covering you on ${courseName(b.courseId)}.`, null, 8000); }
    if (b.status === 'covered' && b.coverUid === user?.uid) toast(`You\u2019re covering ${b.name}. You\u2019ll take the seat when no run is in progress.`, null, 8000);
  });
}
// The covering judge's phone does the swap, once the course is between runs.
async function applyCovers() {
  for (const b of (ST.breaks || []).filter(x => x.status === 'covered' && x.coverUid === user?.uid)) {
    if (courseBusy(b.courseId) || barAtLine(b.courseId) || ST.swapping === b.id) continue;
    ST.swapping = b.id;
    const s = seatDoc(b.courseId); if (s[b.seat]?.uid && s[b.seat].uid !== b.uid && s[b.seat].uid !== user.uid) { await db.set(`contests/${ST.cid}/breaks/${b.id}`, {status: 'cancelled'}); continue; }
    await takeSeat(b.courseId, b.seat, true);
    await db.set(`contests/${ST.cid}/breaks/${b.id}`, {status: 'done', doneAt: Date.now()});
    J = {courseId: b.courseId}; if (ST.tab === 'judge') { ST.drawn = null; judge(); }
  }
}

// ---------- shared clock ----------
// Every device times runs against the server's clock (measured once per sign-in), so two judges' timers and the TV agree.
let OFFSET = 0;
const now = () => Date.now() + OFFSET;
let CLOCK_RTT = null, clockT = null;
async function syncClock() {
  clearTimeout(clockT); if (!user) return;
  if (J.runId) { clockT = setTimeout(syncClock, 60e3); return; }   // never shift the clock under a run in progress
  try {
    const {o, rtt} = await db.clockOffset(user.uid);
    // Only trust a quick round trip; a slow one can't place the server's time within a second.
    if (rtt != null && rtt < 1500 && Math.abs(o) < 6 * 3600e3) { OFFSET = o; CLOCK_RTT = rtt; blog(`clock synced: ${o}ms off the server (round trip ${rtt}ms)`); clockT = setTimeout(syncClock, 10 * 60e3); }
    else { blog(`clock sync skipped: round trip ${rtt}ms too slow`); clockT = setTimeout(syncClock, 20e3); }
  } catch (e) { clockT = setTimeout(syncClock, 30e3); }
}

// ---------- partner card check ----------
// During a two-judge run, ask the server for the partner's card every few seconds and whenever the screen comes back.
// The live feed should deliver it on its own, but on iPhone it can stall for a minute after the phone sleeps or switches apps.
let pfBusy = false;
async function partnerFetch(why) {
  if (pfBusy || !user || !ST.c || ST.tab !== 'judge' || !TWO() || !J.runId || document.hidden || !navigator.onLine) return;
  const run = curRun(); if (!run || (run.state !== 'running' && !J.finishing)) return;
  const p = partnerOf(run.courseId); if (!p?.uid) return;
  pfBusy = true;
  try {
    const id = `${run.id}_${p.uid}`, got = await db.fresh(`contests/${ST.cid}/cards/${id}`), have = cardOf(run.id, p.uid);
    if (got && (!have || (got.ts || 0) > (have.ts || 0))) {
      blog(`partner card fetched (${why}): live feed was ${have ? Math.round(((got.ts || 0) - (have.ts || 0)) / 100) / 10 + 's' : 'a whole card'} behind`);
      ST.cards = [...(ST.cards || []).filter(c => c.id !== id), got];
      if (J.finishing) { ST.drawn = null; judge(); } else paintPartner();
    }
  } catch (e) {} finally { pfBusy = false; }
}
setInterval(() => partnerFetch('timer'), 3000);
// "Nobody is ready" can end just because time passes (the next driver has had their rest), so look again every few seconds.
setInterval(() => { if (ST.c && ST.tab === 'judge' && !document.hidden && !J.runId && document.querySelector('#tabbody .course') && !document.querySelector('#tabbody .course button')) draw('judge'); }, 5000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) partnerFetch('screen back'); });
addEventListener('online', () => partnerFetch('back online'));

// ---------- what the app was doing, for bug reports (ids and counts only, no names) ----------
function diagState() {
  const c = ST.c, co = J.courseId, run = co ? (ST.runs || []).find(r => r.courseId === co && (r.state === 'running' || r.state === 'called')) || (ST.runs || []).find(r => r.id === J.runId) : null;
  const s = co ? seatDoc(co) : {}, pt = co ? partnerOf(co) : null, card = x => x && {counts: x.counts, timedOut: x.timedOut, pointOut: x.pointOut, confirmed: x.confirmed, atFinish: !!x.atFinish, timeMs: x.timeMs ?? null, ageSec: x.ts ? Math.round((Date.now() - x.ts) / 100) / 10 : null};
  const role = !user ? 'visitor' : user.admin ? 'admin' : c && TEAM() ? roleOf(ST.c) : co && mySeat(co) ? 'judge (' + mySeat(co) + ' seat)' : (ST.unlocked || []).some(j => j.id === user.uid) ? 'standby judge' : 'signed-in';
  return {role, contest: ST.cid || null, tab: ST.tab || null, drawn: ST.drawn || null, twoJudge: c ? TWO() : null,
    course: co || null, seats: co ? {lead: s.lead?.uid ? (s.lead.uid === user?.uid ? 'me' : 'someone') : 'empty', second: s.second?.uid ? (s.second.uid === user?.uid ? 'me' : 'someone') : 'empty'} : null,
    run: run ? {id: run.id.slice(-6), state: run.state, startsInMs: run.startedAt ? run.startedAt - now() : null, stoppedMs: run.stoppedMs ?? null, pausedAt: run.pausedAt || null, pausedMs: run.pausedMs || 0} : null,
    judgeScreen: {runId: J.runId ? J.runId.slice(-6) : null, counts: J.counts || null, finishing: !!J.finishing, signing: !!J.signing, finalizing: !!J.finalizing, timedOut: !!J.timedOut, pointOut: !!J.pointOut, timeMs: J.timeMs ?? null},
    myCard: run && user ? card(cardOf(run.id, user.uid)) : null, partnerCard: run && pt?.uid ? card(cardOf(run.id, pt.uid)) : null,
    sync: {unsavedWrites: db.pending?.() ?? null, online: navigator.onLine, clockOffsetMs: Math.round(OFFSET), clockRoundTripMs: CLOCK_RTT, countdownActive: !!CD?.t},
    sound: audioState() || 'not started', wakeLock: !!wl, page: document.hidden ? 'background' : 'visible'};
}

// ---------- two-judge scoring ----------
const TWO = () => Number(ST.c?.judgesPerRun) === 2;
const seatDoc = co => (ST.seats || []).find(s => s.id === co) || {};
const mySeat = co => { const s = seatDoc(co); return s.lead?.uid && s.lead.uid === user?.uid ? 'lead' : s.second?.uid && s.second.uid === user?.uid ? 'second' : null; };
const partnerOf = co => { const s = seatDoc(co), m = mySeat(co); return m === 'lead' ? s.second : m === 'second' ? s.lead : null; };
// A card belongs to one start of the run (card.runAt = that start). A phone with no signal while the run was voided and started again
// sends its old card once it's back: that one doesn't count.
const thisStart = (card, run) => !card?.runAt || !run?.startedAt || card.runAt === run.startedAt;
const cardOf = (rid, uid) => { const c = uid ? (ST.cards || []).find(c => c.id === `${rid}_${uid}`) : null; return c && thisStart(c, (ST.runs || []).find(r => r.id === rid)) ? c : null; };
// The judge's own chosen name (My garage, else their registration), never just the Google account's name.
const jName = () => chosenName({profile: HELLO.uid === user?.uid ? HELLO : null, entry: ST.mine || ID().entryOf(user?.uid), authName: user?.name});
const leadFirst = co => String(seatDoc(co).lead?.name || 'the lead judge').trim().split(/\s+/)[0];
const canRunClock = co => TWO() ? mySeat(co) === 'lead' : !!mySeat(co);
// Who owns a running clock (stop, pause, resume): the lead judge, or any judge when one judge scores alone. Same test as Stop.
const clockLead = co => !TWO() || mySeat(co) === 'lead';
// "2 time outs (1:05.0)" for a score or run that was paused, '' if it never was.
const pauseTxt = x => { const n = x?.pauses ?? x?.pauseLog?.length ?? 0; return n ? `${n} time out${n > 1 ? 's' : ''} (${fmtTime(Number(x.pausedMs) || 0)})` : ''; };
// Touches and bonuses that came from the gates themselves. The card's own rows are for the rest: with the bonus gates listed under
// Courses the touch row isn't needed; without them it's for bonus gates, which have no number.
const isTouch = b => b === touchButton(ST.c.scoreButtons)?.id, isBonus = b => b === bonusButton(ST.c.scoreButtons)?.id, gateTouches = b => J.gates == null ? 0 : isTouch(b) ? tally(J.gates).touched : isBonus(b) ? tally(J.gates).made : 0;
const hasStops = () => J.gates != null && stops(J.gates).length > 0, touchRow = () => !!bonusButton(ST.c.scoreButtons) && !hasStops();
const seatsFull = co => { const s = seatDoc(co); return !!(s.lead?.uid && s.second?.uid); };
// The gates as they stood when this judge finished, kept beside atFinish. keep = don't replace what's already saved.
const atGates = keep => { if (J.gates == null) return {}; if (!keep || !J.atGates) J.atGates = J.gates; return {atGates: J.atGates}; };
// fin = the course run is over (the driver crossed the finish), after = the bonus obstacles after it (lib/finish.js). Only saved for
// runs scored by gates and contests with those obstacles.
const runFields = () => { const g = J.gates != null, a = J.after != null || !!bonusAfter(ST.c); return {...(g ? {gates: J.gates} : {}), ...(g || a ? {fin: !!J.fin} : {}), ...(a ? {after: J.after || ''} : {})}; };
function cardSave(run, extra = {}, _now = false) {
  if (!run || !mySeat(run.courseId)) return;
  const id = `${run.id}_${user.uid}`, card = {runId: run.id, uid: user.uid, name: jName(), seat: mySeat(run.courseId), runAt: run.startedAt || null, counts: {...(J.blank ? Object.fromEntries((ST.c.scoreButtons || []).map(b => [b.id, 0])) : {}), ...J.counts}, ...(J.blank ? {atFinish: null, atGates: null, timeMs: null, sig: null} : {}), ...runFields(), taps: (J.taps || []).slice(-300), timedOut: !!J.timedOut, pointOut: !!J.pointOut, ts: Date.now(), confirmed: false, ...extra};
  J.blank = false; keepCard(id, card);
  // Written on every tap, not delayed: a background or locked phone may never run a delayed save.
  return db.set(`contests/${ST.cid}/cards/${id}`, card);
}
async function takeSeat(co, seat, force = false) {
  const s = seatDoc(co); if (!force && s[seat]?.uid && s[seat].uid !== user.uid) return toast('That seat was just taken.');
  const rv = barAtLine(co); if (rv) { toast(`${barReason(myBar(rv), rv)} Take the seat after it.`); return false; }
  jPick = null;
  for (const d of ST.seats || []) for (const k of ['lead', 'second']) if (d[k]?.uid === user.uid && !(d.id === co && k === seat)) await db.set(`contests/${ST.cid}/seats/${d.id}`, {[k]: null});
  await db.set(`contests/${ST.cid}/seats/${co}`, {[seat]: {uid: user.uid, name: jName(), cant: []}});
}
function seatBar(co) {
  const s = seatDoc(co), m = mySeat(co), nm = x => x?.uid ? esc(x.name) + (x.uid === user.uid ? ' (you)' : '') : '<span class="muted">open</span>';
  const br = myBreak();
  return `<div class="seatbar">${TWO() ? `<span><b>Lead:</b> ${nm(s.lead)}</span><span><b>Second:</b> ${nm(s.second)}</span>` : `<span><b>Judge:</b> ${nm(s.lead)}</span>`}
  ${m ? (br ? '' : '<button class="btn sm" data-a="brkreq">Request a break</button>') + '<button class="btn sm" data-a="unseat">Leave seat</button>' : ST.judgeDoc ? (ST.judgeDoc.off ? '<span class="pill w">Off duty</span><button class="btn sm" data-a="duty" data-v="on">Back on duty</button>' : '<button class="btn sm" data-a="duty" data-v="off">Go off duty</button>') : ''}</div>` + ((ST.c.courses || []).find(x => x.id === co)?.map ? `<details class="card cmapj" ${ST.cmapOpen ? 'open' : ''}><summary><b>Course map</b> <span class="sub">${esc(gateCountText(ST.c.courses.find(x => x.id === co).map))}</span></summary>${courseMapSVG(ST.c.courses.find(x => x.id === co).map)}</details>` : '');
}
function seatPicker(co, head) {
  if (!TWO()) { const s = seatDoc(co);
    paint($('#tabbody'), head + standbyNote() + `<div class="course"><h3>Judge this course</h3>${s.lead?.uid ? `<p class="note">${esc(s.lead.name)} is judging this course.</p>` : `<button class="btn pri big" data-a="seat" data-s="lead">Take this course</button><p class="sub">Puts you on duty here, so you get relief alerts and can call for a break.</p>`}</div>`); return; }
  const s = seatDoc(co), btn = (k, l, d) => s[k]?.uid ? `<button class="btn big" disabled>${l}: ${esc(s[k].name)}</button>` : `<button class="btn pri big" data-a="seat" data-s="${k}">Take the ${l.toLowerCase()} seat</button><p class="sub">${d}</p>`;
  paint($('#tabbody'), head + standbyNote() + `<div class="course"><h3>Pick your seat</h3><p class="sub">This course uses two judges. Both keep their own scorecard and must agree before a score is final.</p>
  ${btn('lead', 'Lead judge', 'Starts the run and stops the official clock.')}${btn('second', 'Second judge', 'Scores alongside the lead and checks their numbers.')}
  ${s.lead?.uid && s.second?.uid ? '<p class="note">Both seats are taken. An organizer can clear them in Run control.</p>' : ''}</div>`);
}
function paintPartner() {
  const run = curRun(); if (!run || !TWO()) return;
  if (J.gates != null) { const w = partnerOf(run.courseId); paintGatePartner(J, w, cardOf(run.id, w?.uid)); }
  const p = partnerOf(run.courseId), pc = cardOf(run.id, p?.uid) || (p?.uid ? {counts: {}, timedOut: false} : null), btns = ST.c.scoreButtons || [], cmp = compareCards(btns, {counts: J.counts, timedOut: J.timedOut}, pc);
  if (J.gates != null) ownTouches(cmp.lines, btns, J.gates, pc?.gates);
  cmp.lines.forEach(l => { const el = $('#pn_' + l.id); if (!el) return; el.className = 'pc ' + (l.partner === null ? '' : l.match ? 'ok' : 'bad');
    el.textContent = l.partner === null ? (p?.uid ? `${p.name}: waiting` : 'No partner yet') : `${p.name}: ${l.partner} ${l.match ? '\u2713' : '\u26a0'}`; });
}
// Where two judges' counts split: each judge's taps on a button, with the times; taps the other judge has no match
// for within 5 seconds are marked, since that's usually the one to talk about.
function splitHTML(bid, mine, theirs, pname) {
  const tp = list => (list || []).filter(x => x.b === bid && x.t != null), a = tp(mine), b = tp(theirs);
  if (!a.length && !b.length) return '';
  const net = list => { const out = []; list.forEach(x => { if (x.d > 0) out.push({...x}); else { const i = out.length - 1; if (i >= 0) out.splice(i, 1); } }); return out; };   // a minus undoes the latest plus
  const A = net(a), B = net(b), used = new Set();
  A.forEach(x => { const j = B.findIndex((y, k) => !used.has(k) && Math.abs(y.t - x.t) <= 5000); if (j >= 0) { used.add(j); x.m = true; B[j].m = true; } });
  const fmt = l => l.map(x => `<span class="${x.m ? '' : 'odd'}">${fmtTime(x.t).replace(/\.\d$/, '')}</span>`).join(' ') || '<span class="muted">none</span>';
  return `<div class="splitrow"><div><span class="sub">You:</span> ${fmt(A)}</div><div><span class="sub">${esc(pname)}:</span> ${fmt(B)}</div></div>`;
}
function compareView(run, head) {
  if (J.finalizing === run.id) { paint($('#tabbody'), head + '<div class="course"><p class="note">Saving the score\u2026</p></div>'); return; }
  { const s = seatDoc(run.courseId), btns = ST.c.scoreButtons || [], L = cardOf(run.id, s.lead?.uid), S2 = cardOf(run.id, s.second?.uid);
    if (canFinalize(btns, L, S2)) {
      if (mySeat(run.courseId) === 'lead') return signView(run, head, {counts: L.counts, timedOut: L.timedOut, timeMs: L.timeMs, pointOut: L.pointOut || S2.pointOut, gates: L.gates});
      paint($('#tabbody'), head + `<div class="course"><div class="now">${esc(run.display)}</div><p class="note">Both cards match. The driver now signs on <b>${esc(s.lead.name)}</b>\u2019s screen to finish the run.</p><button class="btn" data-a="junconf">Change my numbers</button></div>`); return;
    } }
  const c = ST.c, btns = c.scoreButtons || [], seat = mySeat(run.courseId), p = partnerOf(run.courseId), pc = cardOf(run.id, p?.uid) || (p?.uid ? {counts: {}, timedOut: false} : null), mine = cardOf(run.id, user.uid);
  const lead = cardOf(run.id, seatDoc(run.courseId).lead?.uid), tLead = seat === 'lead' ? J.timeMs : lead?.timeMs;
  const byGate = J.gates != null, cmp = compareCards(btns, {counts: J.counts, timedOut: J.timedOut, gates: J.gates}, pc), inGates = l => byGate && isGateButton(btns, l) && !(isTouch(l.id) && (l.mine || l.partner || touchRow())), sigNow = cardSig(btns, J.counts, J.timedOut, J.gates);
  if (byGate) ownTouches(cmp.lines, btns, J.gates, pc?.gates);
  const iConf = !!(mine?.confirmed && mine.sig === sigNow), pConf = !!(pc?.confirmed && pc.sig === cardSig(btns, pc.counts, pc.timedOut, pc.gates));
  const total = calcTotal({...rulesOf(), buttons: btns, counts: J.counts, timedOut: J.timedOut, pointOut: !!J.pointOut}).total, diff = cmp.lines.filter(l => l.match === false && !inGates(l)).length + (byGate && pc ? gateDiffs(J.gates, pc.gates).length + stopDiffs(J.gates, pc.gates).length : 0) + (cmp.timedOut.match === false ? 1 : 0);
  const mark = m => m === null ? '<span class="muted">\u2026</span>' : m ? '<span class="okm">\u2713</span>' : '<span class="badm">\u26a0</span>';
  const status = !pc ? 'Your partner left their seat.' : byGate && !pc.gates && pc.uid ? `${esc(p.name)}\u2019s phone isn\u2019t showing the gates. Ask them to reload the app, then mark the gates on their card.` : !pc.atFinish && !pc.confirmed && diff ? `${esc(p.name)} is still scoring. Their counts so far are shown.` : diff ? `<b>${diff} line${diff > 1 ? 's differ' : ' differs'}.</b> Talk it over and fix your own card until everything matches.` : 'Your cards match.';
  paint($('#tabbody'), head + seatBar(run.courseId) + `<div class="course"><div class="now">${esc(run.display)}</div><div class="sub">${esc((c.classes.find(k => k.id === run.classId) || {}).name || '')}</div>
  ${J.pointOut ? `<div class="note out"><b>POINT OUT</b> at ${c.pointOut} points on your card.</div>` : ''}
  <h2>Compare cards</h2><div class="cmp"><div class="cmph"><span></span><span>You</span><span>${esc(p?.name || 'Partner')}</span><span></span></div>
  ${byGate ? gateCompareHTML(J.gates, pc, iConf, p?.name || 'Partner') : ''}${cmp.lines.filter(l => !inGates(l) && !spareSkip(l, J.gates)).map(l => (l.match === false && pc ? '<div class="splitwrap">' : '') + `<div class="cmpr ${l.match === false ? 'bad' : ''}"><span>${esc(l.label)}</span><span class="step"><button data-a="cm" data-b="${l.id}" ${iConf ? 'disabled' : ''}>\u2212</button><b>${l.mine}</b><button data-a="cp" data-b="${l.id}" ${iConf ? 'disabled' : ''}>+</button></span><b>${l.partner ?? '\u2014'}</b>${mark(l.match)}</div>` + (l.match === false && pc ? splitHTML(l.id, J.taps, pc.taps, p?.name || 'Partner') + '</div>' : '')).join('')}
  <div class="cmpr ${cmp.timedOut.match === false ? 'bad' : ''}"><span>Ran out of time (${toLabel(c)})</span><span><input type="checkbox" data-a="jto" ${J.timedOut ? 'checked' : ''} ${iConf ? 'disabled' : ''} aria-label="Ran out of time"></span><b>${cmp.timedOut.partner === null ? '\u2014' : cmp.timedOut.partner ? 'Yes' : 'No'}</b>${mark(cmp.timedOut.match)}</div></div>
  <div class="row" style="justify-content:space-between;margin-top:10px"><span>Official time <span class="sub">(lead judge)</span></span><b>${tLead != null ? fmtTime(tLead) : '<span class="muted">waiting for the lead to stop the clock</span>'}</b></div>${pauseTxt(run) ? `<div class="sub" style="text-align:right">Clock paused: ${pauseTxt(run)}</div>` : ''}
  <div class="row" style="justify-content:space-between"><b>Total</b><b class="now">${total}</b></div>
  <p class="cmpst">${status}</p>
  ${iConf ? `<div class="note">You confirmed. ${pConf ? 'Saving\u2026' : `Waiting for ${esc(p?.name || 'your partner')} to confirm\u2026`}</div><button class="btn" data-a="junconf">Change my numbers</button>`
    : `<button class="btn ok big" data-a="jconf" ${cmp.allMatch && tLead != null ? '' : 'disabled'}>Confirm score</button>${seat === 'lead' && tLead == null ? '' : ''}<p>${J.pointOut ? '<button class="btn" data-a="jundo">Undo last tap</button> ' : ''}<button class="btn" data-a="jback">Back to scoring</button></p>`}</div>`);
}
// ---------- driver signature ----------
// Shown on the lead judge's screen (or the only judge's) once the score is agreed. Drivers who registered as additional
// drivers 13 and under have a parent or guardian sign instead, so no child's signature is collected.
function signView(run, head, sc) {
  const c = ST.c, btns = c.scoreButtons || [], t = calcTotal({...rulesOf(), buttons: btns, counts: sc.counts, timedOut: sc.timedOut, pointOut: !!sc.pointOut}), guardian = run.kid != null && run.kid !== '';
  if (J.signing === run.id && $('#sigpad')) return;
  J.signing = run.id; ST.drawn = 'judge';
  $('#tabbody').innerHTML = head + `<div class="course sign"><div class="sub">${esc((c.classes.find(k => k.id === run.classId) || {}).name || '')}</div><div class="now">${esc(run.display)}</div>
  <div class="sumbox">${sc.gates ? `<div><span>${esc(gateLine(sc.gates))}</span></div>` : ''}${btns.filter(b => !spareSkip(b, sc.gates)).map(b => `<div><span>${esc(b.label)}</span><b>${sc.counts?.[b.id] || 0}</b></div>`).join('')}${sc.timedOut ? `<div><span>Ran out of time</span><b>+${c.timePenalty || 0}</b></div>` : ''}${sc.pointOut ? '<div><span>Point out</span><b>yes</b></div>' : ''}
  <div class="tot"><span>Total</span><b>${t.total} pt${t.total === 1 ? "" : "s"}</b></div><div><span>Time</span><b>${fmtTime(sc.timeMs)}</b></div></div>
  <h2>${guardian ? 'Parent or guardian, please sign' : 'Driver, please sign'}</h2><p class="sub">${guardian ? 'Signing for this young driver confirms' : 'Signing confirms'} you have seen this score.</p>
  <div class="padwrap"><canvas id="sigpad" aria-label="Signature pad: sign with your finger"></canvas><span class="padline">Sign here</span></div>
  <div class="row"><button class="btn" data-a="sigclear">Clear</button><button class="btn ok big grow" data-a="sigdone" disabled>Done: submit score</button></div>
  <p class="row" style="justify-content:space-between;margin-top:18px"><button class="btn sm" data-a="sigback">Back</button><button class="btn sm warn" data-a="signone">Driver can\u2019t sign</button></p></div>`;
  sigPad($('#sigpad'));
}
function sigPad(cv) {
  const dpr = Math.max(1, devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight; cv.width = w * dpr; cv.height = h * dpr;
  const x = cv.getContext('2d'); x.scale(dpr, dpr); x.lineWidth = 3; x.lineCap = x.lineJoin = 'round'; x.strokeStyle = '#111';
  let down = false, last = null; J.sigInk = 0;
  const pt = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  cv.onpointerdown = e => { e.preventDefault(); cv.setPointerCapture(e.pointerId); down = true; last = pt(e); x.beginPath(); x.arc(last[0], last[1], 1.4, 0, 7); x.fill(); };
  cv.onpointermove = e => { if (!down) return; const p = pt(e); x.beginPath(); x.moveTo(...last); x.lineTo(...p); x.stroke(); J.sigInk += Math.hypot(p[0] - last[0], p[1] - last[1]); last = p;
    const d = $('[data-a=sigdone]'); if (d && J.sigInk > 40) d.disabled = false; };
  cv.onpointerup = cv.onpointercancel = () => { down = false; };
}
function sigImage() {   // small, white-background PNG so it stays light to store
  const cv = $('#sigpad'), out = document.createElement('canvas'), w = 420, h = Math.round(420 * cv.height / cv.width);
  out.width = w; out.height = h; const x = out.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(cv, 0, 0, w, h); return out.toDataURL('image/png');
}
// The final score and the run being done are saved together. Closing the app between the two left a finished run on the
// course for good, because a judge can't change a score once it's final.
const saveFinal = (rid, score, wait) => db.batch([{path: `contests/${ST.cid}/scores/${rid}`, [wait ? 'set' : 'fields']: score}, {path: `contests/${ST.cid}/runs/${rid}`, update: {state: 'done', finishedAt: Date.now()}}], wait);
async function finishSigned(signed) {
  const run = curRun(); if (!run) return;
  const sign = signed ? {signed: true, signer: run.kid != null && run.kid !== '' ? 'guardian' : 'driver'} : {signed: false, signer: ''};
  if (signed) await db.setQuiet(`contests/${ST.cid}/sigs/${run.id}`, {runId: run.id, img: sigImage(), signer: sign.signer, by: user.uid, ts: Date.now()}, false);
  J.signing = null;
  if (TWO()) { await tryFinalize(run, sign); judge(); return; }
  clearTimeout(wt); await saveFinal(run.id, {...scoreDoc(run, 'final'), ...sign}); audit(run.id, 'final', null, scoreDoc(run, 'final')); submitChime(); J = {courseId: J.courseId}; judge();
}
async function tryFinalize(run, sign = {}) {
  if (!run || !TWO() || run.state === 'done' || J.finalizing === run.id) return;
  const s = seatDoc(run.courseId), btns = ST.c.scoreButtons || [], L = cardOf(run.id, s.lead?.uid), S2 = cardOf(run.id, s.second?.uid);
  if (!canFinalize(btns, L, S2) || ST.scores.find(x => x.id === run.id)?.status === 'final') return;
  J.finalizing = run.id;
  const t = calcTotal({...rulesOf(), buttons: btns, counts: L.counts, timedOut: L.timedOut, pointOut: !!(L.pointOut || S2.pointOut)});
  const disagreed = cardSig(btns, L.atFinish || L.counts, L.timedOut, L.atGates || L.gates) !== cardSig(btns, S2.atFinish || S2.counts, S2.timedOut, S2.atGates || S2.gates);
  const jd = x => ({seat: x.seat, uid: x.uid, name: x.name, atFinish: x.atFinish || x.counts});
  await saveFinal(run.id, {runId: run.id, classId: run.classId, courseId: run.courseId, display: run.display, carNumber: run.carNumber || '', counts: L.counts, ...(L.gates ? {gates: L.gates} : {}), marks: runMarks(L.counts, L.taps, S2.taps), base: t.base, penalty: t.penalty, total: t.total,
    timedOut: !!L.timedOut, pointOut: !!(L.pointOut || S2.pointOut), timeMs: L.timeMs, pauses: (run.pauseLog || []).length, pausedMs: Number(run.pausedMs) || 0, status: 'final', twoJudge: true, disagreed, judges: [jd(L), jd(S2)], judgeUid: L.uid, judgeName: `${L.name} & ${S2.name}`, ts: Date.now(), ...sign}, 'quiet');
  audit(run.id, 'final', null, {total: t.total, timeMs: L.timeMs, counts: L.counts, timedOut: !!L.timedOut, pointOut: !!(L.pointOut || S2.pointOut), status: 'final', display: run.display, classId: run.classId});
}
// The app reopened in the middle of a run: Firestore's saved copy of the judge's card can be missing the last taps, and
// scoring on from it would save over them. So every save also leaves a copy in localStorage (written at once, even as
// the app is closing), and the newest of that copy, the server's (4 s at most) and the live feed's is used.
const keptCard = () => { try { return JSON.parse(localStorage.getItem('sb_card') || '{}'); } catch (e) { return {}; } };
const keepCard = (id, d) => { try { const k = keptCard(), key = ST.cid + '/' + id; localStorage.setItem('sb_card', JSON.stringify({key, d: {...(k.key === key ? k.d : {}), ...d}})); } catch (e) {} };
let back = {};
function cardBack(run, two) {
  if (back.st === ST && back.id === run.id) return back.ok;
  const me = back = {st: ST, id: run.id, ok: true}, list = two ? 'cards' : 'scores', id = two ? `${run.id}_${user.uid}` : run.id;
  if (CD.saw === run.id && (two ? ST.cards : ST.loaded.scores)) return true;   // this screen was here for the start
  me.ok = false;
  const go = got => {
    if (me.ok) return; me.ok = true; if (back !== me || ST !== me.st) return;
    const k = keptCard(), at = x => x?.ts || 0, have = (ST[list] || []).find(x => x.id === id), best = [got, k.key === `${ST.cid}/${id}` && at(k.d) + OFFSET > run.startedAt && {id, ...k.d}].filter(x => thisStart(x, run)).reduce((a, b) => (at(b) > at(a) ? b : a), have);
    if (best && best !== have) ST[list] = [...(ST[list] || []).filter(x => x.id !== id), best];
    if (ST.tab === 'judge') { ST.drawn = null; judge(); }
  };
  db.fresh(`contests/${ST.cid}/${list}/${id}`).then(go, () => go()); setTimeout(go, 4000);
  return false;
}
function judge() {
  const c = ST.c, body = $('#tabbody'); clearInterval(tmr); body.classList.add('judgev');
  if (!(STAFF() || ST.judgeDoc)) {
    paint(body, `<div class="card"><h3>Judge sign-in</h3><p class="sub">Enter the judge PIN from the event organizer.</p><div class="row"><input type="text" id="pinin" inputmode="numeric" autocomplete="off" class="grow" placeholder="PIN"><button class="btn pri" data-a="pin">Unlock</button></div><div id="pinmsg" class="note" hidden></div></div>`); return;
  }
  const courses = c.courses || [];
  { const want = jPick || dutyCourse(user.uid); if (want && courses.find(x => x.id === want) && want !== J.courseId && !J.runId) J = {courseId: want}; }
  if (!courses.find(x => x.id === J.courseId)) J.courseId = courses[0]?.id;
  const {q} = queueNow(), o = q.courses[J.courseId] || {onDeck: []}, run = o.running || o.called, cls = id => (c.classes.find(k => k.id === id) || {}).name || '';
  const dc = dutyCourse(user.uid), pend = db.pending();
  const sync = !navigator.onLine ? '<span class="sync off">Offline: saving on this phone</span>' : pend ? `<span class="sync busy">Saving ${pend}\u2026</span>` : '<span class="sync ok">\u2713 Synced</span>';
  let head = `<div class="syncrow" id="syncrow">${sync}</div><div class="tabs">${courses.map(co => `<button class="tab ${co.id === J.courseId ? 'on' : ''}" data-a="jc" data-c="${co.id}">${esc(co.name)}${co.id === dc ? ' \u2022' : ''}</button>`).join('')}</div>`
    + (dc && dc !== J.courseId ? `<p class="note">You\u2019re assigned to <b>${esc(courses.find(x => x.id === dc)?.name || '')}</b>. <button class="btn sm" data-a="jc" data-c="${dc}">Go there</button></p>` : '') + breakNote();
  if (!run && !J.runId) head += `<div class="row jtools"><a class="btn sm" href="#/c/${ST.cid}/check">Device check</a><a class="btn sm" href="#/c/${ST.cid}/practice">Practice run</a></div>`;
  const two = TWO();
  if (J.finishing && J.runId) { const prev = ST.runs.find(r => r.id === J.runId); if (prev?.state === 'done') { submitChime(); J = {courseId: J.courseId}; } }
  if (!mySeat(J.courseId)) return seatPicker(J.courseId, head);
  if (!run || run.state === 'called') head += seatBar(J.courseId);
  if (two) {
    if (!seatsFull(J.courseId) && (!run || run.state === 'called')) { paint(body, head + `<div class="course"><p class="note">Waiting for a second judge to take a seat on this course. Runs can\u2019t start until both seats are filled.</p></div>`); return; }
  }
  if (!run) {
    const nx = o.onDeck[0], bar = nx && barredSeat(nx, seatDoc(J.courseId), two);
    paint(body, head + `<div class="course"><div class="muted">No one is at the line.</div>${bar ? `<p class="note">${esc(barMsg(bar, nx))}</p>` : ''}${nx ? `<p>Next up: <b>${esc(nx.display)}</b> <span class="sub">${esc(cls(nx.classId))}</span></p>${waitStart() || `<button class="btn pri big" data-a="st" data-j="1" data-r="${nx.id}" data-v="called">Call ${esc(nx.display)}</button>`}` : '<p class="muted">Nobody is ready. Check-in and tech must be done first.</p>'}</div>`); return;
  }
  if (run.state === 'called') {
    // Voided on the other judge's screen: this one starts over too. Holding on to the old card, it took the restart for the run
    // it was already scoring and stayed on "At the line".
    if (J.runId) J = {courseId: J.courseId};
    const bar = barredSeat(run, seatDoc(run.courseId), two);
    paint(body, head + `<div class="course"><div class="sub">At the line</div><div class="now">${esc(run.display)}</div><div class="sub">${esc(cls(run.classId))}</div>${bar ? `<p class="note">${esc(barMsg(bar, run))}</p>` : ''}${answerHTML(run)}${canRunClock(run.courseId) ? `<p>${bar ? '' : `<button class="btn ok big" data-a="jstart" data-r="${run.id}">Start run and timer</button> `}<button class="btn warn" data-a="st" data-j="1" data-r="${run.id}" data-v="back">No-show</button></p>` : bar ? '' : `<p class="note">Waiting on ${esc(leadFirst(run.courseId))} to start the run. Your screen will count down with theirs.</p>`}</div>`); return;
  }
  if (run.state === 'running' && run.startedAt > now()) { J = {courseId: J.courseId}; return countdownView(run, head); }
  if (CD.t) { clearInterval(CD.t); CD = {saw: run.id}; }
  // Voided and started again while this phone had no signal, so it never saw the driver back at the line: the old marks don't count.
  if (J.runId === run.id && J.runAt !== run.startedAt) { J = {courseId: J.courseId}; toast('This run was voided and started again, so your card starts over.'); }
  if (J.runId !== run.id && !cardBack(run, two)) { paint(body, head + '<div class="course"><p class="note">Getting your scorecard\u2026</p></div>'); return; }
  if (J.runId !== run.id) { const ex = ST.scores.find(s => s.id === run.id), mc = two && cardOf(run.id, user.uid);
    J = mc ? {courseId: J.courseId, runId: run.id, counts: {...mc.counts}, taps: [...(mc.taps || [])], timedOut: !!mc.timedOut, pointOut: !!mc.pointOut, timeMs: mc.timeMs ?? null, finishing: !!mc.atFinish, atGates: mc.atGates || null}
      : {courseId: J.courseId, runId: run.id, counts: ex?.status === 'live' && !two ? {...ex.counts} : {}, taps: ex?.status === 'live' && !two ? (ex.marks || []).map(m => ({...m, d: 1})) : [], timedOut: !two && !!(ex?.timedOut), finishing: false};
    J.runAt = run.startedAt; J.blank = !mc;   // blank: the first save clears what an old card of this run left behind
    const was = mc || (!two && ex?.status === 'live' ? ex : null); startGates(run, was);
    if (was?.fin && bonusAfter(c)) { J.fin = true; J.after = fitAfter(was.after, bonusAfter(c)); J.timeMs = was.timeMs ?? null; } }
  if (two && J.finishing) return compareView(run, head);
  if (!two && J.finishing && J.signing === run.id) return signView(run, head, {counts: J.counts, timedOut: J.timedOut, timeMs: J.timeMs, pointOut: J.pointOut, gates: J.gates});
  const limit = (c.timeLimitSec || 180) * 1000;
  const tot = () => calcTotal({...rulesOf(), buttons: c.scoreButtons || [], counts: J.counts, timedOut: J.timedOut, pointOut: !!J.pointOut});
  if (J.finishing) {
    const t = tot();
    paint(body, head + `<div class="course"><div class="now">${esc(run.display)}</div><div class="sub">${esc(cls(run.classId))}</div>
    ${J.pointOut ? `<div class="note out"><b>POINT OUT</b> at ${ST.c.pointOut} penalty points. The run is stopped${ST.c.dnfScore != null && ST.c.dnfScore !== '' ? ` and scored as a DNF: ${ST.c.dnfScore} plus gate progress` : ''}.</div>` : ''}<h2>Confirm score</h2>${J.gates ? `<p>${esc(gateLine(J.gates))}</p>` : ''}${(c.scoreButtons || []).filter(b => !spareSkip(b, J.gates)).map(b => `<div class="row" style="justify-content:space-between"><span>${esc(b.label)} × ${J.counts[b.id] || 0}</span><b>${(J.counts[b.id] || 0) * b.pts}</b></div>`).join('')}
    <label class="f jto"><input type="checkbox" data-a="jto" ${J.timedOut ? 'checked' : ''}> Did not finish in time (${toLabel(c)})</label>
    <div class="row" style="justify-content:space-between"><b>Total</b><b class="now">${t.total}</b></div><div class="sub">Time ${fmtTime(J.timeMs)}${pauseTxt(run) ? ` \u00b7 clock paused: ${pauseTxt(run)}` : ''}</div>
    <p><button class="btn ok big" data-a="jsubmit">Next: driver signs</button> ${J.pointOut ? '<button class="btn" data-a="jundo">Undo last tap</button>' : '<button class="btn" data-a="jback">Back</button>'}</p></div>`); return;
  }
  // The live scorecard fills the phone screen with nothing to scroll: the page header and tabs step aside (Menu brings
  // them back) and the scoring rows share whatever height is left, however many buttons the ruleset has.
  const byGate = J.gates != null, btns = (c.scoreButtons || []).filter(b => !spareSkip(b, J.gates)).filter(b => !byGate || !isGateButton(c.scoreButtons, b) || (isTouch(b.id) && (touchRow() || J.counts[b.id] > gateTouches(b.id))));
  const nAfter = bonusAfter(c), stopTxt = () => J.fin ? (two ? 'Compare cards' : 'Review score') : byGate ? (two ? 'Stopped early: compare' : 'Stopped early') : esc(finishLabel({two, lead: clockLead(run.courseId), n: nAfter, timedOut: J.timedOut}));
  // Menu sits in the top left corner, on the sync line, well away from Pause.
  const menu = `<button class="btn sm jlmenu-b" data-a="jchrome" aria-pressed="${ST.jchrome ? 'true' : 'false'}">${ST.jchrome ? 'Hide menu' : 'Menu'}</button>`, top = head.replace(/^<div class="syncrow".*?<\/div>/, x => `<div class="jltop">${menu}${x}</div>`);
  if (J.fin && J.after) return bonusStep(run, top, cls(run.classId), tot().total);
  paint(body, top + `<div class="course jl ${byGate ? 'jlg ' : ''}${ST.jchrome ? 'jlmenu' : ''}" style="--n:${Math.max(1, btns.length)}"><div class="jlhead"><div class="jlwho"><div class="sub">${esc(cls(run.classId))}</div><div class="now">${esc(run.display)}</div></div>
  <div class="timer" id="tm">--:--</div><div class="jlbtns">${clockLead(run.courseId) ? `<button class="btn sm jlpause" id="pausebtn" data-a="jpause">Pause</button>` : ''}</div></div>
  <p class="note" id="stopnote" hidden>${nAfter ? 'The lead judge stopped the timer. When your card is right, tap Finish for the bonus.' : 'The lead judge stopped the clock. Finish your card, then compare.'}</p>
  <p class="note" id="pausenote" hidden>${clockLead(run.courseId) ? 'Clock paused for a time out. Taps still count. Tap Resume to restart it.' : `Clock paused by ${esc(leadFirst(run.courseId))} for a time out.`}</p>
  ${byGate ? gateBarHTML(J, clockLead(run.courseId), c.scoreButtons) : ''}<div class="jlrows">${btns.map(b => `<div class="jlrow"><div class="jllbl"><b>${esc(byGate && isTouch(b.id) ? BONUS_TOUCH : hasStops() && isBonus(b.id) ? OTHER_BONUS : b.label)}</b><div class="jlmeta"><span class="sub">${b.pts >= 0 ? '+' : ''}${b.pts} per tap</span>${two ? `<span class="pc" id="pn_${b.id}"></span>` : ''}</div></div><span class="step"><button class="jb" data-a="jm" data-b="${b.id}" aria-label="Remove one ${esc(b.label)}">−</button><b class="jln" id="n_${b.id}">${(J.counts[b.id] || 0) - gateTouches(b.id)}</b><button class="jb plus" data-a="jp" data-b="${b.id}" aria-label="Add one ${esc(b.label)}">+</button></span></div>`).join('')}</div>
  <div class="jlfoot"><div class="jlscore"><span>Score</span><b class="now" id="tot">${tot().total}</b></div><button class="btn ${byGate && !J.fin ? '' : 'pri'} big" id="stopbtn" data-a="jfinish">${stopTxt()}</button></div>
  <p class="jvoidrow">${myBreak() ? '' : '<button class="btn sm" data-a="brkreq">Request a break</button> '}<button class="btn sm warn" data-a="jvoid" data-r="${run.id}">Void / restart</button></p></div>`);
  if (byGate) showGate(J);
  const tick = () => {
    if (two) paintPartner();
    const live = ST.runs.find(r => r.id === run.id) || run, stopped = live.stoppedMs != null, paused = !stopped && !!live.pausedAt;
    const el = stopped ? live.stoppedMs : runElapsed(live, now()), rem = limit - el, s = Math.max(0, Math.ceil(rem / 1000)), tm = $('#tm'); if (!tm) return;
    { const n = $('#stopnote'); if (n) n.hidden = !stopped || !!J.fin; const pn = $('#pausenote'), pb = $('#pausebtn'); if (pn) pn.hidden = !paused;
      if (pb) { pb.hidden = stopped; pb.dataset.a = paused ? 'jresume' : 'jpause'; pb.textContent = paused ? 'Resume' : 'Pause'; pb.className = paused ? 'btn sm ok jlpause' : 'btn sm jlpause'; }
      // Every judge screen hears the pause and the resume, whoever pressed it (not on first draw).
      const pk = live.pausedAt || null; if (J.seenPause !== undefined && J.seenPause !== pk) (pk ? pauseSnd : resumeSnd)(); J.seenPause = pk; }
    if (stopped) { tm.textContent = fmtTime(live.stoppedMs); tm.style.color = 'var(--moss)'; return; }
    if (paused) { tm.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; tm.style.color = 'var(--acc)'; return; }
    if (J.lastS !== s) { J.lastS = s; if (rem > 0 && (s === 30 || s === 10)) doubleBeep(); else if (rem > 0 && s < 10 && s > 0) warnTick(); else if (rem <= 0 && !J.buzzed) { J.buzzed = true; buzzerEnd(); } }
    tm.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; tm.style.color = rem < 15000 ? 'var(--warn)' : '';
    if (rem <= 0 && !J.timedOut) { J.timedOut = true; $('#tot').textContent = tot().total; $('#stopbtn').innerHTML = stopTxt(); liveSave(run); }
  };
  tick(); tmr = setInterval(tick, 250);
}

// ---------- drag to reorder scoring buttons (setup) ----------
// Pointer events, so it works with a mouse, a trackpad and a finger. Arrow keys on a handle also move it.
function moveBtn(from, to) {
  const a = D.scoreButtons; if (to < 0 || to >= a.length || from === to) return;
  a.splice(to, 0, a.splice(from, 1)[0]); setup(); document.querySelector(`[data-grip="${to}"]`)?.focus();
}
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.id === 'scode') { e.preventDefault(); document.querySelector('[data-a=scode]')?.click(); return; } const g = e.target.closest?.('[data-grip]'); if (!g || !D) return;
  const i = Number(g.dataset.grip); if (e.key === 'ArrowUp') { e.preventDefault(); moveBtn(i, i - 1); } else if (e.key === 'ArrowDown') { e.preventDefault(); moveBtn(i, i + 1); } });
document.addEventListener('pointerdown', e => {
  const g = e.target.closest?.('[data-grip]'); if (!g || !D) return;
  e.preventDefault(); const box = $('#sbrows'), row = g.closest('.sbrow'), from = Number(row.dataset.i);
  row.classList.add('dragging'); document.body.classList.add('nosel');
  const mv = ev => { const rows = [...box.querySelectorAll('.sbrow:not(.dragging)')], after = rows.find(r => { const b = r.getBoundingClientRect(); return ev.clientY < b.top + b.height / 2; });
    box.insertBefore(row, after || null); };
  const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); row.classList.remove('dragging'); document.body.classList.remove('nosel');
    const to = [...box.querySelectorAll('.sbrow')].indexOf(row); if (to !== from) moveBtn(from, to); else setup(); };
  addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', up);
});

document.addEventListener('toggle', e => { const d = e.target; if (d.classList?.contains('drv')) ST.drvOpen = {...(ST.drvOpen || {}), [d.dataset.id]: d.open}; }, true);

// ---------- toast with optional undo ----------
let toastT = null;
function toast(msg, undo, ms = 7000) {
  let el = $('#toast'); if (!el) { el = document.createElement('div'); el.id = 'toast'; el.className = 'toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
  el.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button class="btn sm" id="toastundo">Undo</button>' : ''}<button class="tx" aria-label="Dismiss">\u2715</button>`;
  el.hidden = false; el.classList.add('show'); clearTimeout(toastT);
  const close = () => { el.classList.remove('show'); el.hidden = true; };
  el.querySelector('.tx').onclick = close;
  if (undo) el.querySelector('#toastundo').onclick = async () => { close(); try { await undo(); undoBloop(); toast('Undone.', null, 2500); } catch (e) { toast('Could not undo: ' + e.message); } };
  toastT = setTimeout(close, ms);
}
const snapSeat = co => { const {id, ...r} = seatDoc(co); return {lead: r.lead || null, second: r.second || null}; };
const strip = d => { const {id, ...rest} = d || {}; return rest; };
const snapDocs = paths => paths.map(p => { const id = p.split('/').pop(), col = p.split('/').slice(-2, -1)[0], d = (col === 'runs' ? ST.allRuns : col === 'scores' ? ST.scores : col === 'contacts' ? ST.contacts || [] : ST.entries).find(x => x.id === id); return [p, d ? strip(d) : null]; });
const restoreDocs = snap => Promise.all(snap.map(([p, d]) => d ? db.set(p, d, false) : db.del(p)));

// ---------- keep the screen on (judge and TV) ----------
let wl = null, wlWant = false;
async function wake(on) {
  wlWant = on;
  try { if (on && !wl && 'wakeLock' in navigator && document.visibilityState === 'visible') { wl = await navigator.wakeLock.request('screen'); wl.addEventListener('release', () => { wl = null; }); }
    else if (!on && wl) { const w = wl; wl = null; await w.release(); } } catch (e) {}
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible') return; if (wlWant) wake(true); if (ST.c && ST.tab === 'judge') { if (J.runId && !J.finishing) paintPartner(); else { ST.drawn = null; judge(); } } });

addEventListener('sb-sync', e => { const el = $('#syncrow'); if (!el) return; const n = e.detail;
  el.innerHTML = !navigator.onLine ? '<span class="sync off">Offline: saving on this phone</span>' : n ? `<span class="sync busy">Saving ${n}\u2026</span>` : '<span class="sync ok">\u2713 Synced</span>'; });
// ---------- connection banner ----------
function netBanner() {
  const n = $('#net'); if (!n) return;
  if (!navigator.onLine) { n.className = 'net off'; n.hidden = false; n.textContent = 'No signal. Keep going: scores and check-ins are saved on this device and will sync when you reconnect. Don\u2019t close this page.'; }
  else if (!n.hidden && n.classList.contains('off')) { n.className = 'net on'; n.textContent = 'Back online. Syncing your changes\u2026'; setTimeout(() => { if (navigator.onLine) n.hidden = true; }, 3500); }
}
addEventListener('online', netBanner); addEventListener('offline', netBanner);
// The browser's saved storage didn't answer, so the app opened without it (lib/store.js).
function stuckNote({signIn}) {
  blog('storage not answering' + (signIn ? ', sign-in too' : ''));
  const d = document.createElement('div'); d.id = 'stucknote'; d.className = 'net upd'; d.setAttribute('role', 'status');
  d.innerHTML = `This browser\u2019s saved data isn\u2019t answering, so the app opened without it.${signIn ? ' You may need to sign in again.' : ''} Changes made with no signal are lost if you close this page. Quitting the browser and opening it again may fix it. <button class="btn sm">OK</button>`;
  d.querySelector('button').onclick = () => d.remove(); document.body.prepend(d);
}
// ---------- new version check ----------
// A page left open keeps running the code it loaded. Every minute (and when the page comes back) ask for the current build;
// if it changed, show a reload banner. It never reloads by itself, so a run in progress is never lost.
async function checkVersion() {
  try {
    const t = await (await fetch('build.js?v=' + Date.now(), {cache: 'no-store'})).text(), m = /BUILD = '([^']+)'/.exec(t);
    if (!m || m[1] === BUILD || $('#upd')) return;
    blog('new version available: ' + m[1]);
    const d = document.createElement('div'); d.id = 'upd'; d.className = 'net upd'; d.setAttribute('role', 'status');
    d.innerHTML = 'A new version of Switchback is ready. <button class="btn sm" data-a="reload">Reload now</button>' + (J.runId ? ' <span class="sub">(finish this run first)</span>' : '');
    document.body.prepend(d);
  } catch (e) {}
}
setInterval(checkVersion, 60e3); setTimeout(checkVersion, 5000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkVersion(); });
document.addEventListener('click', e => { if (e.target.closest?.('[data-a=reload]')) location.reload(); });
addEventListener('sb-store-dead', () => { const n = $('#net'); if (!n) return; n.className = 'net err'; n.hidden = false; n.innerHTML = 'This phone couldn\u2019t store data for the app, so it stopped updating. <button class="btn sm" id="deadre">Reload</button>'; $('#deadre').onclick = () => location.reload(); });
addEventListener('sb-write-error', e => { const n = $('#net'); if (!n) return; n.className = 'net err'; n.hidden = false; n.textContent = 'A change could not be saved: ' + (e.detail?.code || e.detail?.message || 'unknown error') + '. Check you are still signed in, then try again.'; setTimeout(() => { n.hidden = true; }, 8000); });

// ---------- countdown, point out ----------
const sleep = ms => new Promise(r => setTimeout(r, ms));
// The starting judge writes GO three seconds from now (server time). Every screen watching that course, both judges
// and the TV, shows the same 3-2-1 and beeps, then times the run from that moment.
async function startCountdown(rid) {
  if (J.counting) return; audio(); J.counting = true;
  const two = TWO(), staff = STAFF(), rr = ST.runs.find(r => r.id === rid) || {}, co = rr.courseId || (ST.c.classes.find(k => k.id === rr.classId) || {}).courseId || 'none';
  let res, bar = null;
  try {
    // Checked on the server at the moment of the tap: the run must still be waiting at the line, and in two-judge mode only the lead can start it.
    res = await db.guarded([`contests/${ST.cid}/runs/${rid}`, `contests/${ST.cid}/seats/${co}`], ([run, seats]) => {
      if (!run) return 'gone';
      if (run.state !== 'called') return 'already';
      if (two && seats?.lead?.uid !== user.uid && !(staff && !seats?.lead?.uid)) return 'notlead';
      bar = barredSeat({...run, id: rid}, seats, two); if (bar) return 'barred';
      return {state: 'running', startedAt: now() + 3000, byGate: usesGates(ST.c, (ST.c.courses || []).find(x => x.id === co)), stoppedMs: null, pausedAt: null, pausedMs: 0, pauseLog: [], startedBy: user.uid};
    });
  } catch (e) { res = 'error'; } finally { J.counting = false; }
  if (res !== true) toast({barred: bar && barMsg(bar, rr), already: ST.runs.find(r => r.id === rid)?.state === 'called' ? 'The last change to this run is still saving. Wait a few seconds, then tap Start again.' : 'This run was already started.', notlead: `Only ${leadFirst(co)}, the lead judge, can start this run.`, gone: 'That run is no longer at the line.', error: 'Could not start the run. Check the connection and try again.'}[res] || 'Could not start the run.');
  ST.drawn = null; if (ST.tab === 'judge') judge(); else draw(ST.tab);
}
let CD = {};
function stopCdSounds() { (CD.snd || []).forEach(o => { try { o.stop(); } catch (e) {} }); if (CD) CD.snd = []; }
function countdownView(run, head) {
  const body = $('#tabbody'), lead = canRunClock(run.courseId);
  if (CD.runId === run.id && CD.at === run.startedAt && $('#cdn')) return;   // already counting down: a data update mustn't restart it
  clearInterval(CD.t); stopCdSounds(); CD = {runId: run.id, at: run.startedAt}; let shown = null;
  // All the beeps are booked on the sound card's own clock right now, so they land exactly on each second
  // even if the screen is busy or the browser slows this window's timers (Safari does that to windows in the background).
  { const left0 = run.startedAt - now(); oscCapture();
    for (let n = 3; n >= 1; n--) { const at = (left0 - n * 1000) / 1000; if (at > -0.3) beepLow(Math.max(0, at)); }
    if (left0 > -300) beepHigh(Math.max(0, left0 / 1000));
    CD.snd = oscTake(); }
  const step = () => {
    const live = ST.runs?.find(r => r.id === run.id);   // none once the judge left the event during the countdown
    if (!live || live.state !== 'running' || live.startedAt !== CD.at) { clearInterval(CD.t); stopCdSounds(); CD = {}; return; }   // cancelled on another screen
    const left = run.startedAt - now(), n = Math.ceil(left / 1000);
    if (left <= 0) { clearInterval(CD.t); shown = 0; const g = $('#cdn'); if (g) { g.textContent = 'GO!'; g.style.color = 'var(--moss)'; } setTimeout(() => { if (ST.tab === 'judge') { ST.drawn = 'judge'; judge(); } }, 400); return; }
    if (n !== shown) { shown = n; const g = $('#cdn'); if (g) g.textContent = n; }
  };
  body.innerHTML = head + `<div class="course" style="text-align:center"><div class="sub">${esc(run.display)} \u00b7 get ready</div><div class="timer" id="cdn" style="font-size:150px">${Math.max(1, Math.ceil((run.startedAt - now()) / 1000))}</div>
    ${lead ? `<button class="btn warn" data-a="cdcancel" data-r="${run.id}">Cancel</button>` : ''}</div>`;
  step(); CD.t = setInterval(step, 50);
}
const toLabel = c => c.timeoutRule === 'dnf' && c.dnfScore != null && c.dnfScore !== '' ? `DNF: ${c.dnfScore} plus progress` : `+${c.timePenalty || 0}`;
const rulesOf = (c = ST.c) => ({timePenalty: c?.timePenalty, dnfScore: c?.dnfScore ?? null, timeoutRule: c?.timeoutRule || 'penalty'});
function checkPointOut() {
  const c = ST.c, thr = Number(c.pointOut) || 0; if (!thr || J.finishing) return false;
  const t = calcTotal({...rulesOf(), buttons: c.scoreButtons || [], counts: J.counts, timedOut: J.timedOut, pointOut: !!J.pointOut}); if (t.penaltyPts < thr) return false;
  const r = curRun(); if (!r) return false;
  if (!J.fin || J.timeMs == null) J.timeMs = Math.min(runElapsed(r, now()), (c.timeLimitSec || 180) * 1000);
  J.finishing = true; J.pointOut = true;
  // The clock owner's point out stops the run clock on every screen (the solo judge's didn't: their TV kept counting).
  pointOutSnd(); liveSave(r); if (!clockLead(r.courseId)) J.timeMs = null; if (J.timeMs != null) db.set(`contests/${ST.cid}/runs/${r.id}`, {stoppedMs: J.timeMs, ...endPause(r, now())});
  if (TWO()) cardSave(r, {atFinish: {...J.counts}, ...atGates(), ...(J.timeMs != null ? {timeMs: J.timeMs} : {})}, true); judge(); return true;
}
// Leave the confirm/compare screen and go back to live scoring. If the clock owner had stopped the clock (Stop, or a
// point out), it restarts from the time it stopped at. The minutes spent on the confirm screen don't count: they go
// into pausedMs, like a time out, but aren't logged as one. (Before, the clock stayed frozen on the stop time.)
// The step after the finish line. The timer stays as the lead judge stopped it.
function bonusStep(run, top, cls, total) {
  const two = TWO(), lead = clockLead(run.courseId);
  paint($('#tabbody'), top + afterHTML({after: J.after, buttons: ST.c.scoreButtons, two, lead, total, runId: run.id, who: run.display, cls, menu: ST.jchrome}));
  const tick = () => {
    if (two) paintPartner();
    const live = ST.runs.find(r => r.id === run.id) || run, done = live.stoppedMs != null, tm = $('#tm'), st = $('#finst'); if (!tm) return;
    tm.textContent = fmtTime(done ? live.stoppedMs : runElapsed(live, now())); tm.style.color = done ? 'var(--moss)' : '';
    if (st) st.textContent = done ? 'The time is final. Penalties don\u2019t count now, only the bonus.' : `${leadFirst(run.courseId)} hasn\u2019t stopped the timer yet.`;
  };
  tick(); tmr = setInterval(tick, 250);
}
function finishLine(r) {
  const lead = clockLead(r.courseId); J.timeMs = lead ? Math.min(runElapsed(r, now()), (ST.c.timeLimitSec || 180) * 1000) : null; J.fin = true; J.after = fitAfter('', bonusAfter(ST.c));
  if (lead) db.set(`contests/${ST.cid}/runs/${r.id}`, {stoppedMs: J.timeMs, ...endPause(r, now())});
  if (TWO()) cardSave(r, lead ? {timeMs: J.timeMs} : {}); liveSave(r); judge();
}
function markBonus(i, v) {
  const r = curRun(), b = bonusButton(ST.c.scoreButtons)?.id; if (!r || !J.fin || !b) return;
  const d = (v === 'm' ? 1 : 0) - (J.after[i] === 'm' ? 1 : 0); J.after = setAfter(J.after, i, v);
  if (d) { J.counts[b] = Math.max(0, (J.counts[b] || 0) + d); logTap(b, d); clink((ST.c.scoreButtons || []).findIndex(x => x.id === b), d < 0); } else checkTick();
  liveSave(r); judge();
}
// The finish was tapped too soon: any bonus marked after it is taken back and the run goes on.
function unfinish() {
  const b = bonusButton(ST.c.scoreButtons)?.id, n = Math.min(madeAfter(J.after), J.counts[b] || 0);
  for (let i = 0; i < n; i++) { J.counts[b]--; logTap(b, -1); }
  takeBackFinish(); J.gsel = null;
  J.fin = false; J.after = ''; undoBloop(); backToScoring(); const r = curRun(); if (r) liveSave(r);
}
function backToScoring() {
  const r = curRun(), lead = r && clockLead(r.courseId); J.finishing = false; J.pointOut = false;
  // After the finish (gate by gate) the clock stays stopped: going back is only to add a bonus or fix a count.
  if (J.fin) { if (TWO() && r) cardSave(r, {atFinish: null}, true); return judge(); }
  if (lead && r.stoppedMs != null) db.set(`contests/${ST.cid}/runs/${r.id}`, {stoppedMs: null, pausedAt: null, pausedMs: Math.max(0, now() - Number(r.startedAt) - Number(r.stoppedMs))});
  if (lead) J.timeMs = null;
  if (TWO() && r) cardSave(r, {atFinish: null, ...(lead ? {timeMs: null} : {})}, true); judge();
}
function scoreDoc(run, status) {
  const c = ST.c, t = calcTotal({...rulesOf(), buttons: c.scoreButtons || [], counts: J.counts, timedOut: J.timedOut, pointOut: !!J.pointOut});
  return {runId: run.id, classId: run.classId, courseId: run.courseId, display: run.display, carNumber: run.carNumber || '', counts: J.counts, ...runFields(), marks: runMarks(J.counts, J.taps), base: t.base, penalty: t.penalty, total: t.total, timedOut: J.timedOut, pointOut: !!J.pointOut, timeMs: J.timeMs ?? null, pauses: (run.pauseLog || []).length, pausedMs: Number(run.pausedMs) || 0, status, judgeUid: user.uid, judgeName: jName(), ts: Date.now()};
}
// Each scoring tap with its time on the run clock (ms). timed = false: a count fixed on the compare screen, where the
// clock no longer says when it happened.
function logTap(b, d, timed = true, g = tapGate(J)) {
  const r = curRun(); if (!r) return;
  J.taps = [...(J.taps || []), {b, d, t: timed && r.startedAt ? Math.round(runElapsed(r, now())) : null, ...(g ? {g} : {})}].slice(-300);
}
// ---------- gate by gate (lib/gates.js, gates.js) ----------
// Called when a judge's card is opened: a new card starts with every gate blank, a saved one carries on. A run already
// being scored without gates (the organizer turned it on mid-run) stays that way.
function startGates(run, saved) {
  const co = (ST.c.courses || []).find(x => x.id === run.courseId);
  if (saved?.gates) { J.gates = fitGates(saved.gates, Math.max(numbered(saved.gates).length, gateCount(co)), courseStops(co, ST.c.scoreButtons)); J.fin = !!saved.fin; if (J.fin) J.timeMs = saved.timeMs ?? null; }
  // The other judge's card has the gates and this one doesn't (this phone was still on an older version when the run began): it takes
  // them on, blank, so the two can be compared gate by gate. Without gates the two cards could never match.
  else if (saved && usesGates(ST.c, co, run) && cardOf(run.id, partnerOf(run.courseId)?.uid)?.gates) {
    const B = ST.c.scoreButtons, bonus = courseStops(co, B), drop = [touchButton(B)?.id, ...(bonus.length ? [bonusButton(B)?.id] : [])];
    J.gates = blankGates(gateCount(co), bonus); J.fin = !!saved.fin; J.counts = gateCounts(Object.fromEntries(Object.entries(J.counts).filter(([id]) => !drop.includes(id))), J.gates, B); J.taps = J.taps.filter(x => J.counts[x.b] > 0); }
  else if (usesGates(ST.c, co, run) && !Object.values(J.counts).some(n => n > 0)) { J.gates = blankGates(gateCount(co), courseStops(co, ST.c.scoreButtons)); J.fin = false; J.counts = gateCounts(J.counts, J.gates, ST.c.scoreButtons); }
}
// Gate by gate was turned off in the middle of the event: its Skipped gate line is kept for the scores that need it (keepGates),
// but the usual card is the one judges know, without it.
const spareSkip = (b, gates) => b.id === SKIP_ID && gates == null && !ST.c.gateScoring;
function changeGates(next, timed = true) {
  const taps = gateTaps(J.gates, next, ST.c.scoreButtons);
  taps.forEach(x => logTap(x.b, x.d, timed, x.g)); J.counts = gateCounts(J.counts, next, ST.c.scoreButtons, J.gates); if (J.finFrom) J.finFrom = keepFixes(J.finFrom, J.gates, next); J.gates = next;
}
function gateMark(i, v) {
  const r = curRun(), was = {gates: J.gates, fin: J.fin}; if (!r || J.finishing) return;
  if (J.gates[i] !== v) { (J.last = J.last || []).push(was); changeGates(v === '.' ? setGate(J.gates, i, v) : markGate(J.gates, i, v)); clink(v === 'c' ? 0 : 1, v === '.'); }
  J.gsel = null; liveSave(r); judge(); if (v === 's' || J.gates !== was.gates) checkPointOut();
}
// A bonus stop: the way the driver took, or one bonus gate made, missed or touched. A stop opened to fix stays open until it's all marked.
function gateBonus(t) {
  const r = curRun(), was = {gates: J.gates, fin: J.fin}; if (!r || J.finishing) return;
  const next = bonusTap(J.gates, t), v = t.dataset.v; if (next !== J.gates) { (J.last = J.last || []).push(was); changeGates(next); }
  if (J.gsel != null && stopDone(stops(next)[Number(t.dataset.k)])) J.gsel = null;
  clink(v === 'm' ? 0 : 1, v === 'redo'); liveSave(r); judge(); if (v === 't') checkPointOut();
}
// The finish stops the clock (the lead judge's) but keeps the card open, for bonus taps. Gates never marked were skipped.
function gateFinish() {
  const r = curRun(); if (!r || J.fin || J.finishing) return;
  (J.last = J.last || []).push({gates: J.gates, fin: false}); J.finFrom = null; const from = J.gates; changeGates(finishGates(from)); J.finFrom = from; J.fin = true; J.after = bonusAfter(ST.c) ? fitAfter('', bonusAfter(ST.c)) : null; J.gsel = null; checkTick();
  if (clockLead(r.courseId)) { const live = r.stoppedMs != null ? Number(r.stoppedMs) : Math.min(runElapsed(r, now()), (ST.c.timeLimitSec || 180) * 1000);
    J.timeMs = live; db.set(`contests/${ST.cid}/runs/${r.id}`, {stoppedMs: live, ...endPause(r, now())}); }
  if (TWO()) cardSave(r, J.timeMs != null && clockLead(r.courseId) ? {timeMs: J.timeMs} : {}); liveSave(r); judge(); checkPointOut();
}
// Gates the finish marked as skipped go back to blank; one fixed since then stays fixed.
function takeBackFinish() { const from = J.finFrom; J.finFrom = null; if (from) changeGates(from); }
function gateUnfinish() {
  const r = curRun(); if (!r || !J.fin) return;
  takeBackFinish(); J.fin = false; J.gsel = null; undoBloop(); backToScoring(); liveSave(r);
}
function curRun() { return queueNow().runs.find(r => r.id === J.runId); }
// Time out: the lead judge (or the only judge) pauses the run clock and resumes it. The pause lives on the run doc,
// so the partner judge's screen and the TV freeze and restart with it. Each pause is logged on the run (pauseLog:
// when in the run it began and how long it lasted) and its count and total go onto the score. Not awaited, so it
// works with no signal like the other clock writes.
function clockPause(on) {
  const r = ST.runs.find(x => x.id === J.runId); if (!r || r.state !== 'running' || r.stoppedMs != null || !clockLead(r.courseId) || on === !!r.pausedAt) return;
  const t = now(), p = `contests/${ST.cid}/runs/${r.id}`;
  if (on) db.set(p, {pausedAt: t, pauseLog: [...(r.pauseLog || []), {at: Math.round(runElapsed(r, t)), by: user.uid}]});
  else db.set(p, endPause(r, t));
}
function liveSave(run) { if (TWO()) { cardSave(run); paintPartner(); if (mySeat(run.courseId) !== 'lead') return; } const d = scoreDoc(run, 'live'); if (!TWO()) keepCard(run.id, d); db.set(`contests/${ST.cid}/scores/${run.id}`, d).catch(() => {}); }
async function pinSubmit() {
  const pin = ($('#pinin').value || '').trim(), m = $('#pinmsg'); if (!pin) return;
  try {
    // Each try is saved first (the rules allow 5, then a 15-minute wait), so a PIN can't be guessed endlessly.
    let wait; try { wait = await db.pinTry(`contests/${ST.cid}/pinTries/${user.uid}`, pin); } catch (e) { m.hidden = false; m.textContent = /permission/i.test(e.code || e.message || '') ? 'Too many PIN tries. Wait 15 minutes and try again, or ask an organizer.' : 'Could not check the PIN. Check the connection and try again.'; return; }
    if (wait) { m.hidden = false; m.textContent = `Too many PIN tries. Wait about ${wait} minute${wait === 1 ? '' : 's'} and try again, or ask an organizer.`; return; }
    if (db.demo) { const p = await db.get(`contests/${ST.cid}/private/judging`); if (!p || p.pin !== pin) throw new Error('bad pin'); }
    const cid = ST.cid; await saveWithEmail(db, cid, user.uid, user.email, `contests/${cid}/judges/${user.uid}`, {pin, name: jName(), ts: Date.now()});
    if (!DEMO) fetch('/api/reg-sync', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({cid, judge: true})}).catch(() => {});   // links this account to their registration
  } catch (e) { m.hidden = false; m.textContent = 'That PIN was not accepted.'; }
}

// ---------- events ----------
document.addEventListener('input', e => {
  const t = e.target;
  if (t.dataset.sn) { sset[t.dataset.sn] = t.type === 'range' ? Number(t.value) : t.checked; saveSnd(); return; }
  if (t.id === 'q') { ST.q = t.value; if (ST.drawn === 'checkin') ckList(); return; }
  if (t.dataset.lines && D) { put(D, t.dataset.lines, t.value.split('\n').map(x => x.trim()).filter(Boolean).slice(0, 30)); return; }
  if (t.dataset.p && D && /^(start|end|tz|regMode|regOpenAt|regCloseAt|published)/.test(t.dataset.p)) setTimeout(() => { if (t.dataset.p === 'start' && D.start && (!D.end || D.end < D.start)) { D.end = D.start; const en = $('[data-p=end]'); if (en) en.value = D.start; } { const en = $('[data-p=end]'); if (en) en.min = D.start || ''; } if (/^(start|end)$/.test(t.dataset.p)) redrawSeasonBox(); const el = $('#regnow'), ra = $('#regat'); if (el && D) el.innerHTML = regNowHTML(D); if (ra && D) ra.classList.toggle('off', D.regMode !== 'auto'); }, 0);
  if (D && /^(start|end|tz|courseOpenAt)/.test(t.dataset.p || '')) setTimeout(() => { const el = $('#cgopen'); if (el && D) el.innerHTML = linksOpenHTML(D); }, 0);
  if (t.dataset.p && D) { let v = t.type === 'checkbox' ? t.checked : t.dataset.nn ? (t.value.trim() === '' ? null : Number(t.value)) : (t.dataset.n || t.type === 'number' ? Number(t.value) : t.value); put(D, t.dataset.p, v); }
  if (D && ('scaleall' in t.dataset || t.dataset.scalek || /^classes\.\d+\.name$/.test(t.dataset.p || ''))) scaleChanged(D, t, k => ccFor(k, D));
  if (t.closest('#rf')) ST.regMsg = null;
  if (t.closest('#rf')) { if (t.dataset.q) readAnswer(t, reg.answers); else if (t.name === 'first' || t.name === 'last') { reg[t.name] = t.value; reg.typed = true; } else if (t.dataset.rself) { reg.self = {...(reg.self || {}), [t.dataset.rself]: t.type === 'checkbox' ? (t.checked ? 1 : 0) : Number(t.value)}; }
    else if (t.dataset.rkid) { const k = t.dataset.rkid, j = Number(t.dataset.j), a = [...(reg.kidCounts?.[k] || [])]; while (a.length <= j) a.push(0); a[j] = t.type === 'checkbox' ? (t.checked ? 1 : 0) : Number(t.value); reg.kidCounts = {...(reg.kidCounts || {}), [k]: a}; }
    else if (t.dataset.nick) { const a = [...(reg.kidNames || [])]; a[Number(t.dataset.nick)] = t.value.slice(0, 20); reg.kidNames = a; regRedraw('cls'); }
    else if (t.dataset.kfirst) { const a = [...(reg.kidFirst || [])]; a[Number(t.dataset.kfirst)] = t.checked; reg.kidFirst = a; }
    else if (t.dataset.rnum) { const k = t.dataset.rnum; reg.numFor = {...(reg.numFor || {}), [k]: {...(reg.numFor?.[k] || {}), [t.dataset.key]: t.value.trim()}}; liveNumbers(); }
    else if (t.dataset.rcar) { const k = t.dataset.rcar; reg.carsFor = {...(reg.carsFor || {}), [k]: {...(reg.carsFor?.[k] || {}), [t.dataset.key]: t.value}}; if (t.dataset.key === 's0') reg.cars = {...(reg.cars || {}), [k]: t.value}; }
    else if (t.dataset.car) { reg.cars = reg.cars || {}; reg.cars[t.dataset.car] = t.value; } else if (t.type === 'checkbox') reg[t.name] = t.checked; else if (t.name) reg[t.name] = t.value; }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.closest('#rf') && t.name === 'adult') { if (!isMinor()) reg.age13 = false; if (!isAdultReg()) reg.parent = false; regRedraw(); }
  if (t.closest('#rf') && (t.name === 'parent' || t.name === 'young' || t.name === 'kidConsent')) { if (t.name === 'young') reg.young = Number(t.value); regRedraw(); }
  if (t.closest('#rf') && (t.dataset.rself || t.dataset.rkid || t.dataset.rcar)) regRedraw('cls');
  if (t.dataset.p === 'gateScoring' && D) { D = withSkipButton(keepGates(D, ST.c, ST)); setup(); return; }
  if (t.dataset.a === 'truck') { setTruck(t).catch(x => toast('Could not save: ' + x.message)); return; }
  if (t.dataset.a === 'kidname') { saveKidName(t).catch(x => toast('Could not save: ' + x.message)); return; }
  if (t.dataset.a === 'jto') { J.timedOut = t.checked; if (TWO()) cardSave(curRun(), {}, true); judge(); }
  if (t.dataset.a === 'sjudge') { logAct('judges', `Assigned ${t.value ? (ST.unlocked || []).find(j => j.id === t.value)?.name || 'a judge' : 'no judge'} to ${ST.runs.find(r => r.id === t.dataset.r)?.display || 'a run'}`); pinJudge(t.dataset.r, Number(t.dataset.s), t.value); t.blur(); return; }
  if (t.dataset.a === 'addj') { if (t.value) judgeEdit(0, j => (j[t.dataset.c] = [...(j[t.dataset.c] || []), t.value])); }
  if (t.dataset.a === 'ck') { const en = entryById(t.dataset.id), s = slotById(en, t.dataset.s), f = t.dataset.f, v = t.checked;
    if (!actOk({dataset: t.dataset, checked: !v})) { t.checked = !v; return toast('Your organizer hasn\u2019t given you this job.'); }
    const stop = f === 'tech' && v ? techStop(en, s) : ''; if (stop) { t.checked = false; return toast(stop, null, 8000); }
    logAct(f, `${en.name}, ${s.k.name}: ${f === 'paid' ? (v ? 'marked paid' : 'marked unpaid') : (v ? 'passed tech' : 'tech unticked')}`);
    patchRun(en, s, {[f]: v}); checkTick();
    if (f === 'paid') toast(`${v ? 'Paid' : 'Unpaid'}: ${en.name}, ${s.k.name} ($${s.fee}).`, () => patchRun(en, s, {paid: !v}), 5000); }
  if (t.dataset.p && D && t.closest('.fb') && (t.type === 'checkbox' || t.dataset.fbre)) { put(D, t.dataset.p, t.type === 'checkbox' ? t.checked : t.value); if (t.dataset.fbre && !D.regForm.fields[Number(t.dataset.p.split('.')[2])].options) D.regForm.fields[Number(t.dataset.p.split('.')[2])].options = ['Option 1', 'Option 2']; ST.drawn = null; setup(); return; }
  if (t.dataset.p && D && ['seasonId', 'seriesId'].includes(t.dataset.p)) { Object.assign(D, seasonPatch(D, t.dataset.p, t.value)); redrawSeasonBox(); return; }
  if (t.dataset.ms && ST.c && ['seasonId', 'seriesId', 'countsSeason'].includes(t.dataset.ms)) { const v = t.type === 'checkbox' ? t.checked : t.value;
    db.set('contests/' + ST.cid, t.dataset.ms === 'countsSeason' ? {countsSeason: v} : seasonPatch(ST.c, t.dataset.ms, v)).then(() => { toast('Saved.'); setTimeout(redrawSeasonBox, 300); }).catch(x => toast('Could not save: ' + (x.message || x))); return; }
  if (t.dataset.p && D && t.tagName === 'SELECT') { put(D, t.dataset.p, t.value); if (t.dataset.p === 'theme') { applyTheme(t.value, ST.cid); db.set('contests/' + ST.cid, {theme: t.value}); }
    if (t.dataset.p === 'soundSet') db.set('contests/' + ST.cid, {soundSet: t.value}).then(() => toast(t.value ? `This event now uses the set "${setById(t.value)?.name || ''}".` : 'This event now uses the competition pack.')).catch(() => toast('Could not save. Check the connection.')); }
});
document.addEventListener('submit', e => { if (e.target.id === 'rf') { e.preventDefault(); submitReg(e.target); } });
document.addEventListener('click', e => { const f = e.target.closest('[data-fb]'); if (f && D) formAction(f); });
document.addEventListener('click', async e => {
  const t = e.target.closest('[data-a]'); if (!t || t.matches('input,select')) return;
  const a = t.dataset.a, id = t.dataset.id, en = id && ST.entries ? entryById(id) : null;
  if (ST.c && a in ACT_JOBS && !actOk(t)) return toast('Your organizer hasn\u2019t given you this job.');
  if (ST.c && LOG_ACTS[a] && TEAM()) { try { const w = LOG_ACTS[a](t, en); if (w) logAct(a, w); } catch (x) {} }
  if (location.hash.startsWith('#/me') && await profileClick(a, t, app)) return;
  if (a === 'out') { await db.signOut(); location.hash = '#/'; }
  else if (a === 'google') { try { await db.signInGoogle(); location.hash = lastHash || '#/'; } catch (x) { signInPage('Sign-in failed: ' + x.message); } }
  else if (a === 'scode') {
    const email = ($('#em')?.value || '').trim(), code = ($('#scode')?.value || '').replace(/\D/g, '');
    if (code.length !== 6) { $('#scerr').textContent = 'Enter the 6-digit code from the email.'; return; }
    t.disabled = true; t.textContent = 'Checking\u2026';
    try { await db.signInWithCode(email, code); location.hash = lastHash || '#/'; } catch (x) { t.disabled = false; t.textContent = 'Sign in'; $('#scerr').textContent = x.message; }
  }
  else if (a === 'elink') {
    const v = $('#em').value.trim(); if (!v) return;
    t.disabled = true; t.textContent = 'Sending\u2026';
    try {
      const how = await db.emailLink(v);
      signInPage('', {sent: v, how});
    } catch (x) {
      const code = x.code || x.message || '';
      signInPage(/too-many|quota/i.test(code) ? 'Too many sign-in emails were sent. Wait a few minutes, or use Continue with Google.'
        : /unauthorized-continue-uri|unauthorized-domain/i.test(code) ? `Email sign-in isn\u2019t switched on for ${location.host} yet, so no link was sent. Use Continue with Google for now. (Organizers: add ${location.host} in Firebase \u2192 Authentication \u2192 Settings \u2192 Authorized domains.)`
        : x.message);
    }
  }
  else if (a === 'newc') newContest();
  else if (a === 'fs') { const de = document.documentElement; try { await (de.requestFullscreen ? de.requestFullscreen() : de.webkitRequestFullscreen?.()); } catch (x) {} }
  else if (a === 'bigscreen') { e.preventDefault(); document.body.classList.toggle('big-screen'); }
  else if (a === 'fbnoop') {}
  else if (a === 'applyrs') { const v = $('#rssel')?.value; if (!v) return toast('Choose a ruleset first.');
    const r = findRuleset(v, D.compId || ''); if (!r) return;
    if (!confirm(`Use ${r.name} scoring? This replaces the scoring buttons, time limit, point out and DNF settings. Press Save afterwards to keep it.`)) return;
    Object.assign(D, rulesetPatch(v, r)); D = withSkipButton(D);
    ST.drawn = null; setup(); toast(`${r.name} scoring loaded. Press Save to keep it.`); }
  else if (a === 'rsupdate') { const n = newerRuleset(D); if (!n || rulesLocked()) return; Object.assign(D, pushPatch(D, n.row.todo)); D = withSkipButton(D); ST.drawn = null; setup(); toast(`${n.r.name} updated here. Press Save to keep it.`); }
  else if (a === 'rskeep') { const n = newerRuleset(D); if (!n) return; const kept = {...D.ruleset, kept: n.r.rev || 1}; D.ruleset = kept; await db.set('contests/' + ST.cid, {ruleset: {kept: kept.kept}}); ST.drawn = null; setup(); toast('Kept. You can still pick the new version from the list.'); }
  else if (a === 'savers') { const name = await askRulesetName(D.ruleset?.name || D.name || ''); if (!name?.trim()) return;
    const s = await saveScoringAs(D, name.trim(), user.uid); if (!s) return;
    D.ruleset = stampOf(s.ref, s.r); ST.drawn = null; setup();
    toast(`Saved "${s.r.name}" for this competition\u2019s events. Press Save to keep this event linked to it.`); }
  else if (a === 'accreset') { D.accent = ''; await db.set('contests/' + ST.cid, {accent: ''}); ST.drawn = null; setup(); }
  else if (a === 'ckgo') { ST.ckf = t.dataset.f; ST.q = ''; }
  else if (a === 'excsv') exportCSV();
  else if (a === 'excopy') exportText();
  else if (a === 'ckf') { ST.ckf = t.dataset.f; checkin(); }
  else if (a === 'regchgx') { const el = $('#regchg'); if (el) { el.hidden = true; el.dataset.more = ''; } }
  else if (a === 'regchgopen') { const el = $('#regchg'); if (el) { el.hidden = true; el.dataset.more = ''; } ST.open = {...(ST.open || {}), [t.dataset.id]: true}; ST.ckf = 'all'; ST.q = ''; location.hash = `#/c/${ST.cid}/checkin`; if (ST.tab === 'checkin') { ST.drawn = null; draw('checkin'); } }
  else if (a === 'tog') { ST.open = {...(ST.open || {}), [id]: !(ST.open || {})[id]}; checkin(); }
  else if (a === 'here') { const was = en.present; await setPresent(en); if (was) toast(`${en.name} marked not here.`, () => setPresent({...en, present: false})); }
  else if (a === 'fp') db.set(`contests/${ST.cid}/entries/${id}`, {free: Math.min((en.free || 0) + 1, slotsFor(en).length)});
  else if (a === 'fm') db.set(`contests/${ST.cid}/entries/${id}`, {free: Math.max(0, (en.free || 0) - 1)});
  else if (a === 'rate') { const s = slotById(en, t.dataset.s); patchRun(en, s, {young: !s.young}); }
  else if (a === 'dp') await addDriver(en, t.dataset.k, 1, t.dataset.w);
  else if (a === 'dm') await addDriver(en, t.dataset.k, -1, t.dataset.w);
  else if (a === 'delcontest') {
    const name = ST.c.name || 'this event', ne = (ST.entries || []).length, ns = (ST.scores || []).length;
    const typed = await ask({title: 'Delete this event?', message: `This permanently deletes "${name}", including ${ne} registration${ne === 1 ? '' : 's'} and ${ns} score${ns === 1 ? '' : 's'}. It can’t be undone. To just hide it, untick Published instead.\n\nType DELETE to confirm.`, placeholder: 'DELETE', mustType: 'DELETE', ok: 'Delete event', danger: true});
    if (typed === null) return;
    const cid = ST.cid, comp = ST.c.compId, paths = [];
    toast('Deleting…', null, 30000);
    if (isPractice(ST.c) && !DEMO) { try { await practiceJob(cid, 'delete'); clearSubs(); D = null; toast(`"${name}" deleted.`); location.hash = '#/'; } catch (e) { toast(`"${name}" wasn’t deleted: ${e.message}`, null, 10000); } return; }
    for (const col of ['entries', 'runs', 'scores', 'cards', 'seats', 'breaks', 'sigs', 'judges', 'live', 'private', 'disputes', 'prizes', 'prizePhotos', 'commonPrizes', 'prizeCodes', 'prizeCosts', 'shipping', 'ssEntries', 'ballots', 'perks', 'results', 'judgeRivals', 'judgeBars', 'contacts', 'links']) {
      const docs = col === 'entries' ? ST.entries : col === 'runs' ? ST.allRuns : col === 'scores' ? ST.scores : col === 'cards' ? ST.cards : col === 'seats' ? ST.seats : col === 'breaks' ? ST.breaks : await db.list(`contests/${cid}/${col}`).catch(() => []);
      (docs || []).forEach(d => paths.push(`contests/${cid}/${col}/${d.id}`));
    }
    // The event's own record first, waiting for the database's real answer: if it's refused, nothing else is touched.
    try { await db.delNow('contests/' + cid); }
    catch (e) { toast(e?.code === 'permission-denied' ? `"${name}" wasn’t deleted: only admins and this competition’s moderators can delete events. Check which account you’re signed in with.` : `"${name}" wasn’t deleted: ${e?.message || 'no answer from the server'}. Check the connection and try again.`, null, 12000); return; }
    if (await db.fresh('contests/' + cid).catch(() => null)) { toast(`"${name}" wasn’t deleted. Try again.`, null, 10000); return; }
    clearSubs(); D = null;
    for (let i = 0; i < paths.length; i += 25) await Promise.all(paths.slice(i, i + 25).map(p => db.del(p).catch(() => {})));
    location.hash = comp ? '#/k/' + comp : '#/'; toast(`Deleted "${name}".`);
  }
  else if (a === 'delentry') { const mail = (ST.contacts || []).some(x => x.id === id) && !(ST.unlocked || []).some(j => j.id === id) ? [`contests/${ST.cid}/contacts/${id}`] : [];   // a judge's stays
    const scored = ST.scores.filter(x => String(x.id).startsWith(id + '_'));
    if (scored.length && await ask({title: `Delete ${en.name}?`, message: `They already have ${scored.length} score${scored.length > 1 ? 's' : ''}. Deleting the registration takes ${scored.length > 1 ? 'those' : 'that'} out of the results too.`, input: false, ok: 'Delete', danger: true}) === null) return;
    const ids = [...new Set([...slotsFor(en).filter(s => s.run.uid).map(s => s.id), ...leftoverIds([en], ST.c.classes, ST.allRuns)])], snap = snapDocs([`contests/${ST.cid}/entries/${id}`, ...mail, ...ids.map(r => `contests/${ST.cid}/runs/${r}`), ...scored.map(x => `contests/${ST.cid}/scores/${x.id}`)]); for (const x of scored) { audit(x.id, 'delete', x, null, 'Registration deleted'); await db.del(`contests/${ST.cid}/scores/${x.id}`); } for (const r of ids) await db.del(`contests/${ST.cid}/runs/${r}`); await db.del(`contests/${ST.cid}/entries/${id}`); for (const p of mail) await db.del(p); toast(`Deleted ${en.name}\u2019s registration.`, () => restoreDocs(snap), 10000); prizesFollow(scored.map(x => x.classId)); }
  else if (a === 'walkin') walkIn();
  else if (a === 'st' && t.dataset.v === 'called') callRun(t);
  else if (a === 'st') { const rid = t.dataset.r, v = t.dataset.v, was = runsNow().find(x => x.id === rid), snap = snapDocs([`contests/${ST.cid}/runs/${rid}`]); if (v === 'back' && was?.state === 'called') return noShow(rid);   // asks what happened
    await setState(rid, v);
    const r = snap[0][1], msg = {back: `${r?.display || 'Driver'} sent to the back of the line.`, done: `Run ended for ${r?.display || 'driver'} (no score).`}[v];
    if (msg) toast(msg, () => restoreDocs(snap)); }
  else if (a === 'pin') pinSubmit();
  else if (a === 'jc') { J = {courseId: t.dataset.c}; jPick = t.dataset.c === dutyCourse(user.uid) ? null : t.dataset.c; ST.drawn = null; judge(); }
  else if (a === 'rcstart') startCountdown(t.dataset.r);
  else if (a === 'jstart') { if (canRunClock(J.courseId)) startCountdown(t.dataset.r); }
  else if (a === 'cdcancel') { clearInterval(CD.t); stopCdSounds(); CD = {}; await db.set(`contests/${ST.cid}/runs/${t.dataset.r}`, {state: 'called', startedAt: null}); J = {courseId: J.courseId}; ST.drawn = null; judge(); }
  else if (a === 'sndpanel') sndPanel();
  else if (a === 'sndtest') { dingDong(); setTimeout(() => clink(0), 1100); setTimeout(submitChime, 1400); }
  // An accidental tap that set off a point out: take that tap back off and carry on scoring, clock running again.
  else if (a === 'jundo') { const b = (J.last || []).pop(); if (b?.gates) { J.finFrom = b.fin ? J.finFrom : null; changeGates(b.gates); J.fin = b.fin; if (!J.fin && J.after) J.after = ''; } else if (b && J.counts[b] > 0) { J.counts[b]--; logTap(b, -1); } undoBloop(); const r = curRun(); if (r) liveSave(r); backToScoring(); }
  else if (a === 'jchrome') { ST.jchrome = !ST.jchrome; judge(); }
  else if (a === 'jp' || a === 'jm') { const b = t.dataset.b, n = Math.max(gateTouches(b), (J.counts[b] || 0) + (a === 'jp' ? 1 : -1)); if (n !== (J.counts[b] || 0)) logTap(b, a === 'jp' ? 1 : -1); J.last = J.last || []; if (a === 'jp') J.last.push(b); else { const ix = J.last.lastIndexOf(b); if (ix >= 0) J.last.splice(ix, 1); } clink((ST.c.scoreButtons || []).findIndex(x => x.id === b), a === 'jm'); J.counts[b] = n; $('#n_' + b).textContent = n - gateTouches(b); const r = curRun(), c = ST.c; $('#tot').textContent = calcTotal({...rulesOf(), buttons: c.scoreButtons || [], counts: J.counts, timedOut: J.timedOut, pointOut: !!J.pointOut}).total; if (r) liveSave(r); if (a === 'jp') checkPointOut(); }
  else if (['gsel', 'gmark', 'gbonus', 'gfin', 'gunfin'].includes(a) && location.hash.includes('/practice')) practiceClick(a, t);
  else if (a === 'gsel') { const v = chipAt(t); J.gsel = J.gsel === v ? null : v; judge(); }
  else if (a === 'gmark') gateMark(Number(t.dataset.i), t.dataset.v);
  else if (a === 'gbonus') gateBonus(t);
  else if (a === 'gfin') gateFinish();
  else if (a === 'gunfin') gateUnfinish();
  else if (a === 'gset') { changeGates(compareTap(J.gates, t), false); clink(0); const r = curRun(); if (r) liveSave(r); judge(); }
  else if (a === 'gedit') gateEditTap(t, ST.c.scoreButtons);
  else if (a === 'bmark' && ST.tab === 'judge') markBonus(Number(t.dataset.i), t.dataset.v);
  else if (a === 'junfin') unfinish();
  else if (a === 'jfinish' && !J.fin && J.gates == null && bonusAfter(ST.c)) { const r = curRun(); if (r) finishLine(r); }
  else if (a === 'jfinish') { const r = curRun(), lead = !TWO() || mySeat(r.courseId) === 'lead'; J.timeMs = lead && J.fin && J.timeMs != null ? J.timeMs : lead ? Math.min(runElapsed(r, now()), (ST.c.timeLimitSec || 180) * 1000) : null; J.finishing = true;
    if (lead) db.set(`contests/${ST.cid}/runs/${r.id}`, {stoppedMs: J.timeMs, ...endPause(r, now())});
    // Not one after the other: on a slow signal the second save came after the judge's Confirm and took it back.
    if (TWO()) cardSave(r, {atFinish: {...J.counts}, ...atGates(), ...(lead ? {timeMs: J.timeMs} : {})}, true); if (TWO() && lead) db.set(`contests/${ST.cid}/scores/${r.id}`, scoreDoc(r, 'live')).catch(() => {}); judge(); }
  else if (a === 'jback') backToScoring();
  else if (a === 'jpause' || a === 'jresume') clockPause(a === 'jpause');
  else if (a === 'seat') takeSeat(J.courseId, t.dataset.s);
  else if (a === 'brkreq') { const m = mySeat(J.courseId); if (m && confirm('Ask a standby judge to take over your seat for a while?')) { await db.add(`contests/${ST.cid}/breaks`, {courseId: J.courseId, seat: m, uid: user.uid, name: jName(), status: 'open', ts: Date.now()}); toast('Break requested. Standby judges have been alerted.'); if (ST.tab === 'judge') judge(); } }
  else if (a === 'brkcancel') db.set(`contests/${ST.cid}/breaks/${t.dataset.id}`, {status: 'cancelled'});
  else if (a === 'brkcover') { const b = (ST.breaks || []).find(x => x.id === t.dataset.id); const rv = b && barAtLine(b.courseId); if (rv) return toast(`${barReason(myBar(rv), rv)} Another judge has to cover it.`); if (b?.status === 'open') { await db.set(`contests/${ST.cid}/breaks/${b.id}`, {status: 'covered', coverUid: user.uid, coverName: jName(), coveredAt: Date.now()}); applyCovers(); } else toast('Someone else is already covering that.'); }
  else if (a === 'unseat') { const m = mySeat(J.courseId); if (m) db.set(`contests/${ST.cid}/seats/${J.courseId}`, {[m]: null}); }
  else if (a === 'clearseat') { const snap = snapSeat(t.dataset.c); await db.set(`contests/${ST.cid}/seats/${t.dataset.c}`, {lead: null, second: null}); toast('Judge seats cleared.', () => db.set(`contests/${ST.cid}/seats/${t.dataset.c}`, snap)); }
  else if (a === 'cp' || a === 'cm') { const b = t.dataset.b, n = Math.max(gateTouches(b), (J.counts[b] || 0) + (a === 'cp' ? 1 : -1)); if (n !== (J.counts[b] || 0)) { logTap(b, a === 'cp' ? 1 : -1, false); if (J.fin && J.after && b === bonusButton(ST.c.scoreButtons)?.id) J.after = nudgeAfter(J.after, a === 'cp' ? 1 : -1); } J.counts[b] = n; clink((ST.c.scoreButtons || []).findIndex(x => x.id === b), a === 'cm'); const r = curRun(); if (r) liveSave(r); judge(); }
  else if (a === 'jconf') { const r = curRun(); await cardSave(r, {confirmed: true, sig: cardSig(ST.c.scoreButtons || [], J.counts, J.timedOut, J.gates), atFinish: cardOf(r.id, user.uid)?.atFinish || {...J.counts}, ...atGates(true), ...(J.timeMs != null && mySeat(r.courseId) === 'lead' ? {timeMs: J.timeMs} : {})}, true); checkTick(); judge(); }
  else if (a === 'junconf') { const r = curRun(); await cardSave(r, {confirmed: false, atFinish: cardOf(r.id, user.uid)?.atFinish || {...J.counts}, ...atGates(true)}, true); judge(); }
  else if (a === 'sigclear') sigPad($('#sigpad'));
  else if (a === 'sigdone') { t.disabled = true; finishSigned(true); }
  else if (a === 'signone') { if (confirm('Submit this score without a signature? It will be marked unsigned for the organizer.')) finishSigned(false); }
  else if (a === 'sigback') { const r = curRun(); J.signing = null; ST.drawn = null; if (TWO()) await cardSave(r, {confirmed: false, atFinish: cardOf(r.id, user.uid)?.atFinish || {...J.counts}, ...atGates(true)}, true); judge(); }
  else if (a === 'jsubmit' && !J.signed) { J.signing = J.runId; ST.drawn = null; judge(); }
  else if (a === 'jsubmit') { const r = curRun(); clearTimeout(wt); await saveFinal(r.id, scoreDoc(r, 'final')); audit(r.id, 'final', null, scoreDoc(r, 'final')); submitChime(); J = {courseId: J.courseId}; judge(); }
  else if (a === 'jvoid') { const rid = t.dataset.r; audit(rid, 'void', ST.scores.find(x => x.id === rid), null); const snap = [...snapDocs([`contests/${ST.cid}/scores/${rid}`, `contests/${ST.cid}/runs/${rid}`]), ...(ST.cards || []).filter(x => x.runId === rid).map(x => [`contests/${ST.cid}/cards/${x.id}`, strip(x)])]; await db.del(`contests/${ST.cid}/scores/${rid}`).catch(() => {}); for (const x of (ST.cards || []).filter(x => x.runId === rid)) await db.del(`contests/${ST.cid}/cards/${x.id}`); await db.set(`contests/${ST.cid}/runs/${rid}`, {state: 'called', startedAt: null}); J = {courseId: J.courseId}; judge(); toast('Run voided. The driver is back at the line.', async () => { J = {courseId: J.courseId}; await restoreDocs(snap); }, 10000); }
  else if (a === 'editscore') { ST.editing = {runId: t.dataset.r}; scoresTab(); const sg = await db.get(`contests/${ST.cid}/sigs/${t.dataset.r}`).catch(() => null), el = $('#sigshow');
    if (el) el.innerHTML = sg?.img ? `<div class="sub">Signed by the ${sg.signer === 'guardian' ? 'parent or guardian' : 'driver'}</div><img class="sigimg" src="${esc(sg.img)}" alt="Signature">` : (ST.scores.find(x => x.id === t.dataset.r)?.signed === false ? '<p class="note">Submitted without a signature.</p>' : ''); }
  else if (a === 'dlog') { const txt = ($('#dtext')?.value || '').trim(); if (!txt) return toast('Describe the dispute first.'); const run = ST.runs.find(r => r.id === t.dataset.r) || {};
    await db.set(`contests/${ST.cid}/disputes/${t.dataset.r}_${Date.now().toString(36)}`, {runId: t.dataset.r, display: run.display || '', classId: run.classId || '', text: txt.slice(0, 500), status: 'open', by: user.uid, byName: jName(), at: Date.now()}, false);
    audit(t.dataset.r, 'dispute', null, null, txt); $('#dtext').value = ''; toast('Dispute logged. It shows at the top of the Scores tab until resolved.'); }
  else if (a === 'dresolve') { const d = (ST.disputes || []).find(x => x.id === t.dataset.id), how = ($('#res_' + t.dataset.id)?.value || '').trim(); if (!d) return; if (!how) return toast('Say how it was resolved.');
    await db.set(`contests/${ST.cid}/disputes/${d.id}`, {status: 'resolved', resolution: how.slice(0, 300), resolvedBy: jName(), resolvedAt: Date.now()}); audit(d.runId, 'resolved', null, null, how); }
  else if (a === 'wlin') { const e = entryById(t.dataset.id), k = t.dataset.k, w = e?.wait?.[k]; if (!w) return;
    await db.set(`contests/${ST.cid}/entries/${e.id}`, {counts: {...(e.counts || {}), [k]: (e.counts?.[k] || 0) + w.n}, wait: {...e.wait, [k]: null}}); toast(`${e.name} moved into ${(ST.c.classes.find(x => x.id === k) || {}).name}.`);
    if (!DEMO) fetch('/api/reg-sync', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({cid: ST.cid, idToken: await db.idToken(), moved: [{entryId: e.id, classId: k}]})}).catch(() => {}); }
  else if (a === 'tvpod') { ST.tvPodium = !ST.tvPodium; const r = $('#tabbody .tvroot'); if (r) r.remove(); ST.drawn = null; draw('tv'); }
  else if (a === 'shareres') shareResult(t.dataset.r);
  else if (location.hash.includes('/practice') && practiceClick(a, t)) return;
  else if (a === 'chkrun') runChecks();
  else if (a === 'chkheard') { CHK.sound = t.dataset.v === '1' ? {ok: true, msg: 'Heard it clearly'} : {ok: false, msg: 'Too quiet: turn the volume up, flip the silent switch off, or use a speaker'}; checkTab(); saveCheck(); }
  else if (a === 'ckscan') ckScan();
  else if (a === 'ckscanx') ckScanStop();
  else if (a === 'ckopen') { ST.q = (entryById(t.dataset.id)?.name || '').split(' ')[0]; }
  else if (a === 'cancelscore') { ST.editing = null; scoresTab(); }
  else if (a === 'savescore') saveScore();
  else if (a === 'delscore') { const id = ST.editing.runId, why = ($('#ereason')?.value || '').trim(); if (!why) { $('#ereason')?.focus(); return toast('Please say why the score is being deleted.'); } audit(id, 'delete', ST.scores.find(x => x.id === id), null, why); const snap = snapDocs([`contests/${ST.cid}/scores/${id}`, `contests/${ST.cid}/runs/${id}`]); await db.del(`contests/${ST.cid}/scores/${id}`); await db.set(`contests/${ST.cid}/runs/${id}`, {state: 'waiting', seq: Date.now(), startedAt: null}); const k = ST.scores.find(x => x.id === id)?.classId || ST.runs.find(x => x.id === id)?.classId; ST.editing = null; scoresTab(); toast('Score deleted and the run put back in the queue.', () => restoreDocs(snap), 10000); prizesFollow([k]); }

  else if (a === 'rcview') { ST.rcView = t.dataset.v; try { localStorage.setItem('sb_rcview', t.dataset.v); } catch (e) {} draw('run'); }
  else if (a === 'schedc') { ST.schedCourse = t.dataset.v; draw(ST.tab); }
  else if (a === 'schedmine') { ST.schedMine = !!t.dataset.v; draw(ST.tab); }
  else if (a === 'smove') nudgeRun(t.dataset.r, Number(t.dataset.d));
  else if (a === 'jrm') { if (STAFF()) await removeJudge(t.dataset.u); }
  else if (a === 'joff' || a === 'jon') await db.set(`contests/${ST.cid}/judges/${t.dataset.u}`, {off: a === 'joff'});
  else if (a === 'duty') { await db.set(`contests/${ST.cid}/judges/${user.uid}`, {off: t.dataset.v === 'off'}); toast(t.dataset.v === 'off' ? 'You\u2019re off duty. The schedule won\u2019t give you runs until you\u2019re back.' : 'You\u2019re back on duty.'); }
  else if (a === 'swtake') { if (t.dataset.cid !== ST.cid) { location.hash = `#/c/${t.dataset.cid}/judge`; return; } if (t.dataset.open && seatDoc(t.dataset.c)[t.dataset.k]?.uid) { swapBanner(); return toast('Someone just took that seat.'); } if (await takeSeat(t.dataset.c, t.dataset.k, !t.dataset.open) === false) return; jPick = t.dataset.c; ST.drawn = null; swapBanner(); if (ST.tab === 'judge') judge(); else location.hash = `#/c/${ST.cid}/judge`; }
  else if (a === 'pushon') pushOn(t.dataset.cid || ST.cid);
  else if (a === 'pushoff') pushOff();
  else if (a === 'pushtest') pushTest();
  else if (a === 'relieve') { const co = t.dataset.c, u = t.dataset.u, sd = seatDoc(co); judgeEdit(0, j => (j[co] = (j[co] || []).filter(x => x !== u)));
    for (const k of ['lead', 'second']) if (sd[k]?.uid === u) await db.set(`contests/${ST.cid}/seats/${co}`, {[k]: null}); }
  else if (a === 'swap') judgeEdit(0, j => (j[t.dataset.c] = (j[t.dataset.c] || []).filter(u => u !== t.dataset.u).concat(t.dataset.n)));
  else if (D && a === 'cgimport') {
    const i = Number(t.dataset.i), link = ($('#cg_' + i)?.value || '').trim(); if (!link) return toast('Paste the course\u2019s share link from the Crawlagon builder first.');
    t.disabled = true; t.textContent = 'Importing\u2026';
    try { const r = await fetch('/api/crawlagon', {method: 'POST', body: link}), j = await r.json(); if (!r.ok) throw new Error(j.error || 'error ' + r.status);
      D._links = {...D._links, [D.courses[i].id]: j.link}; D.courses[i].map = {gates: j.gates, line: j.line, forks: j.forks, bounds: j.bounds, counts: j.counts}; D.courses[i].bonus = j.bonus?.steps || []; toast(importMsg(j)); }
    catch (e) { toast('Couldn\u2019t import: ' + (DEMO ? 'demo mode can\u2019t reach Crawlagon' : e.message)); }
    setup();
  }
  else if (D && a === 'cgclear') { const i = Number(t.dataset.i); delete D.courses[i].map; D._links = {...D._links, [D.courses[i].id]: null}; delete D.courses[i].bonus; setup(); }
  else if (D && a === 'addbonus') { const co = D.courses[Number(t.dataset.i)]; co.bonus = [...(co.bonus || []), {after: Math.max(0, ...(co.bonus || []).map(f => Number(f.after) || 0)) + 1, a: 1, b: null}]; setup(); }
  else if (D && a === 'delbonus') { D.courses[Number(t.dataset.i)].bonus.splice(Number(t.dataset.k), 1); setup(); }
  else if (D && ['adddate', 'deldate', 'addcourse', 'delcourse', 'addclass', 'delclass', 'addbtn', 'delbtn', 'genpin'].includes(a)) {
    const i = Number(t.dataset.i);
    if (a === 'adddate') D.dates.push({date: '', label: ''}); if (a === 'deldate') D.dates.splice(i, 1);
    if (a === 'addcourse') D.courses.push({id: 'c' + uid8(), name: 'Course ' + (D.courses.length + 1)}); if (a === 'delcourse') { const co = D.courses[i], on = (D.classes || []).filter(k => k.courseId === co.id).map(k => k.name); if (on.length) return toast(`${co.name} still has ${on.join(', ')}. Pick another course for ${on.length > 1 ? 'them' : 'it'} under Classes first.`, null, 10000);
      D._links = {...D._links, [D.courses[i].id]: null}; D.courses.splice(i, 1); }
    if (a === 'addclass') D.classes.push({id: 'k' + uid8(), name: 'New class', courseId: D.courses[0]?.id || '', feeAdult: 10, feeYoung: 5, rules: ''});
    if (a === 'delclass') { const k = D.classes[i], ns = (ST.scores || []).filter(s => s.classId === k.id).length, nd = (ST.entries || []).filter(e => !e.withdrawn && Number(e.counts?.[k.id]) > 0).length, has = [nd && `${nd} registered driver${nd > 1 ? 's' : ''}`, ns && `${ns} score${ns > 1 ? 's' : ''}`].filter(Boolean).join(' and ');
      if (!confirm(has ? `Remove ${k.name}? It has ${has}. They won\u2019t show anywhere once you save.` : 'Remove this class?')) return; D.classes.splice(i, 1); }
    if (a === 'addbtn') D.scoreButtons.push({id: 'b' + uid8(), label: 'New button', pts: 1}); if (a === 'delbtn') D.scoreButtons.splice(i, 1);
    if (a === 'genpin') D._pin = String(Math.floor(100000 + Math.random() * 900000));
    setup();
  }
  else if (a === 'share') shareLink(t.dataset.k, t.dataset.id);
  else if (a === 'clson') { const comp = compById((t.dataset.m ? ST.c : D)?.compId || ''); if (!comp) return;
    if (t.dataset.m) { const next = toggleClass(ST.c.classes || [], comp, t.dataset.id, (ST.c.courses || [])[0]?.id || ''); if (!next) { t.checked = !t.checked; return; }
      db.set('contests/' + ST.cid, {classes: next}).then(() => { toast('Saved.'); setTimeout(() => { if (!STAFF()) modSetup(); }, 300); }).catch(x => toast('Could not save: ' + (x.message || x))); }
    else if (D) { const next = toggleClass(D.classes || [], comp, t.dataset.id, (D.courses || [])[0]?.id || ''); if (!next) { t.checked = !t.checked; return; } D.classes = next; ST.drawn = null; setup(); } }
  else if (a === 'pickseason') { if (t.dataset.m) { db.set('contests/' + ST.cid, {seasonId: t.dataset.v}).then(() => { toast('Saved.'); setTimeout(redrawSeasonBox, 300); }); } else if (D) { D.seasonId = t.dataset.v; redrawSeasonBox(); } }
  else if (a === 'dupe') dupDialog();
  else if (a === 'dupx') $('#dupm')?.remove();
  else if (a === 'dupgo') dupCreate();
  else if (a === 'withdraw') {
    const m = ST.mine; if (!m || m.present) return;
    if (!confirm(`Withdraw from ${ST.c.name}? Your spots go to the next people on any waitlist.${regState(ST.c, now()).open ? ' You can register again while registration is open.' : ' Registration is closed, so you can\u2019t re-enter online.'}`)) return;
    const {id: _i, ...rest} = m;
    try { await saveWithEmail(db, ST.cid, user.uid, user.email, `contests/${ST.cid}/entries/${user.uid}`, {...rest, counts: {}, wait: {}, withdrawn: true, ts: Date.now()}); syncReg({db}, ST.cid, user.uid); }
    catch (x) { return toast('Could not withdraw: ' + x.message); }
    if (!DEMO) fetch('/api/reg-sync', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({cid: ST.cid})}).catch(() => {});
    if (!DEMO) db.idToken().then(t => fetch('/api/calendar', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({cid: ST.cid, idToken: t, mode: 'cancel'})})).catch(() => {});
    if ((ST.ssEntries || []).some(x => x.id === user.uid)) db.del(`contests/${ST.cid}/ssEntries/${user.uid}`).catch(() => {});
    ST.regMsg = null; Object.assign(reg, {init: false}); toast('You have withdrawn from this event.'); ST.drawn = null; draw(ST.tab);
  }
  else if (a === 'savesetup') { const {_cid, id: _i, _pin, _links, ...rest} = keepGates(mergeSetup(D, setBase, ST.c), ST.c, ST); const pulled = pullLinks(rest.courses), links = {...pulled.links, ..._links}; rest.courses = pulled.courses; rest.classes = fixCourses(rest); { const why = setupProblem(rest); if (why) return setupSaveFailed(why); } if (rest.end && rest.start && rest.end < rest.start) rest.end = rest.start; if (rest.start && !rest.end) rest.end = rest.start; keepPractice(rest); Object.assign(rest, regFields(rest), {regOpen: rest.regMode !== 'closed'}); { const lw = liveWins(rest); if (lw) rest.liveWins = lw; else delete rest.liveWins; } LIVE_KEYS.forEach(k => { if (ST.c && ST.c[k] !== undefined) rest[k] = ST.c[k]; else delete rest[k]; }); const calChanged = ST.c && ST.c.published && calKey(ST.c) !== calKey(rest); rest.calSeq = (ST.c?.calSeq || 0) + (calChanged ? 1 : 0); try { const before = ST.c; if (rest.courses.some(co => co.map) || Object.keys(links).length) await db.set(linksPath(ST.cid), {links, from: linksFrom(rest)}); await db.set('contests/' + ST.cid, rest, false); moveClassRuns(before, rest).catch(() => toast('The classes are saved, but their waiting runs could not be moved to the new course.')); D = {...JSON.parse(JSON.stringify(rest)), _cid, _pin, _links: {}}; setBase = {...setupBase(rest, D), pin: setBase?.pin}; if (calChanged) calUpdate(); afterSetupSave(ST.cid, rest, before).catch(x => toast('Linked dates not updated: ' + x.message)); if (_pin) await db.set(`contests/${ST.cid}/private/judging`, {pin: String(_pin)}, false); setBase.pin = _pin; setupSaved(); } catch (x) { setupSaveFailed(x.message); } }
});

// ---------- demo seed ----------
function seedDemo() {
  db.seedOnce(d => {
    const classes = [['SCX30 Box Stock', 'c1'], ['SCX30 Modified', 'c1'], ['24th Box Stock', 'c2'], ['24th Modified', 'c2'], ['1/18th Box Stock', 'c2'], ['Standard Tile Unlimited', 'c1']].map(([name, courseId], i) => ({id: 'k' + i, name, courseId, feeAdult: 10, feeYoung: 5, rules: `Demo rules for ${name}. Replace with your real class rules.`}));
    d.set('contests/demo', {name: 'Mini Rock Rumble (demo)', location: 'Fast & Fun Toy and Hobby', about: 'Demo data. Edit it under Setup.', published: true, regOpen: true, dates: [{date: '2026-12-05', label: 'Contest day'}], courses: [{id: 'c1', name: 'Course 1'}, {id: 'c2', name: 'Course 2'}], classes, generalRules: 'Be kind. Have fun. Marshals have the final say.', playlistUrl: '', timeLimitSec: 180, timePenalty: 10, requireTech: false, deckSize: 2, scoreButtons: [{id: 'b1', label: 'Gate touch', pts: 1}, {id: 'b2', label: 'Missed gate', pts: 5}, {id: 'b3', label: 'Rescue / hand touch', pts: 3}]}, false);
    d.set('contests/demo/private/judging', {pin: '123456'}, false);
    [['Alex Rivers', {k0: 1, k2: 1}], ['Sam Ortega', {k1: 1, k3: 1}], ['Jo Dunn', {k0: 2}], ['Pat Lee', {k2: 1, k5: 1}], ['Chris Fox', {k4: 1, k1: 1}]].forEach(([n, counts], i) =>
      d.set(`contests/demo/entries/demo-${i}`, {uid: 'demo-' + i, name: n, email: '', heard: 'Demo', prev: true, setup: i === 1, judge: i < 2 ? 'confident' : 'no', adult: true, young: counts.k0 === 2 ? 1 : 0, counts, ack: true, ts: Date.now() + i, present: false, free: 0}, false));
  });
}
main();
