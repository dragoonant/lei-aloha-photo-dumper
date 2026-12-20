'use strict';

// Prize-round rules, kept free of I/O so they're easy to test.
//
// - Each round is `round_minutes` long; there are `round_count` rounds.
// - Manual mode (the default): the host starts each round when they're ready.
//   `round_starts` holds the start time of every round started so far (JSON array).
// - Automatic mode (`auto_advance`): once a round is running, the next one starts
//   the moment it ends. Rounds only chain on from a round that was still running
//   when automatic mode was switched on (`auto_since`), so nothing is back-dated.
// - A photo uploaded during round N is an entry for round N. Each guest's entries
//   are capped at `max_entries` per round.
// - A guest's weight in a draw is entries × 0.5^(prizes already won).

const crypto = require('node:crypto');

const MINUTE = 60_000;

/** Start times the host (or automatic mode) has explicitly recorded. */
function explicitStarts(event) {
  if (event.round_starts) {
    try {
      const list = JSON.parse(event.round_starts);
      return Array.isArray(list) ? list.filter(Number.isFinite) : [];
    } catch {
      return [];
    }
  }
  // Events from before manual rounds: one start time, rounds back-to-back.
  return event.contest_started_at ? [event.contest_started_at] : [];
}

/** Whether rounds chain automatically. Pre-manual events always did. */
function isAuto(event) {
  if (!event.round_starts && event.contest_started_at) return true;
  return !!event.auto_advance;
}

/** Start time of every round that has started or is scheduled to (automatic mode). */
function roundStarts(event) {
  const len = event.round_minutes * MINUTE;
  const starts = explicitStarts(event).slice(0, event.round_count);
  if (isAuto(event) && starts.length) {
    const since = event.round_starts ? event.auto_since || 0 : 0;
    while (starts.length < event.round_count && starts[starts.length - 1] + len >= since) {
      starts.push(starts[starts.length - 1] + len);
    }
  }
  return starts;
}

/** 1-based round number open at time `t`, or null when no round is open. */
function roundAt(event, t) {
  const len = event.round_minutes * MINUTE;
  const starts = roundStarts(event);
  const i = starts.findIndex((s) => t >= s && t < s + len);
  return i === -1 ? null : i + 1;
}

/** {startsAt, endsAt} for a round that has started (or is scheduled), else null. */
function roundBounds(event, round) {
  const s = roundStarts(event)[round - 1];
  if (s == null) return null;
  return { startsAt: s, endsAt: s + event.round_minutes * MINUTE };
}

/** Start times to store when the mode changes or a round starts: keep only what has begun. */
function startedSoFar(event, now) {
  return roundStarts(event).filter((s) => s <= now);
}

/** Public snapshot of the contest for phones, the host panel and the TV. */
function contestState(event, now, draws) {
  const len = event.round_minutes * MINUTE;
  const starts = roundStarts(event);
  const base = {
    roundMinutes: event.round_minutes,
    roundCount: event.round_count,
    maxEntries: event.max_entries,
    autoAdvance: isAuto(event),
    startedAt: starts[0] ?? null,
  };
  const live = draws.filter((d) => !d.voided);
  const rounds = [];
  for (let r = 1; r <= event.round_count; r++) {
    const startsAt = starts[r - 1] ?? null;
    const endsAt = startsAt == null ? null : startsAt + len;
    const win = live.find((d) => d.round === r);
    rounds.push({
      round: r,
      startsAt,
      endsAt,
      status: startsAt == null ? 'waiting' : now < startsAt ? 'upcoming' : now < endsAt ? 'open' : 'closed',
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
  const allStarted = starts.length >= event.round_count;
  const last = rounds[rounds.length - 1];
  let status;
  if (currentRound) status = 'running';
  else if (!starts.length) status = 'not_started';
  else if (allStarted && now >= last.endsAt) status = 'finished';
  else status = 'between';
  return {
    ...base,
    status,
    currentRound,
    roundEndsAt: currentRound ? rounds[currentRound - 1].endsAt : null,
    nextRound: !currentRound && !allStarted ? starts.length + 1 : null,
    contestEndsAt: allStarted ? last.endsAt : null,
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

module.exports = {
  roundAt,
  roundBounds,
  roundStarts,
  startedSoFar,
  isAuto,
  contestState,
  winsByGuest,
  candidates,
  pickWeighted,
  MINUTE,
};
