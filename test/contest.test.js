'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const c = require('../contest');

const MIN = 60_000;
const ev = (over = {}) => ({ contest_started_at: 1_000_000, round_minutes: 15, round_count: 4, max_entries: 5, ...over });

test('roundAt maps time to 1-based rounds and null outside the contest', () => {
  const e = ev();
  assert.equal(c.roundAt(ev({ contest_started_at: null }), 2_000_000), null);
  assert.equal(c.roundAt(e, e.contest_started_at - 1), null);
  assert.equal(c.roundAt(e, e.contest_started_at), 1);
  assert.equal(c.roundAt(e, e.contest_started_at + 15 * MIN - 1), 1);
  assert.equal(c.roundAt(e, e.contest_started_at + 15 * MIN), 2);
  assert.equal(c.roundAt(e, e.contest_started_at + 60 * MIN - 1), 4);
  assert.equal(c.roundAt(e, e.contest_started_at + 60 * MIN), null);
});

test('contestState reports status, current round and winners', () => {
  const e = ev();
  const t = e.contest_started_at + 20 * MIN;
  const draws = [
    { id: 'd1', round: 1, guest_id: 'g1', guest_name: 'Kai', photo_id: 'p1', entries: 5, chance: 0.5, voided: 0, created_at: t },
    { id: 'd0', round: 1, guest_id: 'g2', guest_name: 'Noa', photo_id: 'p2', entries: 2, chance: 0.2, voided: 1, created_at: t },
  ];
  const s = c.contestState(e, t, draws);
  assert.equal(s.status, 'running');
  assert.equal(s.currentRound, 2);
  assert.equal(s.roundEndsAt, e.contest_started_at + 30 * MIN);
  assert.deepEqual(
    s.rounds.map((r) => r.status),
    ['closed', 'open', 'upcoming', 'upcoming'],
  );
  assert.equal(s.rounds[0].winner.name, 'Kai'); // voided draw ignored
  assert.equal(c.contestState(e, e.contest_started_at + 61 * MIN, []).status, 'finished');
  assert.equal(c.contestState(ev({ contest_started_at: null }), t, []).status, 'not_started');
});

test('entries are capped and each prior win halves the weight', () => {
  const entrants = [
    { guest_id: 'a', name: 'A', photos: 12 }, // capped to 5
    { guest_id: 'b', name: 'B', photos: 5 },
    { guest_id: 'c', name: 'C', photos: 2 },
  ];
  const wins = new Map([['b', 1]]); // B won once → 5 × 0.5 = 2.5
  const list = c.candidates(entrants, 5, wins);
  const byId = Object.fromEntries(list.map((x) => [x.guest_id, x]));
  assert.equal(byId.a.entries, 5);
  assert.equal(byId.a.weight, 5);
  assert.equal(byId.b.weight, 2.5);
  assert.equal(byId.c.weight, 2);
  const total = 5 + 2.5 + 2;
  assert.ok(Math.abs(byId.a.chance - 5 / total) < 1e-9);
  assert.ok(Math.abs(list.reduce((s, x) => s + x.chance, 0) - 1) < 1e-9);

  const twice = c.candidates(entrants, 5, new Map([['b', 2]]));
  assert.equal(twice.find((x) => x.guest_id === 'b').weight, 1.25);

  const excluded = c.candidates(entrants, 5, wins, new Set(['a']));
  assert.deepEqual(excluded.map((x) => x.guest_id), ['b', 'c']);
});

test('pickWeighted follows the weights', () => {
  const list = [
    { guest_id: 'a', weight: 3 },
    { guest_id: 'b', weight: 1 },
  ];
  assert.equal(c.pickWeighted(list, () => 0), list[0]);
  assert.equal(c.pickWeighted(list, () => 0.74), list[0]);
  assert.equal(c.pickWeighted(list, () => 0.76), list[1]);
  assert.equal(c.pickWeighted([], () => 0.5), null);

  // Statistical sanity check with the real RNG.
  const counts = { a: 0, b: 0 };
  for (let i = 0; i < 20000; i++) counts[c.pickWeighted(list).guest_id]++;
  assert.ok(Math.abs(counts.a / 20000 - 0.75) < 0.02, JSON.stringify(counts));
});

test('winsByGuest ignores voided draws', () => {
  const w = c.winsByGuest([
    { guest_id: 'a', voided: 0 },
    { guest_id: 'a', voided: 0 },
    { guest_id: 'b', voided: 1 },
  ]);
  assert.equal(w.get('a'), 2);
  assert.equal(w.get('b'), undefined);
});
