// Data and logic checks: run with `node --test`.
const test = require('node:test');
const assert = require('node:assert/strict');
const { TOWNS, AGES, EDU } = require('../data.js');
const q = require('../q7.js');

const A = q.analyze(TOWNS, AGES, EDU);

test('all 351 towns, in both files, with matching populations', () => {
  assert.equal(TOWNS.length, 351);
  assert.equal(new Set(TOWNS.map((t) => t.town)).size, 351);
  const age = new Map(AGES.map((a) => [a.town, a]));
  for (const t of TOWNS) {
    assert.ok(age.has(t.town), t.town);
    const e = EDU.find((x) => x.town === t.town);
    assert.ok(e && e.ba_plus <= e.pop_25_plus && e.pop_25_plus <= t.pop, t.town);
    assert.equal(age.get(t.town).pop_total, t.pop, t.town);
    assert.ok(t.hh_owner <= t.hh_occupied, t.town);
    assert.ok(t.q7_yes >= 0 && t.q7_no >= 0 && t.q7_yes + t.q7_no > 0, t.town);
  }
});

test('statewide Q7 totals, summed over every town', () => {
  assert.deepEqual([A.statewide.q7_yes, A.statewide.q7_no, A.statewide.towns], [1303375, 1321207, 351]);
  assert.equal(q.FMT.signed(A.statewide.state_margin), '−0.7');
  assert.equal(q.FMT.pct(A.statewide.yes_town_voter_pct), '40%');
});

test('Gosnold and Monroe are left out of the charts and correlations', () => {
  const names = new Set(A.towns.map((t) => t.town));
  assert.equal(A.towns.length, 349);
  assert.ok(!names.has('Gosnold') && !names.has('Monroe'));
  assert.deepEqual(A.excluded, { towns: ['Gosnold', 'Monroe'], count: 2, votes: 23 + 27 + 35 + 22 });
});

test('one town, worked by hand: Barnstable', () => {
  const t = A.towns.find((x) => x.town === 'Barnstable');
  assert.equal(t.q7_margin, 100 * (8984 - 12824) / (8984 + 12824));
  assert.equal(t.healey_margin, 100 * (11939 - 9591) / (11939 + 9591 + 646));
  assert.equal(t.owner_pct, 100 * 16219 / 21413);
  assert.equal(t.density, 49568 / 59.93);
  assert.equal(t.pct_25_34, 100 * 5182 / 49568);
});

test('correlations and variance explained, as the page states them', () => {
  const s = A.stats, f = q.FMT.r;
  assert.deepEqual([f(s.healey_margin.r), f(s.owner_pct.r), f(s.owner_pct.partial_r), f(s.owner_pct.r_with_healey)], ['+0.75', '−0.72', '−0.75', '−0.33']);
  assert.deepEqual([f(s.median_income.r), f(s.median_income.partial_r)], ['−0.18', '−0.42']);
  assert.deepEqual([f(s.density.r), f(s.density.partial_r)], ['+0.51', '+0.61']);
  assert.deepEqual([f(s.median_age.partial_r_owner), f(s.pct_25_34.partial_r_owner)], ['−0.06', '+0.25']);
  assert.deepEqual(['r2_healey', 'r2_owner', 'r2_combined', 'overlap_r2'].map((k) => q.FMT.pct(A.summary[k])), ['57%', '51%', '81%', '11%']);
  assert.equal(s.healey_margin.partial_r, null);
});

test('partial r matches a regression on residuals', () => {
  // partial r of owner-occupancy holding Healey constant = r of the two residuals after regressing each on Healey
  const h = A.towns.map((t) => t.healey_margin), y = A.towns.map((t) => t.q7_margin), x = A.towns.map((t) => t.owner_pct);
  const resid = (v) => {
    const mh = h.reduce((a, b) => a + b) / h.length, mv = v.reduce((a, b) => a + b) / v.length;
    let sxy = 0, sxx = 0;
    h.forEach((hi, i) => { sxy += (hi - mh) * (v[i] - mv); sxx += (hi - mh) ** 2; });
    return v.map((vi, i) => vi - mv - (sxy / sxx) * (h[i] - mh));
  };
  assert.ok(Math.abs(q.pearson(resid(x), resid(y)) - A.stats.owner_pct.partial_r) < 1e-9);
});

test('ten equal-voter groups that hold every vote, and the median voter', () => {
  const total = A.towns.reduce((s, t) => s + t.q7_votes, 0);
  for (const m of q.MEASURES) {
    const g = A.groups[m];
    assert.equal(g.length, 10, m);
    assert.equal(g.reduce((s, x) => s + x.votes, 0), total, m);
    assert.equal(g.reduce((s, x) => s + x.towns, 0), 349, m);
  }
  assert.equal(A.medians.q7_margin.town, 'Fall River');
  assert.equal(q.FMT.signed(A.medians.q7_margin.value), '−6.2');
});

test('deep-blue towns split by owner-occupancy', () => {
  assert.deepEqual(A.overlap.owner_blue, { towns: 132, approved: 33 });
  assert.deepEqual(A.overlap.renter_blue, { towns: 39, approved: 36 });
  assert.equal(Object.values(A.overlap).reduce((s, g) => s + g.towns, 0), 349);
});

test('the correlation table: symmetric, its Q7 column matches the plain r, and the renters text', () => {
  const M = A.matrix, f = q.FMT.r;
  for (const a of q.MATRIX) for (const b of q.MATRIX) assert.ok(Math.abs(M[a][b] - M[b][a]) < 1e-12, `${a} ${b}`);
  for (const m of q.MEASURES) assert.ok(Math.abs(M[m].q7_margin - A.stats[m].r) < 1e-12, m);
  assert.deepEqual([f(M.owner_pct.density), f(M.owner_pct.pct_25_34), f(M.owner_pct.median_income)], ['−0.66', '−0.62', '+0.40']);
  assert.deepEqual([f(M.healey_margin.pct_25_34), f(M.healey_margin.density), f(M.median_income.healey_margin)], ['−0.02', '+0.15', '+0.12']);
});

test('education: BA share, worked by hand and as the page states it', () => {
  const t = A.towns.find((x) => x.town === 'Barnstable');
  assert.equal(t.pct_ba, 100 * 15741 / 37419);
  const M = A.matrix, f = q.FMT.r;
  assert.deepEqual([f(A.stats.pct_ba.r), f(M.pct_ba.healey_margin), f(M.pct_ba.median_income), f(M.pct_ba.owner_pct), f(A.stats.pct_ba.partial_r)],
    ['+0.18', '+0.56', '+0.76', '+0.16', '−0.43']);
});

test('the split by partisanship: four bands that hold every town, matching the partial r story', () => {
  for (const m of q.MEASURES.filter((x) => x !== 'healey_margin')) {
    const b = q.bands(A.towns, m);
    assert.deepEqual(b.map((x) => x.towns.length), [77, 101, 87, 84], m);
  }
  const f = (m) => q.bands(A.towns, m).map((x) => q.FMT.r(x.r));
  assert.deepEqual(f('pct_ba'), ['−0.32', '−0.43', '−0.24', '−0.32']);          // +0.18 overall, negative in every band
  assert.deepEqual(f('median_income'), ['−0.35', '−0.47', '−0.28', '−0.40']);
  assert.ok(q.bands(A.towns, 'owner_pct').every((x) => x.r < -0.5));
});

test('statewide density matches the CommonWealth Beacon (903), and the median voter lives at nearly twice it', () => {
  assert.equal(Math.round(A.statewide.density), 903);
  assert.equal(Math.round(A.medians.density.value), 1629);
});

test('town search: words start words, best match first, and the address round-trips', () => {
  const names = TOWNS.map((t) => t.town);
  assert.deepEqual(q.matchTowns('fall', names), ['Fall River']);
  assert.deepEqual(q.matchTowns('bedford', names), ['Bedford', 'New Bedford']);
  assert.deepEqual(q.matchTowns('n att', names), ['North Attleborough']);
  assert.equal(q.matchTowns('boston', names)[0], 'Boston');                    // exact first
  assert.ok(q.matchTowns('BOSTON', names).includes('Boston'));
  assert.ok(q.matchTowns('borough', names).includes('Marlborough'));       // inside a word, as a last resort
  assert.deepEqual(q.matchTowns('', names), []);
  assert.deepEqual(q.matchTowns('zzz', names), []);
  assert.ok(q.matchTowns('a', names).length <= 8);
  assert.equal(q.readTown('?town=fall%20river', names), 'Fall River');
  assert.equal(q.readTown('?town=Nowhere', names), null);
  assert.equal(q.writeTown('', 'Fall River'), '?town=Fall%20River');
  assert.equal(q.writeTown('?town=Fall%20River', null), '');
  assert.equal(q.readTown(q.writeTown('', 'New Bedford'), names), 'New Bedford');
});
