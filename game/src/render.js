// SPDX-License-Identifier: MIT
// render.js — draws the duel into the DOM: cards with readable power and
// cost, the three reefs, life bars, energy orbs and floating damage.

import { SUITS, LANES } from './cards.js';
import { lanePower, cardEffectivePower, energyForRound } from './engine.js';
import { describeThreat } from './ai.js';

const $ = (id) => document.getElementById(id);

export function cardElement(card, options = {}) {
  const suit = SUITS[card.suit];
  const el = document.createElement('div');
  el.className = 'card' + (options.className ? ' ' + options.className : '');
  el.style.setProperty('--deep', suit.deep);
  el.style.setProperty('--mid', suit.mid);
  el.style.setProperty('--bright', suit.bright);
  el.style.setProperty('--ink', suit.ink);
  el.dataset.uid = card.uid;
  const pips = suit.glyph.repeat(Math.min(5, Math.ceil(card.power / 2)));
  el.innerHTML =
    '<div class="rays"></div>' +
    `<div class="cost" title="Energy cost">${card.cost}</div>` +
    `<div class="power" title="Power">${card.power}</div>` +
    `<div class="suit-tag">${suit.glyph} ${suit.name}</div>` +
    `<div class="emblem">${suit.glyph}</div>` +
    `<div class="pips">${pips}</div>` +
    `<div class="card-name">${card.name}</div>` +
    `<div class="ability"><b>${suit.ability}</b> · ${suit.abilityText}</div>` +
    (options.hotkey ? `<div class="hotkey">${options.hotkey}</div>` : '') +
    (options.bonus > 0 ? `<div class="bonus-badge">+${options.bonus} counter</div>` : '');
  el.setAttribute('aria-label',
    `${card.name}, ${suit.name}, power ${card.power}, cost ${card.cost}. ${suit.ability}: ${suit.abilityText}.`);
  return el;
}

function orbsHtml(energy, round) {
  const max = Math.max(energyForRound(round), energy);
  let html = '';
  for (let i = 0; i < max; i++) html += `<span class="orb${i < energy ? '' : ' spent'}"></span>`;
  return html;
}

export function renderDuel(state, ui) {
  // Life, energy, decks
  $('foe-life').textContent = `♥ ${state.foe.life}`;
  $('player-life').textContent = `♥ ${state.player.life}`;
  $('foe-life-fill').style.width = `${(state.foe.life / state.foe.maxLife) * 100}%`;
  $('player-life-fill').style.width = `${(state.player.life / state.player.maxLife) * 100}%`;
  $('foe-reefs').textContent = `◆ ${state.foe.reefsWon} reefs`;
  $('player-reefs').textContent = `◆ ${state.player.reefsWon} reefs`;
  $('foe-energy').innerHTML = orbsHtml(state.foe.energy, state.round);
  $('player-energy').innerHTML = orbsHtml(state.player.energy, state.round);
  $('foe-deck').textContent = `Deck ${state.foe.deck.length}`;
  $('player-deck').textContent = `Deck ${state.player.deck.length}`;

  // Mara's face-down hand
  const foeHand = $('foe-hand');
  foeHand.innerHTML = '';
  state.foe.hand.forEach((_, i) => {
    const back = document.createElement('div');
    back.className = 'card-back';
    back.textContent = '☾';
    const mid = (state.foe.hand.length - 1) / 2;
    back.style.setProperty('--tilt', `${(i - mid) * 4}deg`);
    back.style.setProperty('--lift', `${Math.abs(i - mid) * 3}px`);
    foeHand.appendChild(back);
  });

  // Banner
  $('round-label').textContent = `ROUND ${state.round}`;
  $('banner-text').textContent = ui.banner;
  $('threat-text').textContent = describeThreat(state);

  // Reefs
  const reefs = $('reefs');
  reefs.innerHTML = '';
  state.lanes.forEach((lane, i) => {
    const pPower = lanePower(state, i, 'player');
    const fPower = lanePower(state, i, 'foe');
    const reef = document.createElement('div');
    reef.className = 'reef';
    reef.dataset.lane = i;
    if (ui.selectedUid != null && ui.canTargetLane(i)) reef.classList.add('targetable');
    if (ui.highlightLane === i) reef.classList.add('highlight');
    const resolved = state.lastResolution.find((r) => r.lane === i);
    if (ui.showResolution && resolved?.winner) reef.classList.add(`won-${resolved.winner}`);

    const foeSlots = document.createElement('div');
    foeSlots.className = 'reef-slots';
    lane.foe.forEach((card) => {
      const bonus = cardEffectivePower(state, i, 'foe', card) - card.power;
      foeSlots.appendChild(cardElement(card, {
        bonus, className: 'foe-card' + (ui.justPlayedUid === card.uid ? ' just-played' : ''),
      }));
    });
    if (lane.foe.length === 0) foeSlots.innerHTML = '<div class="empty-slot">☾</div>';

    const vs = document.createElement('div');
    vs.className = 'reef-vs';
    vs.innerHTML =
      `<span class="power-total${fPower > pPower ? ' leading' : ''}">${fPower}</span>` +
      `<span class="reef-name">${LANES[i].name}</span>` +
      `<span class="power-total${pPower > fPower ? ' leading' : ''}">${pPower}</span>`;

    const playerSlots = document.createElement('div');
    playerSlots.className = 'reef-slots';
    lane.player.forEach((card) => {
      const bonus = cardEffectivePower(state, i, 'player', card) - card.power;
      playerSlots.appendChild(cardElement(card, {
        bonus, className: ui.justPlayedUid === card.uid ? 'just-played' : '',
      }));
    });
    if (lane.player.length === 0) playerSlots.innerHTML = '<div class="empty-slot">≈</div>';

    reef.append(foeSlots, vs, playerSlots);
    reef.addEventListener('click', () => ui.onLaneClick(i));
    reefs.appendChild(reef);
  });

  // Player hand, fanned
  const hand = $('hand');
  hand.innerHTML = '';
  const mid = (state.player.hand.length - 1) / 2;
  state.player.hand.forEach((card, i) => {
    const el = cardElement(card, { hotkey: String(i + 1) });
    el.style.transform = `rotate(${(i - mid) * 3.2}deg) translateY(${Math.abs(i - mid) * 4}px)`;
    el.style.zIndex = i;
    if (card.cost > state.player.energy || state.phase !== 'play') el.classList.add('unaffordable');
    if (ui.selectedUid === card.uid) el.classList.add('selected');
    if (ui.dealtUids?.has(card.uid)) {
      el.classList.add('dealt');
      el.style.animationDelay = `${i * 70}ms`;
    }
    el.addEventListener('click', () => ui.onCardClick(card));
    hand.appendChild(el);
  });

  // Controls + log
  $('end-turn').disabled = state.phase !== 'play';
  $('end-turn').firstChild.textContent =
    state.phase === 'play' ? (state.leader === 'player' ? 'Hold — let Mara answer ' : 'End Turn — clash! ') : 'Mara is thinking… ';
  $('log').innerHTML = state.log.slice(-4).map((line) => `<div>${line}</div>`).join('');
  $('status').textContent = ui.banner;
}

export function floater(text, xPct, yPct, kind = '') {
  const el = document.createElement('div');
  el.className = 'floater' + (kind ? ' ' + kind : '');
  el.textContent = text;
  el.style.left = `${xPct}%`;
  el.style.top = `${yPct}%`;
  $('floaters').appendChild(el);
  setTimeout(() => el.remove(), 1600);
}

export function shakeTable() {
  const stage = $('stage');
  stage.classList.remove('shake');
  void stage.offsetWidth;
  stage.classList.add('shake');
}

export function renderTitleFan() {
  const fan = $('title-fan');
  fan.innerHTML = '';
  const showcase = [
    { uid: -1, suit: 'ember', name: 'Pyre Herald', power: 9, cost: 4, tier: 5 },
    { uid: -2, suit: 'tide', name: 'Storm Whale', power: 7, cost: 3, tier: 4 },
    { uid: -3, suit: 'grove', name: 'Elder Treant', power: 7, cost: 3, tier: 4 },
    { uid: -4, suit: 'moon', name: 'Eclipse Wolf', power: 7, cost: 3, tier: 4 },
  ];
  showcase.forEach((card, i) => {
    const el = cardElement(card);
    el.style.transform = `rotate(${(i - 1.5) * 7}deg) translateY(${Math.abs(i - 1.5) * 10}px)`;
    fan.appendChild(el);
  });
}

export function renderEndScreen(state) {
  const won = state.winner === 'player';
  const screen = $('end-screen');
  screen.classList.toggle('defeat', !won);
  $('end-emblem').textContent = won ? '♛' : '☾';
  $('end-title').textContent = won ? 'VICTORY' : 'DEFEAT';
  $('end-sub').textContent = won
    ? 'Mara yields the Nine Reefs. The tide is yours.'
    : 'Mara keeps the reefs — this tide. Duel again, Tidecaller.';
  const stats = [
    [state.round, 'Rounds'],
    [state.player.damageDealt, 'Damage dealt'],
    [state.player.reefsWon, 'Reefs won'],
    [`♥ ${state.player.life}`, 'Life left'],
  ];
  $('end-stats').innerHTML = stats.map(([value, label]) =>
    `<div class="stat-box"><div class="stat-value">${value}</div><div class="stat-label">${label}</div></div>`).join('');
  screen.classList.remove('hidden');
}
