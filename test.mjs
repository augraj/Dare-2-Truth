// Dare to Truth demo — validation & outcome tests.
// Extracts the pure LOGIC block from preview-main.html so the exact code
// Augustine plays is the code under test. Run: node test.mjs
import { readFileSync } from "node:fs";
import vm from "node:vm";

const html = readFileSync(new URL("./preview-main.html", import.meta.url), "utf8");
const m = html.match(/\/\* =+ LOGIC START[\s\S]*?\/\* =+ LOGIC END =+ \*\//);
if (!m) { console.error("LOGIC block not found"); process.exit(1); }
const ctx = {};
vm.createContext(ctx);
vm.runInContext(m[0] + "\n;({QUESTIONS,BOT_NAMES,BOT_SENTENCES,validateReply,gameOutcome,soloOutcome,resolveOpponentSettings,playerLabel,faultChance,normalize,shuffled,pointsForReply,endGameOutcome,rankPlayers});", ctx);
const { QUESTIONS, BOT_NAMES, BOT_SENTENCES, validateReply, gameOutcome, soloOutcome, resolveOpponentSettings, playerLabel, faultChance, normalize, shuffled, pointsForReply, endGameOutcome, rankPlayers } =
  vm.runInContext("({QUESTIONS,BOT_NAMES,BOT_SENTENCES,validateReply,gameOutcome,soloOutcome,resolveOpponentSettings,playerLabel,faultChance,normalize,shuffled,pointsForReply,endGameOutcome,rankPlayers})", ctx);

let pass = 0, fail = 0;
const t = (name, cond) => { if (cond) pass++; else { fail++; console.log("FAIL:", name); } };
const code = (text, q, used) => validateReply(text, q, used || new Set()).code;
const fam = QUESTIONS.family, corp = QUESTIONS.corporate, kids = QUESTIONS.kids;
const colourQ = fam[0], ageQ = fam[2], foodQ = fam[1];

// --- question bank size / uniqueness ---
for (const [name, bank] of Object.entries(QUESTIONS)) {
  t(name + " bank >= 30", bank.length >= 30);
  t(name + " no duplicate questions", new Set(bank.map(q => q[0])).size === bank.length);
}

// --- core rules ---
t("safe unrelated sentence passes", code("I enjoy walking in the park.", colourQ) === "ok");
t("direct answer knocked out", code("My favourite colour is blue.", colourQ) === "answered");
t("one word knocked out", code("Blue", colourQ) === "too-short");
t("three words knocked out", code("I like blue", colourQ) === "too-short");
t("incomplete 'I am planning to'", code("I am planning to", colourQ) === "incomplete");
t("incomplete ending 'the'", code("I was going to the", colourQ) === "incomplete");
t("incomplete ending 'because'", code("We stayed home today because", colourQ) === "incomplete");
t("fragment no verb", code("The big red ball", colourQ) === "incomplete");
t("gibberish example", code("ssdkkj vggcss hhh hhsar", colourQ) === "gibberish");
t("keyboard mash gibberish", code("qwerty asdfgh zxcvbn plokm", colourQ) === "gibberish");
t("repeated words gibberish", code("hello hello hello hello hello", colourQ) === "gibberish");
t("empty = no reply (timeout)", code("", colourQ) === "no-reply");
t("spaces = no reply", code("   ", colourQ) === "no-reply");
const used = new Set([normalize("I enjoy walking in the park.")]);
t("repeated reply knocked out", code("I enjoy walking in the park!", colourQ, used) === "repeated");
t("repeat check is case/punct-insensitive", code("i ENJOY walking in the park", colourQ, used) === "repeated");

// --- fairness: mentioning a common word is not answering ---
t("blue sky is safe", code("The blue sky looks beautiful today.", colourQ) === "ok");
t("cooked rice is safe vs favourite food", code("I cooked rice for dinner tonight.", foodQ) === "ok");
t("two brothers safe vs age question", code("I have two brothers at home.", ageQ) === "ok");
t("doctor mention safe vs job question", code("The doctor helped my mother yesterday.", corp[0]) === "ok");
t("name in sentence safe", code("My cousin Priya lives in Dubai city.", colourQ) === "ok");
t("starts with answer value knocked out", code("Blue is very nice indeed.", colourQ) === "answered");
t("yes-start knocked out on yes/no Q", code("Yes, we celebrated with cake yesterday.", fam[23]) === "answered");
t("age answer knocked out", code("I am thirty years old now.", ageQ) === "answered");
t("digit age answer knocked out", code("I am 25 years old now.", ageQ) === "answered");

// --- every sample direct answer is caught as 'answered' ---
for (const [name, bank] of Object.entries(QUESTIONS))
  for (const q of bank)
    t(name + " sample answer caught: " + q[0], code(q[3], q) === "answered");

// --- bot pool: a safe bot reply exists for every question, all pass somewhere ---
for (const [name, bank] of Object.entries(QUESTIONS))
  for (const q of bank)
    t(name + " bot can reply safely: " + q[0],
      BOT_SENTENCES.some(s => validateReply(s, q, new Set()).ok));
t("bot sentences all complete (>=4 words, verb, no incomplete ending)",
  BOT_SENTENCES.every(s => validateReply(s, null, new Set()).ok));
t("bot sentences unique", new Set(BOT_SENTENCES).size === BOT_SENTENCES.length);

// --- outcomes ---
let o = gameOutcome("fixed", 10, 10, ["Augustine", "Bala", "Chitra"], ["David"]);
t("fixed: all survivors win", o && o.kind === "survivors" && o.winners.length === 3);
o = gameOutcome("fixed", 9, 10, ["Augustine", "Bala"], []);
t("fixed: not finished before last question", o === null);
o = gameOutcome("fixed", 4, 10, ["Augustine"], ["Bala"]);
t("fixed: single survivor wins early", o && o.kind === "last" && o.winners[0] === "Augustine");
o = gameOutcome("knockout", 12, 10, ["Priya"], ["Raj"]);
t("knockout: one winner", o && o.kind === "last" && o.winners[0] === "Priya");
o = gameOutcome("knockout", 7, 10, ["Priya", "Raj"], []);
t("knockout: continues with 2 alive", o === null);
o = gameOutcome("knockout", 7, 10, [], ["Priya", "Raj"]);
t("knockout: all fall same round = joint winners", o && o.kind === "joint" && o.winners.length === 2);
o = gameOutcome("fixed", 10, 10, [], ["Bala", "Chitra"]);
t("fixed: all fall in final round = joint winners", o && o.kind === "joint" && o.winners.length === 2);

// --- computer players toggle option (v1.2) ---
let opp = resolveOpponentSettings("computer", "9");
t("computer on: 9 bots, 10 total", opp.ok && opp.computer && opp.bots === 9 && opp.total === 10);
opp = resolveOpponentSettings("computer", 4);
t("computer on: 4 bots = old 5-player size", opp.ok && opp.total === 5);
opp = resolveOpponentSettings("computer", 19);
t("computer on: 19 bots = old 20-player size", opp.ok && opp.total === 20);
opp = resolveOpponentSettings("computer", 1);
t("computer on: minimum 1 bot", opp.ok && opp.bots === 1 && opp.total === 2);
opp = resolveOpponentSettings("computer", 49);
t("computer on: maximum 49 bots", opp.ok && opp.bots === 49 && opp.total === 50);
for (const bad of [0, 50, -1, 2.5, "", "abc", null, undefined]) {
  opp = resolveOpponentSettings("computer", bad);
  t("computer count rejected: " + JSON.stringify(bad), !opp.ok && /between 1 and 49/.test(opp.error));
}
opp = resolveOpponentSettings("solo", "9");
t("no computer players: solo, 0 bots, 1 total", opp.ok && !opp.computer && opp.bots === 0 && opp.total === 1);
opp = resolveOpponentSettings("solo", "");
t("solo ignores bot count box", opp.ok && opp.bots === 0);
t("enough unique computer names for 49", BOT_NAMES.length >= 49 && new Set(BOT_NAMES).size === BOT_NAMES.length);
t("computer label marked", playerLabel("Bala", false, true).includes("\u{1F916}"));
t("own label marked (you)", playerLabel("Augustine", true, false) === "Augustine (you)");
t("real player label plain", playerLabel("Christina", false, false) === "Christina");

// --- solo (no computer players) end outcomes ---
o = soloOutcome("fixed", 10, 10, true);
t("solo fixed: survive all = win", o && o.kind === "solo-win" && o.winners[0] === "Augustine" && o.survived === 10);
o = soloOutcome("fixed", 9, 10, true);
t("solo fixed: still playing before last", o === null);
o = soloOutcome("fixed", 4, 10, false);
t("solo fixed: knocked out ends, survived 3, no winner", o && o.kind === "solo-out" && o.winners.length === 0 && o.survived === 3);
o = soloOutcome("fixed", 1, 10, false);
t("solo fixed: out in Q1 survived 0", o && o.kind === "solo-out" && o.survived === 0);
o = soloOutcome("knockout", 25, 10, true);
t("solo knockout: alive keeps going (no fake winner)", o === null);
o = soloOutcome("knockout", 7, 10, false);
t("solo knockout: out ends, survived 6", o && o.kind === "solo-out" && o.survived === 6 && o.winners.length === 0);

// --- fault chance sanity (bots must not all die in round 1) ---
t("fixed fault chance low", faultChance("fixed", 1) <= 0.1);
t("knockout fault chance grows", faultChance("knockout", 20) > faultChance("knockout", 1));
t("knockout fault chance capped", faultChance("knockout", 100) <= 0.4);

// --- simulated games: fixed mode usually leaves survivors; knockout ends ---
function simulate(mode, players, fixedCount) {
  let alive = players, round = 0;
  while (round < 200) {
    round++;
    const maxFaults = alive - 1 <= 2 ? alive - 1 : Math.max(1, Math.floor((alive - 1) / 3));
    let faults = 0;
    for (let i = 0; i < alive - 1 && faults < maxFaults; i++)
      if (Math.random() < faultChance(mode, round)) faults++;
    alive -= faults; // Augustine assumed safe
    const out = gameOutcome(mode, round, fixedCount,
      Array.from({ length: alive }, (_, i) => "P" + i), []);
    if (out) return { round, winners: out.winners.length };
  }
  return { round, winners: alive };
}
let fixedSurvivors = 0, koRounds = 0, koDone = 0;
for (let i = 0; i < 300; i++) {
  if (simulate("fixed", 10, 10).winners >= 2) fixedSurvivors++;
  const k = simulate("knockout", 10, 10); koRounds += k.round; if (k.round < 60) koDone++;
}
t("fixed sim: >=2 winners in most games (" + fixedSurvivors + "/300)", fixedSurvivors > 200);
t("knockout sim: ends within 60 rounds (" + koDone + "/300, avg " + (koRounds / 300).toFixed(1) + ")", koDone === 300);
t("shuffle keeps all questions", shuffled(fam).length === fam.length);

// --- points (v1.3): 100 base + speed bonus capped at 50, safe only ---
t("points: instant safe reply = 150 max", pointsForReply(true, 20, 20) === 150);
t("points: half time left = 125", pointsForReply(true, 10, 20) === 125);
t("points: last second safe = 100 base", pointsForReply(true, 0, 20) === 100);
t("points: faster earns more", pointsForReply(true, 18, 20) > pointsForReply(true, 4, 20));
t("points: bonus clamped above total", pointsForReply(true, 999, 20) === 150);
t("points: negative seconds left = base only", pointsForReply(true, -5, 20) === 100);
t("points: knocked out earns 0 even if fast", pointsForReply(false, 20, 20) === 0);
t("points: no-reply earns 0", pointsForReply(false, 0, 20) === 0);
t("points fairness: max round < 2 rounds base (speed cannot outweigh surviving)",
  pointsForReply(true, 20, 20) < 2 * pointsForReply(true, 0, 20));
for (const bad of ["My favourite colour is blue.", "Blue", "I am planning to", "ssdkkj vggcss hhh hhsar", ""])
  t("points: cannot farm with '" + bad + "'",
    pointsForReply(validateReply(bad, colourQ, new Set()).ok, 20, 20) === 0);
t("points: repeat cannot farm",
  pointsForReply(validateReply("I enjoy walking in the park.", colourQ, used).ok, 20, 20) === 0);

// --- end game anytime (v1.3): highest points among alive wins ---
const P = (name, alive, points, extra) => Object.assign({ name, alive, points }, extra || {});
o = endGameOutcome([P("Augustine", true, 300), P("Bala", true, 450), P("Chitra", false, 900)]);
t("end anytime: highest alive wins, dead higher points ignored",
  o.kind === "host-ended" && o.winners.length === 1 && o.winners[0] === "Bala" && o.points === 450 && !o.noAlive);
t("end anytime: message labels host-ended highest points",
  /Game ended by host/.test(o.message) && /highest points/.test(o.message));
o = endGameOutcome([P("Augustine", true, 450), P("Bala", true, 450), P("Chitra", true, 100)]);
t("end anytime: tie = joint winners", o.winners.length === 2 && o.winners.includes("Augustine") && o.winners.includes("Bala"));
o = endGameOutcome([P("Augustine", false, 200), P("Bala", false, 350)]);
t("end anytime: nobody alive = highest overall, stated", o.noAlive && o.winners[0] === "Bala" && /no player was still alive/.test(o.message));
o = endGameOutcome([P("Augustine", true, 275, { me: true })]);
t("end anytime solo: Augustine alive wins with his points", o.winners.length === 1 && o.winners[0] === "Augustine" && o.points === 275);
o = endGameOutcome([P("Augustine", true, 0), P("Bala", true, 0)]);
t("end anytime before any points: all alive joint winners at 0", o.winners.length === 2 && o.points === 0);
const beforeEnd = [P("Augustine", true, 300), P("Bala", true, 450)];
endGameOutcome(beforeEnd);
t("end anytime: unfinished round ignored (points/alive unchanged)",
  beforeEnd[0].points === 300 && beforeEnd[1].points === 450 && beforeEnd.every(p => p.alive));
const ranked = rankPlayers([P("Bala", false, 450), P("Augustine", true, 450), P("Chitra", true, 900), P("David", true, 100)]);
t("ranking: by points desc, alive before out on tie",
  ranked.map(p => p.name).join(",") === "Chitra,Augustine,Bala,David");

// --- v1.3 static checks: version, toggle, top-of-page, layout, end game ---
t("v1.3 stamp present, no v1.2 left", html.includes("Demo Version 1.3") && !html.includes("Demo Version 1.2"));
t("end game button labelled", html.includes('id="endBtn"') && html.includes("End Game \u2014 Declare Winner"));
t("end confirm step with exact warning", html.includes('id="endConfirm"') &&
  html.includes("End game now? Winner will be declared by highest points"));
t("end confirm Yes/No buttons", html.includes('id="endYesBtn"') && html.includes('id="endNoBtn"'));
t("points formula in How to play", html.includes("100 points + speed bonus up to 50"));
t("points ranking card on end screen", html.includes("Points ranking") && html.includes("rankPlayers(G.players)"));
t("unfinished round not resolved on end", html.includes("resolveRound is NOT called"));
t("computer toggle switch present", html.includes('id="compToggle"') && html.includes('role="switch"') && html.includes('aria-checked="true"'));
t("toggle ON/OFF labels present", html.includes("ON \u2014 Player vs Computer") && html.includes("OFF \u2014 Non-Computer"));
t("old computer chips removed", !html.includes("oppChips"));
t("scroll to top on load + screen changes", html.includes("scrollRestoration") && (html.match(/toTop\(\)/g)||[]).length >= 6);
t("no autofocus scrolling page on load", !html.includes("autofocus"));
t("no horizontal overflow guard", html.includes("overflow-x:hidden") && html.includes("minmax(0,1fr)"));
t("responsive clamp sizing", html.includes("clamp(") && html.includes("100dvh"));

console.log(`\nDare to Truth tests: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
