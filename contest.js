'use strict';

// Prize-round rules, kept free of I/O so they're easy to test.
//
// - Rounds run back-to-back from `contest_started_at`, each `round_minutes` long,
//   for `round_count` rounds.
// - A photo uploaded during round N is an entry for round N. Each guest's entries
//   are capped at `max_entries` per round.
// - A guest's weight in a draw is entries × 0.5^(prizes already won).

const crypto = require('node:crypto');

const MINUTE = 60_000;

/** 1-based round number open at time `t`, or null outside the contest. */
function roundAt(event, t) {
  if (!event.contest_started_at || t < event.contest_started_at) return null;
  const idx = Math.floor((t - event.contest_started_at) / (event.round_minutes * MINUTE));
  return idx < event.round_count ? idx + 1 : null;
}

function roundBounds(event, round) {
  const len = event.round_minutes * MINUTE;
  const startsAt = event.contest_started_at + (round - 1) * len;
  return { startsAt, endsAt: startsAt + len };
}

/** Public snapshot of the contest for phones, the host panel and the TV. */
function contestState(event, now, draws) {
  const base = {
    roundMinutes: event.round_minutes,
    roundCount: event.round_count,
    maxEntries: event.max_entries,
    startedAt: event.contest_started_at,
  };
  if (!event.contest_started_at) {
    return { ...base, status: 'not_started', currentRound: null, rounds: [] };
  }
  const live = draws.filter((d) => !d.voided);
  const rounds = [];
  for (let r = 1; r <= event.round_count; r++) {
    const { startsAt, endsAt } = roundBounds(event, r);
    const win = live.find((d) => d.round === r);
    rounds.push({
      round: r,
      startsAt,
      endsAt,
      status: now < startsAt ? 'upcoming' : now < endsAt ? 'open' : 'closed',
      winner: win
        ? {
            drawId: win.id,
            guestId: win.guest_id,
            name: win.guest_name,
            photoId: win.photo_id,
            entries: win.entries,
            chance: win.chance,
            at: win.created_at,
          }
        : null,
    });
  }
  const currentRound = roundAt(event, now);
  return {
    ...base,
    status: currentRound ? 'running' : 'finished',
    currentRound,
    roundEndsAt: currentRound ? rounds[currentRound - 1].endsAt : null,
    contestEndsAt: rounds[rounds.length - 1].endsAt,
    rounds,
  };
}

/** Number of prizes each guest has already won (redraws don't count). */
function winsByGuest(draws) {
  const wins = new Map();
  for (const d of draws) if (!d.voided) wins.set(d.guest_id, (wins.get(d.guest_id) || 0) + 1);
  return wins;
}

/** Weighted candidates for a round: [{guest_id, name, entries, weight, chance}]. */
function candidates(entrants, maxEntries, wins, exclude = new Set()) {
  const list = entrants
    .filter((e) => !exclude.has(e.guest_id))
    .map((e) => {
      const entries = Math.min(e.photos, maxEntries);
      const prior = wins.get(e.guest_id) || 0;
      return { guest_id: e.guest_id, name: e.name, entries, wins: prior, weight: entries * 0.5 ** prior };
    })
    .filter((c) => c.weight > 0);
  const total = list.reduce((s, c) => s + c.weight, 0);
  for (const c of list) c.chance = total ? c.weight / total : 0;
  return list;
}

// Uniform in [0, 1) from a CSPRNG (randomInt's range must stay below 2^48).
const secureRandom = () => crypto.randomInt(0, 2 ** 47) / 2 ** 47;

/** Pick one candidate with probability proportional to weight. */
function pickWeighted(list, rand = secureRandom) {
  if (!list.length) return null;
  const total = list.reduce((s, c) => s + c.weight, 0);
  let x = rand() * total;
  for (const c of list) {
    x -= c.weight;
    if (x < 0) return c;
  }
  return list[list.length - 1];
}

module.exports = { roundAt, roundBounds, contestState, winsByGuest, candidates, pickWeighted, MINUTE };
