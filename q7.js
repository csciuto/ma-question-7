// Pure logic: town rows → the measures, correlations and groups the page shows. No DOM.

// The measures, in page order. log: correlations, groups and the chart use the log of it.
const MEASURES = ['healey_margin', 'owner_pct', 'median_income', 'density', 'miles_to_boston', 'median_age', 'pct_25_34', 'pct_ba'];
// the correlation table's rows and columns, in its order
const MATRIX = ['owner_pct', 'healey_margin', 'pct_25_34', 'median_age', 'median_income', 'density', 'miles_to_boston', 'pct_ba', 'q7_margin'];
const LOGGED = new Set(['median_income', 'density']);

// Each town's margins (points) and measures. Leaves out towns with under 50 households or no income estimate
// (Gosnold and Monroe).
function derive(towns, ages, edu = []) {
  const age = new Map(ages.map((a) => [a.town, a])), ed = new Map(edu.map((e) => [e.town, e]));
  return towns
    .filter((t) => t.hh_occupied >= 50 && t.median_hh_income != null)
    .map((t) => {
      const yes = t.q7_yes, no = t.q7_no, gov = t.healey + t.minogue + t.gov_other, a = age.get(t.town), e = ed.get(t.town);
      return {
        town: t.town,
        q7_margin: 100 * (yes - no) / (yes + no),
        healey_margin: 100 * (t.healey - t.minogue) / gov,
        owner_pct: 100 * t.hh_owner / t.hh_occupied,
        median_income: t.median_hh_income,
        density: t.pop / t.land_sqmi,
        miles_to_boston: t.mi_to_boston,
        median_age: a ? a.median_age : null,
        pct_25_34: a ? 100 * a.pop_25_34 / a.pop_total : null,
        pct_ba: e ? 100 * e.ba_plus / e.pop_25_plus : null,
        q7_yes: yes,
        q7_no: no,
        q7_votes: yes + no,
      };
    });
}

const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
function pearson(x, y) {
  const mx = mean(x), my = mean(y);
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < x.length; i++) { sxy += (x[i] - mx) * (y[i] - my); sxx += (x[i] - mx) ** 2; syy += (y[i] - my) ** 2; }
  return sxy / Math.sqrt(sxx * syy);
}
// correlation of a and b holding c constant, from the three pairwise r's
const partial = (rab, rac, rbc) => (rab - rac * rbc) / Math.sqrt((1 - rac ** 2) * (1 - rbc ** 2));

// Pearson r of each measure with the Q7 margin across towns (unweighted), partial r holding the Healey margin
// constant, and (except for Healey and owner-occupancy themselves) partial r holding both constant.
function stats(towns) {
  const q = towns.map((t) => t.q7_margin), h = towns.map((t) => t.healey_margin), o = towns.map((t) => t.owner_pct);
  const rqh = pearson(q, h), roh = pearson(o, h);
  const rqo_h = partial(pearson(q, o), rqh, roh);
  return MEASURES.map((measure) => {
    const x = towns.map((t) => (LOGGED.has(measure) ? Math.log(t[measure]) : t[measure]));
    const r = pearson(x, q), rxh = pearson(x, h);
    const partial_r = measure === 'healey_margin' ? null : partial(r, rxh, rqh);
    const partial_r_owner = measure === 'healey_margin' || measure === 'owner_pct' ? null
      : partial(partial_r, partial(pearson(x, o), rxh, roh), rqo_h);
    return { measure, r, partial_r, partial_r_owner, r_with_healey: rxh };
  });
}

// Share of the town-to-town variation in the Q7 margin explained by Healey's margin, owner-occupancy and both (%).
function summary(towns, st) {
  const by = Object.fromEntries(st.map((s) => [s.measure, s]));
  const r1 = by.healey_margin.r, r2 = by.owner_pct.r, r12 = by.owner_pct.r_with_healey;
  return {
    towns: towns.length,
    r2_healey: 100 * r1 * r1,
    r2_owner: 100 * r2 * r2,
    r2_combined: 100 * (r1 * r1 + r2 * r2 - 2 * r1 * r2 * r12) / (1 - r12 * r12),
    overlap_r2: 100 * r12 * r12,
  };
}

// Statewide totals summed over all 351 towns, and the share of Q7 voters living in towns that approved it.
function statewide(rawTowns) {
  let yes = 0, no = 0, yesTownVotes = 0, pop = 0, land = 0;
  for (const t of rawTowns) {
    yes += t.q7_yes; no += t.q7_no; pop += t.pop; land += t.land_sqmi;
    if (t.q7_yes > t.q7_no) yesTownVotes += t.q7_yes + t.q7_no;
  }
  return { towns: rawTowns.length, q7_yes: yes, q7_no: no, state_margin: 100 * (yes - no) / (yes + no), yes_town_voter_pct: 100 * yesTownVotes / (yes + no),
    density: pop / land };   // people per square mile of land, statewide
}

// For each measure: towns sorted by it and cut into ten groups of about a tenth of all Q7 votes each (a town is never
// split), with each group's vote-weighted average of the measure and combined margin.
function groups(towns, measure) {
  const log = LOGGED.has(measure);
  const sorted = towns.slice().sort((a, b) => a[measure] - b[measure]);
  const total = sorted.reduce((s, t) => s + t.q7_votes, 0);
  const g = Array.from({ length: 10 }, () => ({ yes: 0, no: 0, votes: 0, wx: 0, towns: 0 }));
  let cum = 0;
  for (const t of sorted) {
    const i = Math.min(9, Math.floor(10 * (cum + t.q7_votes / 2) / total));
    cum += t.q7_votes;
    g[i].yes += t.q7_yes; g[i].no += t.q7_no; g[i].votes += t.q7_votes; g[i].towns += 1;
    g[i].wx += t.q7_votes * (log ? Math.log(t[measure]) : t[measure]);
  }
  return g.filter((x) => x.votes).map((x, i) => {
    const avg = x.wx / x.votes;
    return { group: i + 1, x: log ? Math.exp(avg) : avg, q7_margin: 100 * (x.yes - x.no) / x.votes, votes: x.votes, towns: x.towns };
  });
}

// Pearson r across towns for every pair of measures (income and density logged): rows keyed by measure.
function matrix(towns) {
  const cols = MATRIX.map((k) => [k, towns.map((t) => (LOGGED.has(k) ? Math.log(t[k]) : t[k]))]);
  return Object.fromEntries(cols.map(([k, x]) => [k, Object.fromEntries(cols.map(([j, y]) => [j, pearson(x, y)]))]));
}

// Partisanship bands, by Healey's margin in points: the split under each chart that cites a partial r.
const BANDS = [
  { key: 'minogue', label: 'Minogue won', lo: -Infinity, hi: 0 },
  { key: 'h0', label: 'Healey +0 to 20', lo: 0, hi: 20 },
  { key: 'h20', label: 'Healey +20 to 40', lo: 20, hi: 40 },
  { key: 'h40', label: 'Healey +40 or more', lo: 40, hi: Infinity },
];
// For one measure: the towns in each band and r with the Q7 margin among them (logged where the measure is).
function bands(towns, measure) {
  const f = (t) => (LOGGED.has(measure) ? Math.log(t[measure]) : t[measure]);
  return BANDS.map((b) => {
    const g = towns.filter((t) => t.healey_margin >= b.lo && t.healey_margin < b.hi);
    return { ...b, towns: g, r: pearson(g.map(f), g.map((t) => t.q7_margin)) };
  });
}

// Towns split at Healey +20 and 65% owner-occupied, and how many in each approved Q7.
function overlap(towns) {
  const split = { owner_blue: (t) => t.healey_margin >= 20 && t.owner_pct >= 65, renter_blue: (t) => t.healey_margin >= 20 && t.owner_pct < 65,
    owner_other: (t) => t.healey_margin < 20 && t.owner_pct >= 65, renter_other: (t) => t.healey_margin < 20 && t.owner_pct < 65 };
  return Object.fromEntries(Object.entries(split).map(([k, test]) => {
    const g = towns.filter(test);
    return [k, { towns: g.length, approved: g.filter((t) => t.q7_margin > 0).length }];
  }));
}

// The value at the town where the running total of Q7 votes, sorted by the measure, passes half.
function median(towns, measure) {
  const sorted = towns.slice().sort((a, b) => a[measure] - b[measure]);
  const total = sorted.reduce((s, t) => s + t.q7_votes, 0);
  let cum = 0;
  for (const t of sorted) { cum += t.q7_votes; if (cum >= total / 2) return { value: t[measure], town: t.town }; }
  return null;
}

// Everything the page shows, from the two data files.
function analyze(rawTowns, ages, edu) {
  const towns = derive(rawTowns, ages, edu), st = stats(towns);
  return {
    towns, stats: Object.fromEntries(st.map((s) => [s.measure, s])), summary: summary(towns, st), statewide: statewide(rawTowns),
    overlap: overlap(towns), matrix: matrix(towns),
    // towns in the statewide totals but not the charts (Gosnold and Monroe), and their Q7 votes
    excluded: (() => {
      const kept = new Set(towns.map((t) => t.town)), out = rawTowns.filter((t) => !kept.has(t.town));
      return { towns: out.map((t) => t.town), count: out.length, votes: out.reduce((s, t) => s + t.q7_yes + t.q7_no, 0) };
    })(),
    groups: Object.fromEntries(MEASURES.map((m) => [m, groups(towns, m)])),
    medians: Object.fromEntries(['q7_margin', ...MEASURES].map((m) => [m, median(towns, m)])),
  };
}

// Town search: every word typed must start a word of the name ("n att" → North Attleborough, "bedford" → Bedford
// and New Bedford); failing that, the text anywhere in the name. Best first: exact, then the name's start, then the rest.
const norm = (x) => x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
function matchTowns(query, names, limit = 8) {
  const q = norm(query);
  if (!q) return [];
  const words = q.split(' ');
  const scored = [];
  for (const name of names) {
    const n = norm(name), nw = n.split(' ');
    let score = null;
    if (n === q) score = 0;
    else if (n.startsWith(q)) score = 1;
    else if (words.every((w) => nw.some((x) => x.startsWith(w)))) score = 2;
    else if (n.replace(/ /g, '').includes(q.replace(/ /g, ''))) score = 3;
    if (score != null) scored.push([score, name]);
  }
  return scored.sort((a, b) => a[0] - b[0] || a[1].localeCompare(b[1])).slice(0, limit).map((x) => x[1]);
}

// The picked town lives in the address: ?town=Fall%20River. Unknown names are ignored; case doesn't matter.
function readTown(search, names) {
  const t = new URLSearchParams(search).get('town');
  return t ? names.find((n) => n.toLowerCase() === t.trim().toLowerCase()) || null : null;
}
function writeTown(search, town) {
  const q = new URLSearchParams(search);
  if (town) q.set('town', town); else q.delete('town');
  const s = q.toString().replace(/\+/g, '%20');
  return s ? '?' + s : '';
}

// Number formats. Minus is a real minus sign.
const sign = (v) => (v > 0 ? '+' : v < 0 ? '−' : '');
const FMT = {
  int: (v) => Math.round(v).toLocaleString('en-US'),
  pct: (v) => Math.round(v) + '%',
  signed: (v) => sign(v) + Math.abs(v).toFixed(1),
  r: (v) => sign(v) + Math.abs(v).toFixed(2),
};

if (typeof module !== 'undefined') {
  module.exports = { matchTowns, readTown, writeTown, MEASURES, MATRIX, LOGGED, BANDS, bands, derive, pearson, partial, stats, summary, statewide, groups, overlap, matrix, median, analyze, FMT, sign };
}
