// SPDX-License-Identifier: MIT
// engine.js — the rules of a Nine Reefs duel, with no DOM in sight.
// Two duelists fight over three reefs (lanes). Each round one leads and
// plays cards face-up, the other answers, then every reef resolves:
// the stronger side deals the difference as damage. First to bring the
// other from 24 life to 0 wins the duel.

import { buildDeck, shuffled, bonusAgainst } from './cards.js';

export const START_LIFE = 24;
export const HAND_LIMIT = 7;
export const LANE_LIMIT = 2; // cards per side per reef

export function energyForRound(round) {
  return Math.min(3 + round - 1, 7);
}

function makeDuelist(name, title, seed) {
  return {
    name, title,
    life: START_LIFE,
    maxLife: START_LIFE,
    energy: 0,
    deck: shuffled(buildDeck(), seed),
    hand: [],
    discard: [],
    reefsWon: 0,
    damageDealt: 0,
    cardsPlayed: 0,
  };
}

export function newDuel(seed = 1, difficulty = 'storm') {
  const state = {
    seed,
    difficulty,
    round: 1,
    phase: 'title', // title | play | ai | resolve | over
    leader: 'player', // who plays first this round; alternates
    turn: 'player',
    player: makeDuelist('You', 'Tidecaller of the Nine Reefs', seed * 7919 + 11),
    foe: makeDuelist('Mara', 'Keeper of the Turning Tide', seed * 104729 + 7),
    lanes: [0, 1, 2].map(() => ({ player: [], foe: [] })),
    log: [],
    winner: null,
    lastResolution: [],
  };
  if (difficulty === 'calm') state.foe.life = state.foe.maxLife = 20;
  drawCards(state, 'player', 5);
  drawCards(state, 'foe', 5);
  beginRound(state);
  return state;
}

export function otherSide(side) {
  return side === 'player' ? 'foe' : 'player';
}

export function drawCards(state, side, count) {
  const d = state[side];
  const drawn = [];
  for (let i = 0; i < count && d.hand.length < HAND_LIMIT; i++) {
    if (d.deck.length === 0 && d.discard.length > 0) {
      d.deck = shuffled(d.discard, state.seed + state.round * 131 + i);
      d.discard = [];
    }
    if (d.deck.length === 0) break;
    const card = d.deck.pop();
    d.hand.push(card);
    drawn.push(card);
  }
  return drawn;
}

export function beginRound(state) {
  state.leader = state.round % 2 === 1 ? 'player' : 'foe';
  state.turn = state.leader;
  state.player.energy = energyForRound(state.round);
  state.foe.energy = energyForRound(state.round);
  state.phase = state.turn === 'player' ? 'play' : 'ai';
  state.lastResolution = [];
  logLine(state, `Round ${state.round} — ${state.leader === 'player' ? 'you lead' : 'Mara leads'}. Energy ${energyForRound(state.round)}.`);
}

export function logLine(state, text) {
  state.log.push(text);
  if (state.log.length > 40) state.log.shift();
}

export function canPlay(state, side, card, laneIndex) {
  const d = state[side];
  if (state.phase === 'over' || state.phase === 'resolve') return false;
  if (state.turn !== side) return false;
  if (card.cost > d.energy) return false;
  if (state.lanes[laneIndex][side].length >= LANE_LIMIT) return false;
  return d.hand.some((c) => c.uid === card.uid);
}

// Plays a card and fires its suit ability immediately. Returns an event
// describing what happened so the renderer can animate and announce it.
export function playCard(state, side, cardUid, laneIndex) {
  const d = state[side];
  const idx = d.hand.findIndex((c) => c.uid === cardUid);
  if (idx === -1) return null;
  const card = d.hand[idx];
  if (!canPlay(state, side, card, laneIndex)) return null;
  d.hand.splice(idx, 1);
  d.energy -= card.cost;
  d.cardsPlayed += 1;
  state.lanes[laneIndex][side].push(card);

  const foe = state[otherSide(side)];
  const event = { type: 'play', side, card, lane: laneIndex, ability: card.suit, note: '' };
  if (card.suit === 'ember') {
    foe.life = Math.max(0, foe.life - 1);
    d.damageDealt += 1;
    event.note = `Scorch: ${foe.name} takes 1.`;
  } else if (card.suit === 'tide') {
    const drawn = drawCards(state, side, 1);
    event.note = drawn.length ? 'Flow: draw 1.' : 'Flow: hand full.';
  } else if (card.suit === 'grove') {
    const healed = Math.min(2, d.maxLife - d.life);
    d.life += healed;
    event.note = healed ? `Bloom: heal ${healed}.` : 'Bloom: already whole.';
  } else if (card.suit === 'moon') {
    d.energy += 1;
    event.note = 'Eclipse: +1 energy.';
  }
  logLine(state, `${d.name} plays ${card.name} (${card.power}) — ${event.note}`);
  checkWinner(state);
  return event;
}

// Total strength of one side of a reef, counter bonuses included.
export function lanePower(state, laneIndex, side) {
  const lane = state.lanes[laneIndex];
  const mine = lane[side];
  const theirs = lane[otherSide(side)];
  const myCost = mine.reduce((s, c) => s + c.cost, 0);
  const theirCost = theirs.reduce((s, c) => s + c.cost, 0);
  let total = 0;
  for (const card of mine) total += card.power + bonusAgainst(card, theirs, myCost, theirCost);
  return total;
}

export function cardEffectivePower(state, laneIndex, side, card) {
  const lane = state.lanes[laneIndex];
  const mine = lane[side];
  const theirs = lane[otherSide(side)];
  const myCost = mine.reduce((s, c) => s + c.cost, 0);
  const theirCost = theirs.reduce((s, c) => s + c.cost, 0);
  return card.power + bonusAgainst(card, theirs, myCost, theirCost);
}

// Ends the current side's play. When the second side ends, reefs resolve.
export function endTurn(state, side) {
  if (state.turn !== side || state.phase === 'over') return null;
  if (side === state.leader) {
    state.turn = otherSide(side);
    state.phase = state.turn === 'player' ? 'play' : 'ai';
    logLine(state, `${state[side].name} holds. ${state[state.turn].name} answers.`);
    return { type: 'pass', next: state.turn };
  }
  return resolveRound(state);
}

export function resolveRound(state) {
  state.phase = 'resolve';
  const results = [];
  for (let i = 0; i < 3; i++) {
    const p = lanePower(state, i, 'player');
    const f = lanePower(state, i, 'foe');
    const result = { lane: i, playerPower: p, foePower: f, winner: null, damage: 0 };
    if (p > f) {
      result.winner = 'player';
      result.damage = Math.min(p - f, 9);
      state.foe.life = Math.max(0, state.foe.life - result.damage);
      state.player.damageDealt += result.damage;
      state.player.reefsWon += 1;
    } else if (f > p) {
      result.winner = 'foe';
      result.damage = Math.min(f - p, 9);
      state.player.life = Math.max(0, state.player.life - result.damage);
      state.foe.damageDealt += result.damage;
      state.foe.reefsWon += 1;
    }
    results.push(result);
    logLine(state, `Reef ${i + 1}: ${p} vs ${f}${result.winner ? ` — ${result.damage} damage` : ' — tied'}.`);
  }
  state.lastResolution = results;
  for (const lane of state.lanes) {
    state.player.discard.push(...lane.player);
    state.foe.discard.push(...lane.foe);
    lane.player = [];
    lane.foe = [];
  }
  checkWinner(state);
  if (!state.winner) {
    drawCards(state, 'player', 2);
    drawCards(state, 'foe', 2);
    state.round += 1;
    beginRound(state);
  }
  return { type: 'resolve', results };
}

export function checkWinner(state) {
  if (state.winner) return state.winner;
  if (state.foe.life <= 0 && state.player.life > 0) state.winner = 'player';
  else if (state.player.life <= 0 && state.foe.life > 0) state.winner = 'foe';
  else if (state.player.life <= 0 && state.foe.life <= 0) {
    state.winner = state.player.damageDealt >= state.foe.damageDealt ? 'player' : 'foe';
  }
  if (state.winner) {
    state.phase = 'over';
    logLine(state, state.winner === 'player' ? 'The tide turns for you. Victory!' : 'Mara keeps the reefs. Defeat.');
  }
  return state.winner;
}

// A compact text snapshot of the duel (used by tests and screen readers).
export function renderStateToText(state) {
  const laneText = state.lanes.map((lane, i) =>
    `reef${i + 1} you[${lane.player.map((c) => c.name).join(',')}] mara[${lane.foe.map((c) => c.name).join(',')}]`).join(' ');
  return `round ${state.round} phase ${state.phase} turn ${state.turn} ` +
    `life you ${state.player.life} mara ${state.foe.life} ` +
    `energy you ${state.player.energy} mara ${state.foe.energy} ${laneText} winner ${state.winner}`;
}
