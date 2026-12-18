// SPDX-License-Identifier: MIT
// main.js — input and flow: title → duel → win/loss, mouse and keyboard,
// Mara's animated turns, and seeded screenshot scenes (?shot=play etc.).

import { makeCard } from './cards.js';
import {
  newDuel, playCard, endTurn, canPlay, lanePower, renderStateToText, LANE_LIMIT,
} from './engine.js';
import { chooseAiPlay } from './ai.js';
import { renderDuel, renderTitleFan, renderEndScreen, floater, shakeTable } from './render.js';
import { sounds, setMuted, isMuted } from './audio.js';

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const seed = Number(params.get('seed') ?? Math.floor(Math.random() * 1e9));

let difficulty = 'storm';
let state = newDuel(seed, difficulty);
let selectedUid = null;
let highlightLane = 1;
let justPlayedUid = null;
let busy = false;
let banner = 'Your move — play cards to the reefs';
let dealtUids = new Set(state.player.hand.map((c) => c.uid));
let showResolution = false;

const ui = {
  get banner() { return banner; },
  get selectedUid() { return selectedUid; },
  get highlightLane() { return highlightLane; },
  get justPlayedUid() { return justPlayedUid; },
  get dealtUids() { return dealtUids; },
  get showResolution() { return showResolution; },
  canTargetLane(i) {
    if (busy || state.phase !== 'play' || selectedUid == null) return false;
    const card = state.player.hand.find((c) => c.uid === selectedUid);
    return card ? canPlay(state, 'player', card, i) : false;
  },
  onCardClick(card) { selectCard(card); },
  onLaneClick(i) { playSelectedTo(i); },
};

function draw() { renderDuel(state, ui); }
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, shot ? 0 : ms));

function selectCard(card) {
  if (busy || state.phase !== 'play') return;
  if (card.cost > state.player.energy) {
    banner = `${card.name} costs ${card.cost} — you have ${state.player.energy} energy.`;
    draw();
    return;
  }
  selectedUid = selectedUid === card.uid ? null : card.uid;
  sounds.select();
  banner = selectedUid
    ? `${card.name} ready — choose a reef (Q · W · E).`
    : 'Your move — play cards to the reefs';
  draw();
}

function announceAbility(event) {
  const x = [22, 50, 78][event.lane];
  if (event.ability === 'ember') {
    sounds.scorch();
    floater('-1 ♥', event.side === 'player' ? 30 : 30, event.side === 'player' ? 9 : 88);
  } else if (event.ability === 'grove') {
    sounds.heal();
    floater('+2 ♥', 30, event.side === 'player' ? 88 : 9, 'heal');
  } else if (event.ability === 'tide') {
    sounds.draw();
    floater('Draw 1', x, 46, 'note');
  } else if (event.ability === 'moon') {
    floater('+1 energy', x, 46, 'note');
  }
}

async function playSelectedTo(laneIndex) {
  if (busy || state.phase !== 'play' || selectedUid == null) return;
  const card = state.player.hand.find((c) => c.uid === selectedUid);
  if (!card || !canPlay(state, 'player', card, laneIndex)) {
    banner = state.lanes[laneIndex].player.length >= LANE_LIMIT
      ? 'That reef already holds two of your champions.'
      : 'That play is not possible right now.';
    draw();
    return;
  }
  const event = playCard(state, 'player', card.uid, laneIndex);
  selectedUid = null;
  justPlayedUid = card.uid;
  sounds.play();
  announceAbility(event);
  banner = event.note;
  draw();
  await wait(420);
  justPlayedUid = null;
  if (state.winner) return finishDuel();
  banner = state.player.energy > 0 && state.player.hand.some((c) => c.cost <= state.player.energy)
    ? 'Play more, or hold and let the reefs clash.'
    : 'No affordable cards — end your turn.';
  draw();
}

async function playerEndsTurn() {
  if (busy || state.phase !== 'play') return;
  selectedUid = null;
  if (state.leader === 'player') {
    endTurn(state, 'player');
    banner = 'Mara answers… watch her counters.';
    draw();
    await aiTurn();
  } else {
    await clashThenResolve('player');
  }
}

// Shows the reef totals, floating damage and a shake, then resolves.
async function clashThenResolve(sideEnding) {
  busy = true;
  banner = 'The reefs clash!';
  const predicted = [0, 1, 2].map((i) => {
    const p = lanePower(state, i, 'player');
    const f = lanePower(state, i, 'foe');
    return { lane: i, playerPower: p, foePower: f, winner: p > f ? 'player' : f > p ? 'foe' : null, damage: Math.min(Math.abs(p - f), 9) };
  });
  state.lastResolution = predicted;
  showResolution = true;
  draw();
  let anyDamage = false;
  for (const r of predicted) {
    await wait(430);
    const x = [22, 50, 78][r.lane];
    if (r.winner === 'player') { floater(`-${r.damage} ♥`, x, 14); anyDamage = true; }
    else if (r.winner === 'foe') { floater(`-${r.damage} ♥`, x, 82); anyDamage = true; }
    else floater('Tied', x, 46, 'note');
  }
  if (anyDamage) { sounds.clash(); shakeTable(); } else sounds.tie();
  await wait(750);
  showResolution = false;
  const before = new Set(state.player.hand.map((c) => c.uid));
  endTurn(state, sideEnding);
  dealtUids = new Set(state.player.hand.filter((c) => !before.has(c.uid)).map((c) => c.uid));
  busy = false;
  if (state.winner) return finishDuel();
  banner = state.phase === 'play'
    ? `Round ${state.round} — you lead. Energy refilled to ${state.player.energy}.`
    : `Round ${state.round} — Mara leads. Read her reefs, then counter.`;
  sounds.turn();
  draw();
  if (state.phase === 'ai') await aiTurn();
}

async function aiTurn() {
  busy = true;
  draw();
  await wait(650);
  while (state.phase === 'ai' && !state.winner) {
    const choice = chooseAiPlay(state);
    if (!choice) break;
    const event = playCard(state, 'foe', choice.card.uid, choice.lane);
    justPlayedUid = choice.card.uid;
    sounds.foePlay();
    announceAbility(event);
    banner = `Mara plays ${choice.card.name} (${choice.card.power}) — ${event.note}`;
    draw();
    await wait(880);
    justPlayedUid = null;
  }
  busy = false;
  if (state.winner) return finishDuel();
  if (state.leader === 'foe') {
    endTurn(state, 'foe');
    banner = 'Mara has led. Counter her suits — +2 swings a reef.';
    sounds.turn();
    draw();
  } else {
    await clashThenResolve('foe');
  }
}

async function finishDuel() {
  busy = true;
  draw();
  await wait(900);
  if (state.winner === 'player') sounds.win(); else sounds.lose();
  renderEndScreen(state);
}

function startDuel() {
  state = newDuel(seed + Math.floor(Math.random() * 100000), difficulty);
  selectedUid = null;
  busy = false;
  showResolution = false;
  dealtUids = new Set(state.player.hand.map((c) => c.uid));
  banner = 'Your move — play cards to the reefs. Counters grant +2.';
  document.getElementById('title-screen').classList.add('hidden');
  document.getElementById('end-screen').classList.add('hidden');
  draw();
}

// ---------- screenshot scenes: real states rendered by the same code ----------
function stageShotScene(kind) {
  document.getElementById('title-screen').classList.add('hidden');
  state = newDuel(seed, 'storm');
  if (kind === 'title') {
    document.getElementById('title-screen').classList.remove('hidden');
    banner = 'Your move — play cards to the reefs';
    draw();
    return;
  }
  // A mid-duel tableau: counters live on two reefs, life totals dented.
  state.round = 4;
  state.leader = 'foe';
  state.turn = 'player';
  state.phase = 'play';
  state.player.life = 17;
  state.foe.life = 13;
  state.player.energy = 3;
  state.foe.energy = 2;
  state.player.reefsWon = 4;
  state.foe.reefsWon = 3;
  state.player.damageDealt = 11;
  state.foe.damageDealt = 7;
  state.lanes = [
    { player: [makeCard('tide', 4)], foe: [makeCard('ember', 3)] },
    { player: [makeCard('grove', 3), makeCard('moon', 2)], foe: [makeCard('tide', 4)] },
    { player: [makeCard('ember', 2)], foe: [makeCard('grove', 4), makeCard('moon', 1)] },
  ];
  state.player.hand = [
    makeCard('ember', 5), makeCard('tide', 2), makeCard('moon', 4),
    makeCard('grove', 1), makeCard('tide', 5),
  ];
  state.foe.hand = [makeCard('ember', 1), makeCard('tide', 3), makeCard('grove', 2), makeCard('moon', 3)];
  state.log = [
    'Round 4 — Mara leads. Energy 6.',
    'Mara plays Storm Whale (7) — Flow: draw 1.',
    'You play Grove Keeper (5) — Bloom: heal 2.',
    'Reef 1: Tide counters Ember for +2.',
  ];
  banner = 'Counter her suits — Tide douses Ember for +2.';
  dealtUids = new Set();
  draw();
  if (kind === 'win' || kind === 'loss') {
    state.winner = kind === 'win' ? 'player' : 'foe';
    state.phase = 'over';
    if (kind === 'win') { state.foe.life = 0; state.player.life = 9; state.round = 7; state.player.damageDealt = 24; state.player.reefsWon = 9; }
    else { state.player.life = 0; state.foe.life = 6; state.round = 8; state.foe.damageDealt = 24; state.player.reefsWon = 6; }
    draw();
    renderEndScreen(state);
  }
}

// ---------- wiring ----------
document.getElementById('end-turn').addEventListener('click', playerEndsTurn);
document.getElementById('start-btn').addEventListener('click', startDuel);
document.getElementById('again-btn').addEventListener('click', startDuel);
document.getElementById('help-close').addEventListener('click', () =>
  document.getElementById('help-screen').classList.add('hidden'));
document.querySelectorAll('.diff-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    difficulty = btn.dataset.difficulty;
    document.querySelectorAll('.diff-btn').forEach((b) => b.classList.toggle('selected', b === btn));
    sounds.select();
  });
});

document.addEventListener('keydown', (e) => {
  const titleOpen = !document.getElementById('title-screen').classList.contains('hidden');
  const endOpen = !document.getElementById('end-screen').classList.contains('hidden');
  if (e.key === 'Enter' && titleOpen) return startDuel();
  if ((e.key === 'r' || e.key === 'R' || e.key === 'Enter') && endOpen) return startDuel();
  if (e.key === 'h' || e.key === 'H') {
    document.getElementById('help-screen').classList.toggle('hidden');
    return;
  }
  if (e.key === 'm' || e.key === 'M') {
    setMuted(!isMuted());
    banner = isMuted() ? 'Sound off.' : 'Sound on.';
    draw();
    return;
  }
  if (titleOpen || endOpen) return;
  if (e.key >= '1' && e.key <= '7') {
    const card = state.player.hand[Number(e.key) - 1];
    if (card) selectCard(card);
  } else if (e.key === 'q' || e.key === 'Q') { highlightLane = 0; playSelectedTo(0); }
  else if (e.key === 'w' || e.key === 'W') { highlightLane = 1; playSelectedTo(1); }
  else if (e.key === 'e' || e.key === 'E') { highlightLane = 2; playSelectedTo(2); }
  else if (e.key === 'ArrowLeft') { highlightLane = Math.max(0, highlightLane - 1); draw(); }
  else if (e.key === 'ArrowRight') { highlightLane = Math.min(2, highlightLane + 1); draw(); }
  else if (e.key === 'Enter') playSelectedTo(highlightLane);
  else if (e.key === ' ') { e.preventDefault(); playerEndsTurn(); }
});

// Test hooks (develop-web-game pattern): deterministic state for playtests.
window.render_game_to_text = () => renderStateToText(state);
window.__nineReefs = { getState: () => state, startDuel };

renderTitleFan();
if (shot) stageShotScene(shot);
else draw();
