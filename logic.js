// src/reward.js
var POINTS = [
  [1e6, "2013-09"],
  [1e8, "2014-06"],
  [2e8, "2016-02"],
  [3e8, "2017-01"],
  [5e8, "2018-01"],
  [8e8, "2019-05"],
  [12e8, "2020-07"],
  [18e8, "2021-05"],
  [22e8, "2021-10"],
  [5e9, "2021-12"],
  [6e9, "2023-02"],
  [7e9, "2024-03"],
  [8e9, "2025-03"],
  [86e8, "2026-03"]
].map(([id, d]) => [id, Date.parse(d + "-01")]);
function estimateMonths(id, now) {
  if (!Number.isSafeInteger(id) || id <= 0) return 0;
  let created = POINTS[0][1];
  if (id > POINTS.at(-1)[0]) return 0;
  for (let i = 1; i < POINTS.length && id > POINTS[0][0]; i++) {
    const [a, from] = POINTS[i - 1], [b, to] = POINTS[i];
    if (id <= b) {
      created = from + (to - from) * (id - a) / (b - a);
      break;
    }
  }
  return Math.max(0, Math.floor((now - created) / (365.25 * 864e5 / 12)));
}
var BASE = 5e3;
var MONTHLY = 575;
var PREMIUM = 5e3;
var MAX_WELCOME = 1e5;
function reward(months, premium, options = {}) {
  const { base = BASE, monthly = MONTHLY, premium: premiumAmount = PREMIUM } = options;
  const age = Math.min(Math.max(0, Math.floor(months)) * monthly, MAX_WELCOME - base - premiumAmount);
  const extra = premium === true ? premiumAmount : 0;
  return { base, months, age, extra, total: base + age + extra, monthly };
}

// src/policy.js
var features = {
  signup: "\u062A\u0633\u062C\u064A\u0644 \u0644\u0627\u0639\u0628\u064A\u0646 \u062C\u062F\u062F",
  tap: "\u062C\u0645\u0639 \u0627\u0644\u0639\u0645\u0644\u0627\u062A \u0628\u0627\u0644\u0646\u0642\u0631",
  card: "\u062A\u0631\u0642\u064A\u0629 \u0627\u0644\u0628\u0637\u0627\u0642\u0627\u062A",
  combo: "\u062B\u0644\u0627\u062B\u064A\u0629 \u0627\u0644\u064A\u0648\u0645",
  boost: "\u0634\u0631\u0627\u0621 \u0627\u0644\u062A\u0639\u0632\u064A\u0632\u0627\u062A",
  refill: "\u0634\u062D\u0646 \u0627\u0644\u0637\u0627\u0642\u0629",
  turbo: "\u0627\u0644\u062A\u0648\u0631\u0628\u0648",
  day: "\u0647\u062F\u064A\u0629 \u0627\u0644\u062D\u0636\u0648\u0631",
  box: "\u0635\u0646\u062F\u0648\u0642 \u0627\u0644\u062D\u0638",
  wheel: "\u0639\u062C\u0644\u0629 \u0627\u0644\u062D\u0638",
  play: "\u062C\u0648\u0644\u0627\u062A \u0633\u0642\u0648\u0637 \u0627\u0644\u0639\u0645\u0644\u0627\u062A",
  puzzle: "\u0644\u063A\u0632 \u0627\u0644\u0628\u0637\u0627\u0642\u0627\u062A",
  task: "\u0627\u0644\u0645\u0647\u0627\u0645 \u0627\u0644\u0623\u0633\u0627\u0633\u064A\u0629",
  social: "\u0645\u0647\u0627\u0645 \u062A\u064A\u0644\u064A\u062C\u0631\u0627\u0645",
  channel: "\u0645\u0647\u0645\u0629 \u0627\u0644\u0642\u0646\u0627\u0629 \u0627\u0644\u0631\u0626\u064A\u0633\u064A\u0629",
  referral: "\u062A\u0633\u062C\u064A\u0644 \u0625\u062D\u0627\u0644\u0627\u062A \u062C\u062F\u064A\u062F\u0629",
  share: "\u0627\u0633\u062A\u0644\u0627\u0645 \u062D\u0635\u0635 \u0627\u0644\u062F\u0639\u0648\u0627\u062A",
  team: "\u0645\u0631\u0627\u062D\u0644 \u0627\u0644\u0641\u0631\u064A\u0642",
  pass: "\u0645\u0631\u0627\u062D\u0644 \u0627\u0644\u0645\u0648\u0633\u0645",
  wallet: "\u0631\u0628\u0637 \u0645\u062D\u0641\u0638\u0629 TON"
};
var kinds = { name: "\u0627\u0644\u0627\u0633\u0645", bio: "\u0627\u0644\u0646\u0628\u0630\u0629", story: "\u0627\u0644\u0642\u0635\u0629", channel: "\u0639\u0636\u0648\u064A\u0629 \u0642\u0646\u0627\u0629", gift: "\u0647\u062F\u064A\u0629" };
var taskLabels = [
  "\u0647\u062F\u064A\u0629 \u0627\u0644\u064A\u0648\u0645",
  "50 \u0646\u0642\u0631\u0629",
  "\u062A\u0637\u0648\u064A\u0631 \u0628\u0637\u0627\u0642\u0629",
  "\u062C\u0648\u0644\u0629 \u0633\u0642\u0648\u0637",
  "200 \u0646\u0642\u0631\u0629",
  "\u0623\u0648\u0644 100 \u0646\u0642\u0631\u0629",
  "3 \u0628\u0637\u0627\u0642\u0627\u062A",
  "1000 \u0641\u064A \u0627\u0644\u0633\u0627\u0639\u0629",
  "\u062D\u0636\u0648\u0631 \u0623\u0633\u0628\u0648\u0639",
  "1000 \u0646\u0642\u0631\u0629",
  "16 \u0628\u0637\u0627\u0642\u0629",
  "48 \u0628\u0637\u0627\u0642\u0629",
  "500000 \u0646\u0642\u0637\u0629"
];
var policyDefaults = () => ({
  v: 0,
  drop: { end: 0, left: 0 },
  maintenance: false,
  disabled: [],
  banner: "",
  channel: "",
  rules: {},
  cards: {},
  quests: [
    { id: "q1", kind: "name", title: "", target: "Slarcoin", amount: 5e3, active: true, end: 0 },
    { id: "q2", kind: "bio", title: "", target: "Slarcoin", amount: 8e3, active: true, end: 0 },
    { id: "q3", kind: "story", title: "", target: "", amount: 12e3, active: true, end: 0 }
  ]
});
var fields = {
  base: ["\u0647\u062F\u064A\u0629 \u0627\u0644\u062A\u0633\u062C\u064A\u0644", 5e3, 5e3, 5e4],
  monthly: ["\u0644\u0643\u0644 \u0634\u0647\u0631 \u0645\u0646 \u0627\u0644\u0639\u0645\u0631", 575, 1, 1500],
  premium: ["\u0645\u0643\u0627\u0641\u0623\u0629 Premium", 5e3, 1, 25e3],
  startTickets: ["\u062A\u0630\u0627\u0643\u0631 \u0627\u0644\u0628\u062F\u0627\u064A\u0629", 5, 0, 1e3],
  referral: ["\u0644\u0643\u0644 \u0625\u062D\u0627\u0644\u0629 \u062C\u062F\u064A\u062F\u0629", 5e3, 0, 1e7],
  percent: ["\u062D\u0635\u0629 \u0627\u0644\u062F\u0627\u0639\u064A %", 10, 0, 100],
  tap: ["\u0642\u0648\u0629 \u0627\u0644\u0646\u0642\u0631\u0629", 1, 1, 100],
  power: ["\u0633\u0639\u0629 \u0627\u0644\u0637\u0627\u0642\u0629", 1e3, 100, 1e5],
  regen: ["\u0627\u0644\u0634\u062D\u0646 \u0641\u064A \u0627\u0644\u062B\u0627\u0646\u064A\u0629", 1, 1, 1e3],
  refills: ["\u0634\u062D\u0646\u0627\u062A \u064A\u0648\u0645\u064A\u0629", 3, 1, 100],
  turbos: ["\u0645\u0631\u0627\u062A \u0627\u0644\u062A\u0648\u0631\u0628\u0648", 3, 1, 100],
  turbo: ["\u0645\u062F\u0629 \u0627\u0644\u062A\u0648\u0631\u0628\u0648 \u0628\u0627\u0644\u062B\u0648\u0627\u0646\u064A", 15, 5, 300],
  orbit: ["\u0623\u0633\u0627\u0633 \u0645\u0643\u0627\u0641\u0623\u0629 \u0627\u0644\u062F\u0648\u0631\u0629", 500, 1, 1e6],
  orbitCap: ["\u0623\u0642\u0635\u0649 \u0645\u0643\u0627\u0641\u0623\u0629 \u0644\u0644\u062F\u0648\u0631\u0629", 2500, 1, 1e6],
  combo: ["\u062B\u0644\u0627\u062B\u064A\u0629 \u0627\u0644\u064A\u0648\u0645", 15e4, 1, 1e8],
  puzzle: ["\u0644\u063A\u0632 \u0627\u0644\u0628\u0637\u0627\u0642\u0627\u062A", 15e3, 1, 1e8],
  channel: ["\u0645\u0647\u0645\u0629 \u0627\u0644\u0642\u0646\u0627\u0629", 5e3, 1, 1e8],
  wheelHours: ["\u0641\u0627\u0635\u0644 \u0627\u0644\u0639\u062C\u0644\u0629 \u0628\u0627\u0644\u0633\u0627\u0639\u0627\u062A", 6, 1, 168],
  boxHours: ["\u0641\u0627\u0635\u0644 \u0627\u0644\u0635\u0646\u062F\u0648\u0642 \u0628\u0627\u0644\u0633\u0627\u0639\u0627\u062A", 4, 1, 168],
  arcadeCoin: ["\u0639\u0645\u0644\u0629 \u0641\u064A \u0627\u0644\u0644\u0639\u0628\u0629", 50, 1, 5e3],
  arcadeGem: ["\u062C\u0648\u0647\u0631\u0629 \u0641\u064A \u0627\u0644\u0644\u0639\u0628\u0629", 200, 1, 1e4],
  arcadeBomb: ["\u062E\u0635\u0645 \u0627\u0644\u0642\u0646\u0628\u0644\u0629", 150, 1, 1e4],
  costRise: ["\u0632\u064A\u0627\u062F\u0629 \u0623\u0648\u0644 15 \u0645\u0633\u062A\u0648\u0649 %", 55, 10, 75],
  decade: ["\u0632\u064A\u0627\u062F\u0629 \u0643\u0644 10 \u0645\u0633\u062A\u0648\u064A\u0627\u062A %", 25, 5, 60],
  rateRise: ["\u0639\u0627\u0626\u062F \u0625\u0636\u0627\u0641\u064A \u0644\u0644\u0645\u0633\u062A\u0648\u0649 %", 35, 0, 100],
  auto: ["\u0631\u0628\u062D \u0645\u0633\u062A\u0648\u0649 \u0627\u0644\u062A\u062C\u0645\u064A\u0639", 300, 1, 1e5]
};
var array = (key, labels, values, lo = 1, hi = 1e8) => values.forEach(
  (v, i) => fields[key + i] = [Array.isArray(labels) ? labels[i] : labels + " " + (i + 1), v, lo, hi]
);
array("boost", ["\u0627\u0644\u0646\u0642\u0631\u0629", "\u0633\u0639\u0629 \u0627\u0644\u0637\u0627\u0642\u0629", "\u0627\u0644\u0634\u062D\u0646", "\u0627\u0644\u062A\u062C\u0645\u064A\u0639"], [1e3, 1500, 2500, 5e3], 1, 1e6);
array("daily", "\u0627\u0644\u064A\u0648\u0645", [1e3, 2500, 5e3, 7500, 12e3, 2e4, 5e4]);
array("box", "\u0627\u0644\u0635\u0646\u062F\u0648\u0642", [500, 1e3, 1500, 2500, 5e3, 1e4]);
array("prize", "\u0627\u0644\u062C\u0627\u0626\u0632\u0629", [1e3, 2500, -2, 5e3, 500, 1e4, -3, 25e3], -100, 99999);
array(
  "quest",
  taskLabels,
  [500, 1200, 2e3, 1500, 3e3, 2500, 6e3, 1e4, 2e4, 15e3, 5e4, 2e5, 5e4],
  0
);
array(
  "rank",
  ["\u0627\u0644\u0641\u0636\u064A", "\u0627\u0644\u0630\u0647\u0628\u064A", "\u0627\u0644\u0628\u0644\u0627\u062A\u064A\u0646\u064A", "\u0627\u0644\u0645\u0627\u0633\u064A", "\u0627\u0644\u062E\u0628\u064A\u0631", "\u0627\u0644\u0623\u0633\u0637\u0648\u0631\u064A", "\u0627\u0644\u062E\u0627\u0631\u0642", "\u0627\u0644\u0639\u0645\u0644\u0627\u0642", "\u0627\u0644\u0643\u0648\u0646\u064A"],
  [1e4, 5e4, 15e4, 5e5, 15e5, 5e6, 15e6, 5e7, 15e7],
  1,
  1e12
);
array("pass", "\u0645\u0643\u0627\u0641\u0623\u0629 \u0627\u0644\u0645\u0631\u062D\u0644\u0629", [1500, 5e3, 1e4, 25e3, 5e4]);
array("team", "\u0645\u0643\u0627\u0641\u0623\u0629 \u0627\u0644\u0641\u0631\u064A\u0642", [3e3, 12e3, 2e4, 5e4, 15e4]);
array("friend", "\u0635\u062F\u064A\u0642 \u0646\u0634\u0637", [1, 3, 5, 10, 25], 1, 1e5);
[500, 10, 20, 5e3, 7].forEach(
  (v, i) => fields["score" + i] = [
    ["\u0627\u0644\u0646\u0642\u0631\u0627\u062A", "\u0627\u0644\u0628\u0637\u0627\u0642\u0627\u062A", "\u0627\u0644\u0645\u0647\u0627\u0645", "\u0631\u0628\u062D \u0627\u0644\u0633\u0627\u0639\u0629", "\u0623\u064A\u0627\u0645 \u0627\u0644\u062D\u0636\u0648\u0631"][i],
    v,
    1,
    [1e7, 48, 1e4, 1e7, 365][i]
  ]
);
var defaults = Object.fromEntries(Object.entries(fields).map(([key, f]) => [key, f[1]]));
var visibleQuest = (q, now) => q.active && (!q.end || q.end > now);

// src/game.js
function gameFor(policy = policyDefaults()) {
  const rules2 = { ...defaults, ...policy.rules };
  const off2 = (key) => policy.disabled.includes(key);
  const values = (key, n) => Array.from({ length: n }, (_, i) => rules2[key + i]);
  const reward2 = (months, premium) => reward(months, premium, rules2);
  const HOUR2 = 36e5, DAY2 = 24 * HOUR2;
  const day2 = (now) => Math.floor(now / DAY2);
  const fmt2 = (n, exact = false) => {
    if (exact || Math.abs(n) < 1e6) return String(n);
    const [scale, suffix] = [
      [1e15, "Q"],
      [1e12, "T"],
      [1e9, "B"],
      [1e6, "M"]
    ].find(([limit]) => Math.abs(n) >= limit);
    const amount = Math.floor(Math.abs(n) / (scale / 100)) / 100;
    return (n < 0 ? "-" : "") + amount + suffix;
  };
  function clock2(ms) {
    const s = Math.max(0, Math.ceil(ms / 1e3));
    return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((n) => String(n).padStart(2, "0")).join(":");
  }
  const ranks2 = [0, ...values("rank", 9)];
  const rank2 = (s) => ranks2.findLastIndex((n) => s.earned >= n);
  const streak2 = values("daily", 7), boxes2 = values("box", 6), prizes2 = values("prize", 8);
  const pass2 = values("pass", 5).map((v, i) => [rules2["score" + i], v]);
  const team2 = values("team", 5).map((v, i) => [rules2["friend" + i], v]);
  const items2 = [
    ["gloves", 600, 140],
    ["thunder", 1400, 320],
    ["reflex", 3200, 720],
    ["gauntlet", 7500, 1650],
    ["ton_liq", 900, 210],
    ["dex_arb", 2200, 510],
    ["staking", 5e3, 1180],
    ["whale", 12e3, 2850],
    ["dojo", 1100, 260],
    ["reactor", 2800, 640],
    ["bounty", 6500, 1520],
    ["overclock", 16e3, 3800],
    ["genesis", 2500, 620],
    ["vip_node", 6e3, 1450],
    ["airdrop_x", 15e3, 3600],
    ["quantum", 32e3, 7800],
    ...[
      [850, 190],
      [1850, 420],
      [4300, 990],
      [9300, 2190],
      [750, 170],
      [2400, 560],
      [5700, 1340],
      [13500, 3200],
      [1200, 265],
      [3e3, 700],
      [7300, 1750],
      [17200, 4100],
      [1600, 375],
      [3900, 930],
      [8900, 2100],
      [23e3, 5580],
      [2100, 510],
      [5300, 1270],
      [10800, 2570],
      [25800, 6250],
      [2700, 640],
      [6100, 1480],
      [13800, 3300],
      [27500, 6780],
      [3100, 750],
      [7450, 1800],
      [16800, 3980],
      [33900, 8360],
      [4100, 980],
      [9800, 2350],
      [21e3, 5080],
      [4e4, 9900]
    ].map(([cost3, rate3], i) => ["plus" + (i + 16), cost3, rate3])
  ].map(([id, cost3, rate3], i) => ({ id, cost: cost3, rate: rate3, i, group: Math.floor(i / 4), ...policy.cards[i] }));
  const MAX_LEVEL2 = 100;
  function cost2(i, l) {
    if (l >= MAX_LEVEL2) return 0;
    if (l < 15) return Math.floor(items2[i].cost * (1 + rules2.costRise / 100) ** l);
    const steps = l - 14;
    return Math.floor(
      items2[i].cost * (1 + rules2.costRise / 100) ** 14 * (1 + steps / 10) ** 3 * (1 + rules2.decade / 100) ** (Math.floor((l + 1) / 10) - 1)
    );
  }
  const rate2 = (i, l) => l ? Math.floor(items2[i].rate * (l + (l - 1) * (rules2.rateRise / 100))) : 0;
  const boostCost2 = (i, l) => rules2["boost" + i] * 2 ** l;
  const boostMax2 = [20, 15, 8, 12];
  const REFERRAL2 = rules2.referral;
  const pieces2 = (s, group) => s.levels.slice(group * 4, group * 4 + 4).filter(Boolean).length;
  const complete2 = (s, group) => pieces2(s, group) === 4;
  const offlineHours2 = (s) => complete2(s, 7) ? 4 : 3;
  const boxExtra2 = (s) => complete2(s, 8) ? 1500 : 0;
  const dailyTickets2 = (s) => complete2(s, 9) ? 3 : 2;
  const refills2 = (s) => rules2.refills + Number(complete2(s, 10));
  const turboSeconds2 = (s) => rules2.turbo + (complete2(s, 11) ? 5 : 0);
  const perTap2 = (s) => rules2.tap + s.boosts[0] + (complete2(s, 4) ? 2 : 0);
  const capacity2 = (s) => rules2.power + s.boosts[1] * 500 + (complete2(s, 5) ? 500 : 0);
  const charge2 = (s) => rules2.regen + s.boosts[2] + Number(complete2(s, 6));
  const energy2 = (s, now) => Math.min(capacity2(s), s.energy + Math.max(0, Math.floor((now - s.energyAt) / 1e3)) * charge2(s));
  const pph2 = (s) => s.levels.reduce((n, l, i) => n + rate2(i, l), rules2.auto * s.boosts[3]);
  const owned2 = (s) => s.levels.filter(Boolean).length;
  const income2 = (s, now) => Math.floor(Math.min(offlineHours2(s), Math.max(0, (now - s.seen) / HOUR2)) * pph2(s));
  const dailyIndex2 = (s, now) => day2(now) - s.daily <= 1 ? (s.series - Number(s.daily === day2(now))) % 7 : 0;
  const tierColors2 = [
    "#c487ff",
    "#5ed8ff",
    "#56e6b0",
    "#ffb750",
    "#ff8065",
    "#49e5e5",
    "#fd81d9",
    "#c3defe",
    "#ffca6d",
    "#ff9fbc",
    "#b1e877",
    "#99a8ff"
  ];
  const comboPrize2 = rules2.combo;
  const expiry2 = (s, now) => (day2(now) + 1) * DAY2 - now;
  const chain2 = (s, now) => now - s.tapTime < 2200 ? s.chain : 0;
  const multiplier2 = (n) => Math.min(5, 1 + Math.floor(n / 15));
  function select(seed, n, count) {
    const pool = Array.from({ length: n }, (_, i) => i);
    return Array.from({ length: count }, () => {
      seed = Math.imul(1664525, seed) + 1013904223 >>> 0;
      return pool.splice(seed % pool.length, 1)[0];
    });
  }
  const combo2 = (now) => select(day2(now) + 589, items2.length, 3);
  const puzzle2 = (now) => select(day2(now) + 937, items2.length, 3);
  const comboReady2 = (s, now) => combo2(now).every((i) => s.levels[i] === MAX_LEVEL2 || today2(s, now).cards.includes(i));
  const today2 = (s, now) => s.d.day === day2(now) ? s.d : {
    day: day2(now),
    taps: 0,
    cards: [],
    done: [],
    games: 0,
    turbos: 0,
    refills: 0,
    puzzle: 0,
    solved: false,
    combo: false
  };
  const tasks2 = (s, now) => {
    const d = today2(s, now);
    return [
      ["checkin", +(s.daily === day2(now)), 1, 500, "day"],
      ["tap50", d.taps, 50, 1200, "home"],
      ["cardDay", d.cards.length, 1, 2e3, "cards"],
      ["play", d.games, 1, 1500, "play"],
      ["tap200", d.taps, 200, 3e3, "home"],
      ["first", s.taps, 100, 2500, "home"],
      ["collect", owned2(s), 3, 6e3, "cards"],
      ["mine", pph2(s), 1e3, 1e4, "cards"],
      ["week", s.best, 7, 2e4, "day"],
      ["tapk", s.taps, 1e3, 15e3, "home"],
      ["allcards", owned2(s), 16, 5e4, "cards"],
      ["fullDeck", owned2(s), items2.length, 2e5, "cards"],
      ["elite", s.earned, 5e5, 5e4, "home"]
    ].map(([id, value, goal, amount, target], i) => ({
      id,
      value,
      goal,
      amount: rules2["quest" + i] ?? amount,
      target,
      daily: i < 5,
      complete: value >= goal,
      done: (i < 5 ? d.done : s.done).includes(id)
    })).filter((t) => t.amount > 0 && !off2("task"));
  };
  const challenges2 = (s) => [s.taps, owned2(s), s.questCount, pph2(s), s.best].map((value, i) => ({
    value,
    goal: pass2[i][0],
    prize: pass2[i][1],
    target: ["home", "cards", "tasks", "cards", "day"][i],
    claimed: s.passes.includes(i)
  }));
  function createState2(months, premium, now) {
    const gift = reward2(months, premium);
    return {
      rev: 0,
      intro: true,
      gift,
      created: now,
      balance: gift.total,
      earned: gift.total,
      seen: now,
      energy: rules2.power,
      energyAt: now,
      boosts: [0, 0, 0, 0],
      levels: Array(items2.length).fill(0),
      d: today2({ d: {} }, now),
      taps: 0,
      chain: 0,
      tapTime: 0,
      allowance: 32,
      turbo: 0,
      daily: -2,
      series: 0,
      best: 0,
      box: 0,
      wheel: 0,
      tickets: rules2.startTickets,
      game: null,
      bestGame: 0,
      done: [],
      questCount: 0,
      passes: [],
      teams: [],
      shared: 0,
      paid: 0,
      log: [["welcome", gift.total, now]]
    };
  }
  const GAME_TIME2 = 16e3;
  function drops2(seed) {
    return Array.from({ length: 30 }, (_, i) => {
      const next = () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296;
      const r = next();
      return {
        i,
        at: i * 460,
        x: 9 + next() * 82,
        value: r < 0.14 ? -rules2.arcadeBomb : r < 0.35 ? rules2.arcadeGem : rules2.arcadeCoin
      };
    });
  }
  function gameScore2(seed, picks) {
    const list = drops2(seed);
    return picks.reduce((n, i) => Math.max(0, n + list[i].value), 0);
  }
  function play2(prev, action, now, context = {}) {
    const { type, id } = action;
    const { random = Math.random, active = 0, shares = 0, premium = false } = context;
    let s = { ...prev, d: { ...today2(prev, now) }, rev: prev.rev + 1 };
    if (s.levels.length < items2.length)
      s.levels = [...s.levels, ...Array(items2.length - s.levels.length).fill(0)];
    let event = { type, amount: 0 };
    const log = (key, n) => {
      s.log = [[key, n, now], ...s.log].slice(0, 30);
    };
    const credit = (n, shareable = false) => {
      s.balance += n;
      s.earned += n;
      if (shareable) s.shared += n;
    };
    const passive = income2(s, now);
    const hourly = pph2(s);
    if (!hourly || now - s.seen >= offlineHours2(s) * HOUR2) s.seen = now;
    else if (passive) s.seen += passive * HOUR2 / hourly;
    if (passive) {
      credit(passive, true);
      if (passive >= 100) log("income", passive);
      event.passive = passive;
    }
    const start = s.balance;
    const fail2 = (error = "invalid") => ({ state: prev, error });
    if (off2(type) || type === "card" && items2[id]?.paused) return fail2("paused");
    switch (type) {
      case "sync": {
        if (premium && !s.gift.extra) {
          const added = Math.max(0, Math.min(rules2.premium, MAX_WELCOME - s.gift.total));
          s.gift = { ...s.gift, extra: added, total: s.gift.total + added };
          credit(added);
          log("premium", added);
          event.premium = added;
        }
        break;
      }
      case "onboard": {
        if (!s.intro || s.gift.total !== s.gift.base + s.gift.age + s.gift.extra) return fail2();
        s.intro = false;
        event.receipt = {
          giftTotal: s.gift.total,
          months: s.gift.months,
          premium: !!s.gift.extra,
          gifts: context.gifts ?? null,
          rank: rank2(s)
        };
        break;
      }
      // انتهى التحقق من الحساب وظهر التطبيق. تُرفض قبل أخذ مكافأة الترحيب
      case "enter":
        if (s.intro) return fail2();
        break;
      case "tap": {
        if (!Number.isInteger(id) || id < 1 || id > 40) return fail2();
        const budget = Math.min(40, s.allowance + Math.max(0, now - s.tapTime) * 0.014);
        const turbo = now < s.turbo;
        const amount = perTap2(s);
        let power = energy2(s, now);
        let c = chain2(s, now), accepted = 0;
        for (let i = 0; i < Math.min(id, Math.floor(budget)); i++) {
          if (!turbo && power < amount) break;
          if (!turbo) power -= amount;
          accepted++;
          s.d.taps++;
          s.taps++;
          c++;
          credit(amount * multiplier2(c) * (turbo ? 5 : 1), true);
          if (s.taps % 50 === 0) {
            const bonus = Math.min(rules2.orbitCap, rules2.orbit + Math.floor(s.taps / 50) * 50);
            credit(bonus, true);
            s.tickets++;
            log("orbit", bonus);
            event.bonus = bonus;
          }
        }
        if (!accepted) return fail2(budget < 1 ? "slow" : "empty");
        s.chain = c;
        s.tapTime = now;
        s.allowance = budget - accepted;
        s.energyAt = now;
        s.energy = power;
        break;
      }
      case "day":
        if (s.daily === day2(now)) return fail2();
        credit(streak2[dailyIndex2(s, now)]);
        s.tickets += dailyTickets2(s);
        s.series = day2(now) - s.daily === 1 ? s.series + 1 : 1;
        s.best = Math.max(s.series, s.best);
        s.daily = day2(now);
        break;
      case "box":
        if (now < s.box) return fail2();
        credit(boxes2[Math.floor(random() * boxes2.length)] + boxExtra2(s));
        s.box = now + rules2.boxHours * HOUR2;
        s.tickets++;
        break;
      case "wheel": {
        if (now < s.wheel && s.tickets < 1) return fail2("noTickets");
        if (now < s.wheel) s.tickets--;
        else s.wheel = now + rules2.wheelHours * HOUR2;
        const idx = Math.floor(random() * prizes2.length), val = prizes2[idx];
        event.index = idx;
        if (val < 0) {
          s.tickets -= val;
          event.tickets = -val;
        } else credit(val);
        break;
      }
      case "card": {
        if (!Number.isInteger(id) || !items2[id]) return fail2();
        const l = s.levels[id], pay = cost2(id, l);
        if (l >= MAX_LEVEL2 || pay > s.balance) return fail2("funds");
        s.levels = [...s.levels];
        s.levels[id]++;
        s.balance -= pay;
        if (!s.d.cards.includes(id)) s.d.cards = [...s.d.cards, id];
        break;
      }
      case "combo":
        if (s.d.combo || !comboReady2(s, now)) return fail2();
        s.d.combo = true;
        credit(comboPrize2);
        s.tickets += 3;
        break;
      case "boost": {
        if (!Number.isInteger(id) || !boostMax2[id]) return fail2();
        const l = s.boosts[id], pay = boostCost2(id, l);
        if (l >= boostMax2[id] || pay > s.balance) return fail2("funds");
        s.energy = energy2(s, now) + (id === 1 ? 500 : 0);
        s.energyAt = now;
        s.boosts = [...s.boosts];
        s.boosts[id]++;
        s.balance -= pay;
        break;
      }
      case "refill":
        if (s.d.refills >= refills2(s) || energy2(s, now) === capacity2(s)) return fail2();
        s.d.refills++;
        s.energy = capacity2(s);
        s.energyAt = now;
        break;
      case "turbo":
        if (s.d.turbos >= rules2.turbos || now < s.turbo) return fail2();
        s.d.turbos++;
        s.turbo = now + 1e3 * turboSeconds2(s);
        break;
      case "social": {
        const quest = context.quest;
        if (!quest || quest.id !== id || s.done.includes(id) || s.pending?.includes(id)) return fail2();
        if (context.review) {
          s.pending = [...s.pending || [], id];
          event.review = true;
        } else {
          credit(quest.amount);
          s.done = [...s.done, id];
          s.questCount++;
        }
        break;
      }
      case "channel":
        if (!context.member || s.done.includes("channel")) return fail2();
        credit(rules2.channel);
        s.tickets += 2;
        s.questCount++;
        s.done = [...s.done, "channel"];
        break;
      case "task": {
        const t = tasks2(s, now).find((x) => x.id === id);
        if (!t || t.done || !t.complete) return fail2();
        credit(t.amount);
        s.tickets++;
        s.questCount++;
        if (t.daily) s.d.done = [...s.d.done, id];
        else s.done = [...s.done, id];
        break;
      }
      case "pass":
      case "team": {
        const personal = type === "pass", list = personal ? pass2 : team2, key = personal ? "passes" : "teams";
        const value = personal ? challenges2(s)[id]?.value : active;
        if (!Number.isInteger(id) || !list[id] || s[key].includes(id) || value < list[id][0]) return fail2();
        s[key] = [...s[key], id];
        credit(list[id][1]);
        s.tickets += 2;
        break;
      }
      case "share": {
        const total = shares + (context.flat ?? (context.count ?? 0) * REFERRAL2);
        if (total <= s.paid) return fail2();
        credit(total - s.paid);
        s.paid = total;
        break;
      }
      case "puzzle":
        if (s.d.solved || s.d.puzzle >= 3 || !Array.isArray(id) || id.length !== 3 || new Set(id).size !== 3 || !id.every((n) => Number.isInteger(n) && n >= 0 && n < items2.length))
          return fail2();
        s.d.puzzle++;
        s.d.solved = (context.dailyCards?.cards ?? puzzle2(now)).every((v, i) => v === id[i]);
        if (s.d.solved) {
          s.d.matched = [...id];
          credit(context.dailyCards?.amount ?? rules2.puzzle);
          s.tickets += 2;
        }
        event.solved = s.d.solved;
        break;
      case "play":
        if (s.tickets < 1) return fail2("noTickets");
        if (s.game && s.game.start + GAME_TIME2 > now) return fail2();
        s.tickets--;
        s.game = { seed: Math.floor(1e8 * random()), start: now };
        break;
      case "finish":
        if (!s.game || now < s.game.start + GAME_TIME2 || now > s.game.start + GAME_TIME2 + 9e4 || !Array.isArray(id) || id.length > 30 || new Set(id).size !== id.length || !id.every((n) => Number.isInteger(n) && n >= 0 && n < 30))
          return fail2();
        credit(gameScore2(s.game.seed, id), true);
        s.game = null;
        s.d.games++;
        s.bestGame = Math.max(s.bestGame, s.balance - start);
        break;
      default:
        return fail2();
    }
    event.amount = s.balance - start;
    if (!event.review && !["tap", "sync", "play", "onboard", "enter"].includes(type)) log(type, event.amount);
    return { state: s, event };
  }
  return {
    HOUR: HOUR2,
    day: day2,
    fmt: fmt2,
    clock: clock2,
    ranks: ranks2,
    rank: rank2,
    streak: streak2,
    boxes: boxes2,
    prizes: prizes2,
    pass: pass2,
    team: team2,
    items: items2,
    MAX_LEVEL: MAX_LEVEL2,
    cost: cost2,
    rate: rate2,
    boostCost: boostCost2,
    boostMax: boostMax2,
    REFERRAL: REFERRAL2,
    pieces: pieces2,
    complete: complete2,
    offlineHours: offlineHours2,
    boxExtra: boxExtra2,
    dailyTickets: dailyTickets2,
    refills: refills2,
    turboSeconds: turboSeconds2,
    perTap: perTap2,
    capacity: capacity2,
    charge: charge2,
    energy: energy2,
    pph: pph2,
    owned: owned2,
    income: income2,
    dailyIndex: dailyIndex2,
    tierColors: tierColors2,
    comboPrize: comboPrize2,
    expiry: expiry2,
    chain: chain2,
    multiplier: multiplier2,
    combo: combo2,
    puzzle: puzzle2,
    comboReady: comboReady2,
    today: today2,
    tasks: tasks2,
    challenges: challenges2,
    createState: createState2,
    GAME_TIME: GAME_TIME2,
    drops: drops2,
    gameScore: gameScore2,
    play: play2,
    DAY: DAY2,
    rules: rules2,
    off: off2
  };
}
var {
  HOUR,
  day,
  fmt,
  clock,
  ranks,
  rank,
  streak,
  boxes,
  prizes,
  pass,
  team,
  items,
  MAX_LEVEL,
  cost,
  rate,
  boostCost,
  boostMax,
  REFERRAL,
  pieces,
  complete,
  offlineHours,
  boxExtra,
  dailyTickets,
  refills,
  turboSeconds,
  perTap,
  capacity,
  charge,
  energy,
  pph,
  owned,
  income,
  dailyIndex,
  tierColors,
  comboPrize,
  expiry,
  chain,
  multiplier,
  combo,
  puzzle,
  comboReady,
  today,
  tasks,
  challenges,
  createState,
  GAME_TIME,
  drops,
  gameScore,
  play,
  DAY,
  rules,
  off
} = gameFor();

// netlify/lib/daily.js
var dailyKey = (now) => "s11:daily-cards:" + day(now);
var readDaily = (raw) => raw && raw !== "posting" ? JSON.parse(raw) : null;
var publicDaily = (raw) => {
  const d = readDaily(raw);
  return d ? { day: d.day, link: d.link, amount: d.amount } : null;
};
async function postCards(db, env, a, now, channel, g) {
  const k = dailyKey(now);
  if (!channel || g.off("puzzle")) return { error: "setup" };
  if (a.day !== day(now) || a.channel !== channel || a.amount !== g.rules.puzzle || (day(now) + 1) * DAY - now < 15e3)
    return { error: "conflict" };
  if (!Array.isArray(a.cards) || a.cards.length !== 3 || new Set(a.cards).size !== 3 || !a.cards.every((i) => Number.isInteger(i) && i >= 0 && i < g.items.length))
    return { error: "invalid" };
  if (typeof a.photo !== "string" || a.photo.length > 57e4 || !a.photo.startsWith("/9j/") || !/^[A-Za-z0-9+/]+=*$/.test(a.photo))
    return { error: "invalid" };
  let bytes;
  try {
    bytes = Uint8Array.from(atob(a.photo), (c) => c.charCodeAt(0));
  } catch {
    return { error: "invalid" };
  }
  if (bytes.at(-2) !== 255 || bytes.at(-1) !== 217) return { error: "invalid" };
  const form = new FormData();
  form.append("chat_id", "@" + channel);
  form.append("photo", new Blob([bytes], { type: "image/jpeg" }), "Slarcoin-daily.jpg");
  form.append(
    "caption",
    "\u{1F0CF} \u0644\u063A\u0632 \u0627\u0644\u0628\u0637\u0627\u0642\u0627\u062A \u2022 " + new Date(now).toISOString().slice(0, 10) + "\n\u0627\u062E\u062A\u0631 \u0627\u0644\u0628\u0637\u0627\u0642\u0627\u062A \u0627\u0644\u062B\u0644\u0627\u062B \u062D\u0633\u0628 \u0627\u0644\u0623\u0631\u0642\u0627\u0645 \u2460 \u2461 \u2462. \u0644\u062F\u064A\u0643 3 \u0645\u062D\u0627\u0648\u0644\u0627\u062A \u062D\u062A\u0649 \u0645\u0646\u062A\u0635\u0641 \u0627\u0644\u0644\u064A\u0644 UTC.\n\nMatch the three cards in numbered order before 00:00 UTC. Three tries, no upgrades needed."
  );
  form.append(
    "reply_markup",
    JSON.stringify({
      inline_keyboard: [
        [{ text: "\u062D\u0644\u0651 \u0627\u0644\u0644\u063A\u0632  \u2022  Play", url: env.TELEGRAM_APP_URL + "?startapp=cards_" + day(now) }]
      ]
    })
  );
  const [lock] = await db([["SET", k, "posting", "EX", 60, "NX"]]);
  if (!lock) return { error: "already" };
  let res;
  try {
    res = await (await fetch("https://api.telegram.org/bot" + env.BOT_TOKEN + "/sendPhoto", {
      method: "POST",
      body: form,
      signal: AbortSignal.timeout(7800)
    })).json();
  } catch {
    return { error: "uncertain" };
  }
  if (!res?.ok || !Number.isSafeInteger(res.result?.message_id)) {
    await db([["DEL", k]]);
    return { error: "postFailed" };
  }
  const published = {
    day: day(now),
    link: "https://t.me/" + channel + "/" + res.result.message_id,
    cards: a.cards,
    amount: a.amount
  };
  await db([["SET", k, JSON.stringify(published), "EX", 172800]]);
  return { published };
}

// netlify/lib/control.js
var OWNER = "6669520092";
var prefix = "s11:";
var K = (key) => prefix + key;
var output = (payload, status = 200) => Response.json(payload, { status, headers: { "cache-control": "private, no-store" } });
var fail = (error = "invalid", status = 422) => output({ error }, status);
var keyID = (id) => typeof id === "string" && /^[1-9]\d{0,15}$/.test(id);
var validChannel = (str) => /^[A-Za-z][\w]{4,31}$/.test(str);
var int = (v, min, max) => Number.isSafeInteger(v) && v >= min && v <= max;
var clean = (v, max = 160) => typeof v === "string" && v.length <= max && !/[\u0000-\u001F\u202A-\u202E\u2066-\u2069]/u.test(v);
var map = (v) => v && typeof v === "object" && !Array.isArray(v);
var nameKey = (v) => K("handle:" + v.toLowerCase());
var profileOf = (user, now) => ({
  name: [user.first_name, user.last_name].filter(Boolean).join(" ").slice(0, 96),
  handle: (user.username || "").slice(0, 32),
  language: (user.language_code || "").slice(0, 16),
  premium: user.is_premium === true,
  at: now
});
var settings = (raw) => raw ? JSON.parse(raw) : policyDefaults();
var defaultChannel = (env) => validChannel(env.TELEGRAM_CHANNEL || "") ? env.TELEGRAM_CHANNEL : "";
var readPolicy = async (db) => (await db([["GET", K("control")]]))[0];
function validPolicy(p, old, now) {
  if (!map(p) || !Array.isArray(p.disabled) || !map(p.cards) || !map(p.rules) || !Array.isArray(p.quests) || typeof p.maintenance !== "boolean" || !clean(p.banner, 180) || !(p.channel === "" || validChannel(p.channel)) || p.disabled.some((k) => !Object.hasOwn(features, k)) || p.quests.length > 40)
    return null;
  const next = {
    ...policyDefaults(),
    v: old.v + 1,
    maintenance: p.maintenance,
    banner: p.banner.trim(),
    channel: p.channel,
    disabled: [...new Set(p.disabled)],
    quests: []
  };
  for (const [k, v] of Object.entries(p.rules)) {
    if (!Object.hasOwn(fields, k) || !int(v, fields[k][2], fields[k][3]) || k.startsWith("prize") && v === 0)
      return null;
    if (fields[k][1] !== v) next.rules[k] = v;
  }
  for (const [k, c] of Object.entries(p.cards)) {
    if (!/^(0|[1-9]\d?)$/.test(k) || Number(k) >= 48 || !map(c) || !int(c.cost, 1, 1e6) || !int(c.rate, 1, 1e5) || typeof c.paused !== "boolean")
      return null;
    next.cards[k] = { cost: c.cost, rate: c.rate, paused: c.paused };
  }
  const g = gameFor(next);
  if (g.rules.orbit > g.rules.orbitCap || [g.ranks, g.team.map((x) => x[0])].some((a) => a.some((v, i) => i > 0 && v <= a[i - 1])))
    return null;
  for (const q of p.quests) {
    if (!map(q) || !Object.hasOwn(kinds, q.kind) || !clean(q.title, 65) || !clean(q.target, 80) || !int(q.amount, 1, 1e8) || typeof q.active !== "boolean" || !int(q.end, 0, 41024448e5))
      return null;
    const target = q.target.trim();
    if (["name", "bio"].includes(q.kind) && !target || q.kind === "channel" && !validChannel(target) || ["story", "gift"].includes(q.kind) && target)
      return null;
    const prior = old.quests.find((x) => x.id === q.id);
    if (q.id !== "" && (!prior || prior.kind !== q.kind || next.quests.some((x) => x.id === q.id)))
      return null;
    next.quests.push({
      id: prior?.id || "q" + crypto.randomUUID().slice(0, 12),
      kind: q.kind,
      title: q.title.trim(),
      target,
      amount: q.amount,
      active: q.active,
      end: q.end
    });
  }
  const timer = p.timerChange;
  next.drop = old.drop || { end: 0, left: 0 };
  if (timer) {
    const { mode, value } = timer;
    if (mode === "set" && int(value, now + 1e4, now + 999 * DAY)) next.drop = { end: value, left: 0 };
    else if (mode === "delay" && int(value, 1, 999 * 24 * 60))
      next.drop = { end: now + value * 6e4, left: 0 };
    else if (mode === "pause" && next.drop.end > now) next.drop = { end: 0, left: next.drop.end - now };
    else if (mode === "resume" && next.drop.left > 0) next.drop = { end: now + next.drop.left, left: 0 };
    else if (mode === "clear") next.drop = { end: 0, left: 0 };
    else return null;
  }
  return next;
}
var recentKey = K("recent");
var queueKey = K("reviews");
function touch(uid, now, view) {
  const commands = [
    ["ZADD", recentKey, now, uid],
    ["ZADD", K("day:" + day(now)), now, uid],
    ["EXPIRE", K("day:" + day(now)), 9 * 86400]
  ];
  if (view) commands.push(["SET", K("view:" + uid), view, "EX", 90]);
  return commands;
}
function activity(uid, evt) {
  const entry = JSON.stringify({ uid, ...evt });
  return [
    ["LPUSH", K("feed"), entry],
    ["LTRIM", K("feed"), 0, 199],
    ["LPUSH", K("events:" + uid), entry],
    ["LTRIM", K("events:" + uid), 0, 59]
  ];
}
var ACCOUNT_WRITE = `
if (redis.call('GET',KEYS[1]) or '')~=ARGV[1] then return 0 end
if ARGV[7]~='' and (redis.call('HGET',KEYS[4],ARGV[7]) or '')~=ARGV[8] then return 0 end
redis.call('SET',KEYS[1],ARGV[2])
redis.call('ZADD',KEYS[6],ARGV[9],ARGV[5])
if ARGV[6]=='ban' then redis.call('ZADD',KEYS[3],ARGV[4],ARGV[5]) end
if ARGV[6]=='unban' then redis.call('ZREM',KEYS[3],ARGV[5]) end
if ARGV[7]~='' then redis.call('HDEL',KEYS[4],ARGV[7]) redis.call('ZREM',KEYS[5],ARGV[7]) end
redis.call('LPUSH',KEYS[2],ARGV[3])
redis.call('LTRIM',KEYS[2],0,4999)
return 1`;
var POLICY_WRITE = `
if (redis.call('GET',KEYS[1]) or '')~=ARGV[1] then return 0 end
redis.call('SET',KEYS[1],ARGV[2])
redis.call('LPUSH',KEYS[2],ARGV[3])
redis.call('LTRIM',KEYS[2],0,4999)
return 1`;
function summary(uid, a, seen, view, g) {
  const s = a.state;
  return {
    uid,
    ...a.profile,
    seen: Number(seen) || a.profile?.at || 0,
    view,
    last: a.last,
    banned: !!a.banned,
    balance: s.balance,
    created: s.created,
    earned: s.earned,
    taps: s.taps,
    rank: g.rank(s)
  };
}
async function profiles(db, ids, g) {
  if (!ids.length) return [];
  const [rows, views2, ...times] = await db([
    ["MGET", ...ids.map((x) => K("user:" + x))],
    ["MGET", ...ids.map((x) => K("view:" + x))],
    ...ids.map((x) => ["ZSCORE", recentKey, x])
  ]);
  return rows.map((a, i) => a && summary(ids[i], JSON.parse(a), times[i], views2[i], g)).filter(Boolean);
}
async function control(db, auth, a, now, issued, env) {
  if (String(auth.user.id) !== OWNER) return fail("forbidden", 403);
  if (now - issued > 36e5) return fail("expired", 401);
  const raw = await readPolicy(db), policy = settings(raw), g = gameFor(policy);
  const { op, uid } = a;
  const offset = int(a.offset, 0, 1e8) ? a.offset : 0;
  const audit = { by: OWNER, at: now, op };
  if (op === "cardPost" || op === "publishCards") {
    const channel = policy.channel || defaultChannel(env);
    if (op === "publishCards") {
      const result = await postCards(db, env, a, now, channel, g);
      if (result.error) return fail(result.error, ["already", "conflict"].includes(result.error) ? 409 : 422);
      await db([
        [
          "LPUSH",
          K("audit"),
          JSON.stringify({ ...audit, kind: "publishCards", link: result.published.link })
        ],
        ["LTRIM", K("audit"), 0, 4999]
      ]);
      return output(result);
    }
    const [saved] = await db([["GET", dailyKey(now)]]);
    return output({ policy, channel, now, published: readDaily(saved), posting: saved === "posting" });
  }
  if (op === "dashboard") {
    const [users, online, banned, pending, feed, top, ...days] = await db([
      ["ZCARD", recentKey],
      ["ZCOUNT", recentKey, now - 9e4, "+inf"],
      ["ZCARD", K("banned")],
      ["ZCARD", queueKey],
      ["LRANGE", K("feed"), 0, 11],
      ["ZREVRANGE", recentKey, 0, 4],
      ...Array.from({ length: 7 }, (_, i) => ["ZCARD", K("day:" + (day(now) - 6 + i))])
    ]);
    return output({
      policy,
      channel: defaultChannel(env),
      now,
      users,
      online,
      banned,
      pending,
      days,
      feed: feed.map(JSON.parse),
      players: await profiles(db, top, g)
    });
  }
  if (op === "users") {
    const q = typeof a.q === "string" ? a.q.trim().replace(/^@/, "").slice(0, 40) : "";
    let ids, total;
    if (q) {
      const id = keyID(q) ? q : validChannel(q) ? (await db([["GET", nameKey(q)]]))[0] : null;
      ids = id ? [id] : [];
    } else {
      const key2 = {
        banned: K("banned"),
        new: K("joined"),
        leaders: K("leaders"),
        today: K("day:" + day(now))
      }[a.filter];
      const list = typeof key2 === "string" ? key2 : recentKey;
      [ids, total] = await db([
        ["ZREVRANGE", list, offset, offset + 19],
        ["ZCARD", list]
      ]);
    }
    const players = (await profiles(db, ids, g)).filter(
      (x) => !q || x.uid === q || x.handle?.toLowerCase() === q.toLowerCase()
    );
    return output({ players, total: total ?? players.length, now });
  }
  if (op === "history" || op === "feed") {
    const key2 = K(op === "history" ? "audit" : "feed");
    const [log2, total] = await db([
      ["LRANGE", key2, offset, offset + 19],
      ["LLEN", key2]
    ]);
    return output({ log: log2.map(JSON.parse), total, now });
  }
  if (op === "queue") {
    const [ids, total] = await db([
      ["ZRANGE", queueKey, offset, offset + 19],
      ["ZCARD", queueKey]
    ]);
    const reviews = ids.length ? (await db([["HMGET", K("proofs"), ...ids]]))[0].filter(Boolean).map(JSON.parse) : [];
    return output({ reviews, total, now });
  }
  if (op === "save") {
    if (policy.v !== a.v) return fail("conflict", 409);
    const next = validPolicy(a.policy, policy, now);
    if (!next) return fail();
    const changed = Object.keys(policy).filter(
      (k) => k !== "v" && JSON.stringify(policy[k]) !== JSON.stringify(next[k])
    );
    const log2 = { ...audit, v: next.v, changed, details: {} };
    for (const key2 of changed) {
      if (["rules", "cards"].includes(key2)) {
        log2.details[key2] = {};
        for (const k of /* @__PURE__ */ new Set([...Object.keys(policy[key2]), ...Object.keys(next[key2])])) {
          if (JSON.stringify(policy[key2][k]) !== JSON.stringify(next[key2][k]))
            log2.details[key2][k] = [policy[key2][k], next[key2][k]];
        }
      } else if (key2 === "quests") log2.details[key2] = [policy.quests, next.quests];
      else log2.details[key2] = [policy[key2], next[key2]];
    }
    const [saved] = await db([
      [
        "EVAL",
        POLICY_WRITE,
        2,
        K("control"),
        K("audit"),
        raw || "",
        JSON.stringify(next),
        JSON.stringify(log2)
      ]
    ]);
    return saved === 1 ? output({ policy: next }) : fail("conflict", 409);
  }
  if (op === "index") {
    const cursor = typeof a.cursor === "string" && /^\d{1,20}$/.test(a.cursor) ? a.cursor : "0";
    const [[next, keys]] = await db([["SCAN", cursor, "MATCH", K("user:*"), "COUNT", 60]]);
    if (keys.length) {
      const [values] = await db([["MGET", ...keys]]);
      const writes = values.flatMap((row, i) => {
        if (!row) return [];
        const id = keys[i].split(":").pop(), { state: s2, profile } = JSON.parse(row);
        return [
          ["ZADD", recentKey, "NX", profile?.at || s2.log?.[0]?.[2] || s2.created, id],
          ["ZADD", K("joined"), "NX", s2.created, id],
          ["ZADD", K("leaders"), "NX", s2.earned, id]
        ];
      });
      if (writes.length) await db(writes);
    }
    return output({ cursor: String(next), found: keys.length });
  }
  if (!keyID(uid)) return fail();
  const key = K("user:" + uid);
  const [text] = await db([["GET", key]]);
  if (!text) return fail("missing", 404);
  const account = JSON.parse(text), s = account.state;
  if (op === "record") {
    const [seen, view, events, count, stats, refs] = await db([
      ["ZSCORE", recentKey, uid],
      ["GET", K("view:" + uid)],
      ["LRANGE", K("events:" + uid), 0, 59],
      ["ZCARD", K("members:" + uid)],
      ["HMGET", K("stats:" + uid), "active", "shares", "flatDelta"],
      ["ZREVRANGE", K("members:" + uid), 0, 39]
    ]);
    return output({
      player: summary(uid, account, seen, view, g),
      s,
      ref: account.ref,
      refs,
      banReason: account.banReason,
      events: events.map(JSON.parse),
      count,
      active: Number(stats[0] || 0),
      shares: Number(stats[1] || 0),
      flat: count * 5e3 + Number(stats[2] || 0),
      now
    });
  }
  if (!["review", "mutate"].includes(op)) return fail();
  const { reason, kind, n, index } = a;
  if (!clean(reason, 160) || reason.trim().length < 3) return fail("reason");
  if (op === "mutate" && a.rev !== s.rev) return fail("conflict", 409);
  let proofKey = "", proofText = "";
  const before = { balance: s.balance, tickets: s.tickets }, log = { ...audit, uid, reason: reason.trim(), kind, before };
  if (op === "review") {
    if (!["accept", "reject"].includes(kind) || typeof a.id !== "string" || !s.pending?.includes(a.id))
      return fail("conflict", 409);
    proofKey = uid + ":" + a.id;
    [proofText] = await db([["HGET", K("proofs"), proofKey]]);
    if (!proofText) return fail("conflict", 409);
    const proof = JSON.parse(proofText);
    if (proof.token !== a.token || s.done.includes(a.id)) return fail("conflict", 409);
    if (kind === "accept" && account.banned) return fail("banned");
    log.quest = proof.quest;
    s.pending = s.pending.filter((id) => id !== a.id);
    if (kind === "accept") {
      s.done.push(a.id);
      s.questCount++;
      s.balance += proof.quest.amount;
      s.earned += proof.quest.amount;
    }
    s.verdicts = { ...s.verdicts, [a.id]: kind === "accept" ? "" : reason.trim() };
  } else if (kind === "ban" || kind === "unban") {
    if (uid === OWNER || !!account.banned === (kind === "ban")) return fail();
    account.banned = kind === "ban";
    account.banReason = account.banned ? reason.trim() : "";
    if (!account.banned) s.seen = now;
  } else if (["credit", "debit", "addTickets", "removeTickets"].includes(kind)) {
    const t = kind.endsWith("Tickets");
    if (!int(n, 1, t ? 1e5 : 1e12)) return fail();
    const delta = ["debit", "removeTickets"].includes(kind) ? -n : n;
    if (t) s.tickets += delta;
    else {
      s.balance += delta;
      if (delta > 0) s.earned += delta;
    }
    if (s.tickets < 0 || s.balance < 0) return fail("funds");
  } else if (kind === "energy") {
    if (!int(n, 0, g.capacity(s))) return fail();
    log.from = g.energy(s, now);
    log.to = n;
    s.energy = n;
    s.energyAt = now;
  } else if (kind === "level" || kind === "boost") {
    const target = kind === "level" ? s.levels : s.boosts;
    if (!int(index, 0, kind === "level" ? 47 : 3) || !int(n, 0, kind === "level" ? 100 : g.boostMax[index]))
      return fail();
    while (s.levels.length < 48) s.levels.push(0);
    log.index = index;
    log.from = target[index];
    log.to = n;
    const accrual = g.income(s, now);
    s.balance += accrual;
    s.earned += accrual;
    s.seen = now;
    target[index] = n;
  } else if (kind === "resetTimers") {
    s.box = 0;
    s.wheel = 0;
    s.turbo = 0;
    s.d.refills = 0;
    s.d.turbos = 0;
  } else return fail();
  if (![s.balance, s.earned, s.tickets].every(Number.isSafeInteger)) return fail();
  log.after = { balance: s.balance, tickets: s.tickets };
  s.rev++;
  s.log = [[op === "review" ? kind : "admin", s.balance - before.balance, now], ...s.log].slice(0, 30);
  const [ok] = await db([
    [
      "EVAL",
      ACCOUNT_WRITE,
      6,
      key,
      K("audit"),
      K("banned"),
      K("proofs"),
      queueKey,
      K("leaders"),
      text,
      JSON.stringify(account),
      JSON.stringify(log),
      now,
      uid,
      kind,
      proofKey,
      proofText,
      s.earned
    ]
  ]);
  if (ok !== 1) return fail("conflict", 409);
  return output({ ok: true, rev: s.rev });
}

// netlify/lib/social.js
async function telegram(env, method, params) {
  const res = await fetch("https://api.telegram.org/bot" + env.BOT_TOKEN + "/" + method, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
    signal: AbortSignal.timeout(4400)
  });
  const info = await res.json();
  if (!info.ok) throw Error("telegram");
  return info.result;
}
async function memberOf(channel, user, env) {
  const result = await telegram(env, "getChatMember", { chat_id: "@" + channel, user_id: user.id });
  return ["member", "administrator", "creator"].includes(result.status) || result.status === "restricted" && result.is_member === true;
}
var norm = (text) => text.normalize("NFKC").replace(/[\u200B-\u200F]/g, "").toLowerCase().trim();
async function checkQuest(policy, action, user, now, s, env) {
  const q = policy.quests.find((x) => x.id === action.id && visibleQuest(x, now));
  if (!q || policy.disabled.includes("social") || s.done.includes(q.id) || s.pending?.includes(q.id))
    return { error: "invalid" };
  const context = { quest: q };
  if (q.kind === "name") {
    const name = [user.first_name, user.last_name].filter(Boolean).join(" ");
    if (!norm(name).includes(norm(q.target))) return { error: "name" };
  } else if (q.kind === "bio") {
    if (action.consent !== true) return { error: "invalid" };
    let chat;
    try {
      chat = await telegram(env, "getChat", { chat_id: user.id });
    } catch {
    }
    if (chat?.id === user.id && chat.type === "private" && typeof chat.bio === "string") {
      if (!norm(chat.bio).includes(norm(q.target))) return { error: "bio" };
    } else if (user.username) {
      context.review = true;
    } else return { error: "privateBio" };
  } else if (q.kind === "story") {
    const match = typeof action.link === "string" && action.link.trim().match(/^https:\/\/t\.me\/([a-zA-Z0-9_]{1,32})\/s\/([1-9]\d{0,14})$/);
    if (!match || !user.username || match[1].toLowerCase() !== user.username.toLowerCase())
      return { error: "story" };
    context.review = true;
  } else if (q.kind === "channel") {
    try {
      if (!await memberOf(q.target, user, env)) return { error: "membership" };
    } catch {
      return { error: "channelError" };
    }
  } else if (q.kind !== "gift") return { error: "invalid" };
  if (context.review)
    context.proof = {
      uid: String(user.id),
      handle: user.username,
      name: user.first_name,
      at: now,
      token: crypto.randomUUID(),
      quest: q,
      link: q.kind === "story" ? action.link.trim() : "https://t.me/" + user.username
    };
  return context;
}

// netlify/functions/play.js
async function verify(data, token, now) {
  if (typeof data !== "string" || !token || data.length > 12288) return null;
  const p = new URLSearchParams(data);
  const hash = p.get("hash");
  if (!/^[a-f0-9]{64}$/.test(hash) || Array.from(p.keys()).length !== new Set(p.keys()).size) return null;
  p.delete("hash");
  const check = Array.from(p, ([k, v]) => k + "=" + v).sort().join("\n");
  const encode = (text) => new TextEncoder().encode(text);
  const key = (bytes, usage) => crypto.subtle.importKey("raw", bytes, { name: "HMAC", hash: "SHA-256" }, false, [usage]);
  const seed = await key(encode("WebAppData"), "sign");
  const secret = await crypto.subtle.sign("HMAC", seed, encode(token));
  const signature = Uint8Array.from(hash.match(/../g), (pair) => parseInt(pair, 16));
  if (!await crypto.subtle.verify("HMAC", await key(secret, "verify"), signature, encode(check)))
    return null;
  const age = now / 1e3 - Number(p.get("auth_date"));
  if (!Number.isFinite(age) || age > 86400 || age < -60) return null;
  let user;
  try {
    user = JSON.parse(p.get("user"));
  } catch {
    return null;
  }
  if (!Number.isSafeInteger(user?.id) || user.id < 1 || user.is_bot) return null;
  const ref = p.get("start_param")?.match(/^ref_([1-9][0-9]{0,15})$/)?.[1];
  return { user, ref: ref && ref !== String(user.id) ? ref : "" };
}
async function pipeline(env, commands) {
  const url = env.UPSTASH_REDIS_REST_URL || env.KV_REST_API_URL;
  const token = env.UPSTASH_REDIS_REST_TOKEN || env.KV_REST_API_TOKEN;
  const response = await fetch(url.replace(/\/$/, "") + "/pipeline", {
    method: "POST",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify(commands),
    signal: AbortSignal.timeout(5e3)
  });
  if (!response.ok) throw new Error("storage");
  return (await response.json()).map((r) => {
    if (r.error) throw new Error("storage");
    return r.result;
  });
}
var COMMIT = `
local stored=redis.call('GET',KEYS[1])
if (stored or '')~=ARGV[1] or (redis.call('GET',KEYS[6]) or '')~=ARGV[10] then return 0 end
local ref=ARGV[4]
local joining=ARGV[16]=='1'
if joining and (redis.call('EXISTS',KEYS[2])==0 or redis.call('ZSCORE',KEYS[8],ref)) then return -1 end
if ARGV[11]~='' and redis.call('HEXISTS',KEYS[9],ARGV[11])==1 then return 0 end
redis.call('SET',KEYS[1],ARGV[2])
if ref~='' then
  redis.call('ZADD',KEYS[3],ARGV[5],ARGV[3])
  redis.call('HSET',KEYS[4],ARGV[3],ARGV[6])
  if joining then
    redis.call('HSET',KEYS[7],ARGV[3],ARGV[9])
    redis.call('HINCRBY',KEYS[5],'flatDelta',tonumber(ARGV[9])-5000)
  end
  if ARGV[7]=='1' then redis.call('HINCRBY',KEYS[5],'active',1) end
  if tonumber(ARGV[8])>0 then redis.call('HINCRBY',KEYS[5],'shares',ARGV[8]) end
end
if ARGV[11]~='' then
 redis.call('HSET',KEYS[9],ARGV[11],ARGV[12])
 redis.call('ZADD',KEYS[10],ARGV[13],ARGV[11])
end
redis.call('ZADD',KEYS[11],ARGV[14],ARGV[3])
redis.call('ZADD',KEYS[12],ARGV[15],ARGV[3])
return 1`;
var views = new Set(
  "home tasks cards friends airdrop settings languages welcome profile wallet ranks history sets card boost wheel play day box puzzle about social offline qr bulletin intro".split(
    " "
  )
);
function handler(req) {
  return handle(req, process.env);
}
async function handle(req, env, store) {
  const redis = store ?? ((commands) => pipeline(env, commands));
  if (req.method !== "POST") return output({ error: "method" }, 405);
  if (!env.BOT_TOKEN || !store && !(env.UPSTASH_REDIS_REST_URL || env.KV_REST_API_URL) || !store && !(env.UPSTASH_REDIS_REST_TOKEN || env.KV_REST_API_TOKEN) || !/^https:\/\/t\.me\/[A-Za-z0-9_]+(?:\/[A-Za-z0-9_]+)?$/.test(env.TELEGRAM_APP_URL || ""))
    return output({ error: "config" }, 503);
  try {
    const payload = await req.text();
    if (payload.length > 6e5) return output({ error: "invalid" }, 413);
    let body;
    try {
      body = JSON.parse(payload);
    } catch {
      return output({ error: "invalid" }, 400);
    }
    if (payload.length > 5e4 && !(body?.action?.type === "admin" && body.action.op === "publishCards"))
      return output({ error: "invalid" }, 413);
    const now = Date.now(), auth = await verify(body?.initData, env.BOT_TOKEN, now);
    if (!auth) return output({ error: "auth" }, 401);
    const { action, rev } = body;
    if (!action || typeof action.type !== "string") return output({ error: "invalid" }, 400);
    const { user } = auth, uid = String(user.id), owner = uid === OWNER;
    if (action.type === "admin")
      return await control(
        redis,
        auth,
        action,
        now,
        Number(new URLSearchParams(body.initData).get("auth_date")) * 1e3,
        env
      );
    const key = K("user:" + uid), list = action.type === "sync", ping = action.type === "presence";
    const needsDaily = list || ping || action.type === "puzzle";
    const [old, raw, ...rest] = await redis([
      ["GET", key],
      ["GET", K("control")],
      ...needsDaily ? [["GET", dailyKey(now)]] : [],
      ...ping ? [] : [
        ["HMGET", K("stats:" + uid), "shares", "active", "flatDelta"],
        ["ZCARD", K("members:" + uid)],
        ...list ? [["ZREVRANGE", K("members:" + uid), 0, 39, "WITHSCORES"]] : []
      ]
    ]);
    const daily = needsDaily ? rest.shift() : null;
    const [stats, count, top] = rest;
    const account = old ? JSON.parse(old) : null, policy = settings(raw);
    if (account?.banned) return fail("banned", 403);
    if (!owner && (policy.maintenance || !account && policy.disabled.includes("signup")))
      return fail(policy.maintenance ? "maintenance" : "signup", 403);
    if (ping) {
      if (!account || !views.has(action.view)) return fail();
      await redis(touch(uid, now, action.view));
      return output({ v: policy.v, rev: account.state.rev, now, dailyCards: publicDaily(daily) });
    }
    const g = gameFor(policy);
    const ctx = {
      premium: user.is_premium === true,
      shares: Number(stats[0] || 0),
      active: Number(stats[1] || 0),
      count,
      flat: count * 5e3 + Number(stats[2] || 0),
      random: () => crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296
    };
    const prev = account?.state ?? g.createState(estimateMonths(user.id, now), ctx.premium, now);
    if (!list && (!account || rev !== prev.rev)) return fail("conflict", 409);
    if (!list && body.version !== void 0 && body.version !== policy.v) return fail("conflict", 409);
    const channel = g.off("channel") ? "" : policy.channel || defaultChannel(env);
    const denied = (error) => output({ error, state: prev, now }, 422);
    if (action.type === "puzzle") {
      ctx.dailyCards = readDaily(daily);
      if (!ctx.dailyCards || action.day !== g.day(now) || action.day !== ctx.dailyCards.day)
        return denied("roundClosed");
    }
    if (action.type === "channel") {
      if (!channel || prev.done.includes("channel")) return denied("invalid");
      try {
        ctx.member = await memberOf(channel, user, env);
        if (!ctx.member) return denied("membership");
      } catch {
        return denied("channelError");
      }
    }
    if (action.type === "social") {
      const verify2 = await checkQuest(policy, action, user, now, prev, env);
      if (verify2.error) return denied(verify2.error);
      Object.assign(ctx, verify2);
    }
    if (action.type === "onboard" && prev.intro) {
      try {
        const result = await telegram(env, "getUserGifts", {
          user_id: user.id,
          exclude_unlimited: true,
          exclude_limited: true,
          limit: 1
        });
        if (Number.isSafeInteger(result?.total_count) && result.total_count >= 0)
          ctx.gifts = result.total_count;
      } catch {
      }
    }
    const next = g.play(prev, action, now, ctx);
    if (next.error) return denied(next.error);
    const { state, event } = next;
    if (![state.earned, state.balance, state.shared].every(Number.isSafeInteger)) return denied("invalid");
    let ref = account ? account.ref : g.off("referral") ? "" : auth.ref;
    let refPending = account ? account.refPending === true : !!ref;
    const profile = profileOf(user, now), name = (user.first_name || "Pilot").slice(0, 40);
    const units = account?.commissionUnits ?? prev.shared * 10;
    const commissionUnits = units + (state.shared - prev.shared) * g.rules.percent;
    const totalShare = Math.floor(commissionUnits / 100);
    const last = {
      type: !account ? "join" : action.type,
      amount: state.balance - (account ? prev.balance : 0),
      at: now
    };
    if (action.type === "tap") last.n = state.taps - prev.taps;
    if (["card", "boost", "task", "social", "team", "pass"].includes(action.type)) last.id = action.id;
    const save = () => {
      const joining = refPending && action.type === "enter";
      const waiting = refPending && !joining;
      const activated = state.taps >= 50 && (joining || prev.taps < 50);
      return redis([
        [
          "EVAL",
          COMMIT,
          12,
          key,
          K("user:" + ref),
          K("members:" + ref),
          K("names:" + ref),
          K("stats:" + ref),
          K("control"),
          K("bases:" + ref),
          K("banned"),
          K("proofs"),
          K("reviews"),
          K("leaders"),
          K("joined"),
          old || "",
          JSON.stringify({
            ...account,
            state,
            ref,
            refPending: waiting,
            profile,
            commissionUnits,
            last: list && account?.last ? account.last : last
          }),
          uid,
          waiting ? "" : ref,
          totalShare,
          name,
          activated ? "1" : "0",
          joining ? totalShare : totalShare - Math.floor(units / 100),
          g.REFERRAL,
          raw || "",
          ctx.review ? uid + ":" + action.id : "",
          ctx.review ? JSON.stringify(ctx.proof) : "",
          now,
          state.earned,
          state.created,
          joining ? "1" : ""
        ]
      ]);
    };
    let [saved] = await save();
    if (saved === -1) {
      ref = "";
      refPending = false;
      [saved] = await save();
    }
    if (saved !== 1) return fail("conflict", 409);
    const team2 = { count, shares: ctx.shares, active: ctx.active, flat: ctx.flat };
    const ids = list ? top.filter((_, i) => !(i % 2)) : [];
    const queries = [
      ...ids.length ? [
        ["HMGET", K("names:" + uid), ...ids],
        ["HMGET", K("bases:" + uid), ...ids]
      ] : [],
      ...touch(uid, now),
      ...profile.handle ? [["SET", K("handle:" + profile.handle.toLowerCase()), uid]] : [],
      ...list && account && !event.premium && !event.passive ? [] : activity(uid, { ...last, name: profile.name })
    ];
    const [names, bases] = await redis(queries);
    if (list)
      team2.rows = ids.length ? names.map((name2, i) => ({ name: name2, share: Number(top[i * 2 + 1]), base: Number(bases[i] ?? 5e3) })) : [];
    return output({
      state,
      event,
      team: team2,
      now,
      // تطلب من الواجهة إرسال enter عند ظهور الصفحة الرئيسية
      pendingEntry: refPending && action.type !== "enter",
      newPlayer: !account,
      name,
      channel,
      app: env.TELEGRAM_APP_URL,
      userId: uid,
      premium: ctx.premium,
      ...list ? {
        dailyCards: publicDaily(daily),
        policy: {
          ...policy,
          quests: policy.quests.filter((q) => q.active || state.pending?.includes(q.id))
        },
        ...owner ? { owner: true } : {}
      } : {}
    });
  } catch {
    return fail("unavailable", 503);
  }
}
export {
  COMMIT,
  handler as default,
  handle,
  verify
};
