// SPDX-License-Identifier: MIT
// ai.js — Mara's brain. She reads the reefs the way a player does:
// counters your suits, defends reefs she is losing by a little, steals
// reefs she can flip cheaply, and keeps her biggest champions for the
// rounds where energy can pay for them. On "calm" she plays looser.

import { canPlay, lanePower } from './engine.js';
import { SUITS } from './cards.js';

// Scores one candidate play from Mara's side. Higher is better.
export function scorePlay(state, card, laneIndex) {
  const lane = state.lanes[laneIndex];
  const myPower = lanePower(state, laneIndex, 'foe');
  const theirPower = lanePower(state, laneIndex, 'player');
  const margin = myPower - theirPower;

  let gain = card.power;
  // Counter bonus she would earn against the cards already there.
  const suit = SUITS[card.suit];
  if (suit.beats && lane.player.some((c) => c.suit === suit.beats)) gain += 2;
  if (card.suit === 'moon' && lane.player.length > 0) gain += 1;

  let score = gain * 1.6 - card.cost * 1.1;

  if (theirPower > 0 && margin < 0 && margin + gain > 0) score += 7; // flips a reef
  if (theirPower > 0 && margin < 0 && margin + gain === 0) score += 3.5; // ties, saves life
  if (margin >= 0 && theirPower > 0) score -= 2.5; // already winning here
  if (theirPower === 0 && lane.foe.length === 0) score += 2; // claims an empty reef
  if (theirPower === 0 && lane.foe.length > 0) score -= 1.5; // piling onto her own reef

  // Suit abilities, valued by the state of the duel.
  if (card.suit === 'ember') score += state.player.life <= 6 ? 3 : 1.2;
  if (card.suit === 'tide') score += state.foe.hand.length <= 3 ? 2.2 : 0.8;
  if (card.suit === 'grove') score += state.foe.life <= 10 ? 2.6 : 0.2;
  if (card.suit === 'moon') score += 1.4;

  // Late rounds reward spending everything; early rounds reward patience
  // with the 9-power champions unless they flip a reef right now.
  if (card.power >= 9 && state.round <= 2 && !(margin < 0 && margin + gain > 0)) score -= 4;
  if (state.round >= 6) score += card.cost * 0.5;

  return score;
}

// Picks Mara's next play, or null when she should hold and end her turn.
export function chooseAiPlay(state) {
  const foe = state.foe;
  const candidates = [];
  for (const card of foe.hand) {
    for (let lane = 0; lane < 3; lane++) {
      if (!canPlay(state, 'foe', card, lane)) continue;
      let score = scorePlay(state, card, lane);
      if (state.difficulty === 'calm') score += Math.sin(card.uid * 37 + lane * 11) * 3;
      candidates.push({ card, lane, score });
    }
  }
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.score - a.score);
  // Mara is sharp, not perfect: sometimes she takes the second-best reef,
  // which a watching player can punish next round.
  let best = candidates[0];
  const slipChance = state.difficulty === 'calm' ? 0.4 : 0.18;
  if (candidates.length > 1 && Math.random() < slipChance) {
    best = candidates[Math.min(1 + Math.floor(Math.random() * 2), candidates.length - 1)];
  }
  // Hold when nothing she can play is worth the card — unless she is
  // drowning in cards or it is late and unspent energy is wasted.
  const threshold = state.difficulty === 'calm' ? 0.5 : 1.6;
  if (best.score < threshold && foe.hand.length < 6 && state.round < 7) return null;
  return best;
}

// A readable one-line summary of what Mara is threatening, shown to the
// player so her choices can be read and countered.
export function describeThreat(state) {
  const parts = [];
  for (let i = 0; i < 3; i++) {
    const p = lanePower(state, i, 'player');
    const f = lanePower(state, i, 'foe');
    if (f > p) parts.push(`Reef ${i + 1} falls for ${Math.min(f - p, 9)}`);
    else if (p > f && f > 0) parts.push(`Reef ${i + 1} is yours by ${p - f}`);
  }
  return parts.length ? parts.join(' · ') : 'No reef is decided yet — counters swing +2.';
}
