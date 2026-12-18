// SPDX-License-Identifier: MIT
// cards.js — the four suits of the Nine Reefs and the deck built from them.
// Every suit has a colour, a shape and a counter: Tide douses Ember,
// Ember burns Grove, Grove drinks Tide, and Moon eclipses the costly.

export const SUITS = {
  ember: {
    id: 'ember', name: 'Ember', glyph: '▲', beats: 'grove',
    deep: '#7a1e08', mid: '#c33d12', bright: '#ff8a3d', ink: '#fff3e6',
    ability: 'Scorch', abilityText: 'Deal 1 damage now',
  },
  tide: {
    id: 'tide', name: 'Tide', glyph: '≈', beats: 'ember',
    deep: '#063a5e', mid: '#0b6fa4', bright: '#35c4e8', ink: '#e8f8ff',
    ability: 'Flow', abilityText: 'Draw 1 card',
  },
  grove: {
    id: 'grove', name: 'Grove', glyph: '❀', beats: 'tide',
    deep: '#14532d', mid: '#1e7a3c', bright: '#5fd35f', ink: '#eefce9',
    ability: 'Bloom', abilityText: 'Heal 2 life',
  },
  moon: {
    id: 'moon', name: 'Moon', glyph: '☾', beats: null,
    deep: '#2e1065', mid: '#5b21b6', bright: '#b79cff', ink: '#f3efff',
    ability: 'Eclipse', abilityText: 'Gain 1 energy',
  },
};

export const SUIT_ORDER = ['ember', 'tide', 'grove', 'moon'];

// Six champions per suit, weakest to strongest. Power is printed large on
// the card; cost is the energy needed to play it.
const CHAMPIONS = {
  ember: ['Spark Imp', 'Cinder Fox', 'Ash Falcon', 'Ember Stag', 'Magma Bear', 'Pyre Herald'],
  tide: ['Foam Sprite', 'Reef Otter', 'Wave Runner', 'Tide Serpent', 'Storm Whale', 'Abyss Leviathan'],
  grove: ['Seed Sprite', 'Moss Badger', 'Thorn Lynx', 'Grove Keeper', 'Elder Treant', 'Verdant Titan'],
  moon: ['Dusk Moth', 'Pale Owl', 'Night Lynx', 'Moon Dancer', 'Eclipse Wolf', 'Umbral Sovereign'],
};

const POWERS = [2, 3, 4, 5, 7, 9];

export function costForPower(power) {
  if (power <= 3) return 1;
  if (power <= 5) return 2;
  if (power <= 7) return 3;
  return 4;
}

let nextCardId = 1;

export function makeCard(suitId, tier) {
  const power = POWERS[tier];
  return {
    uid: nextCardId++,
    suit: suitId,
    name: CHAMPIONS[suitId][tier],
    power,
    cost: costForPower(power),
    tier,
  };
}

// A duelist's deck: every champion once, plus a second copy of the two
// smallest tiers so cheap plays stay available late. 32 cards.
export function buildDeck() {
  const deck = [];
  for (const suitId of SUIT_ORDER) {
    for (let tier = 0; tier < 6; tier++) deck.push(makeCard(suitId, tier));
    deck.push(makeCard(suitId, 0));
    deck.push(makeCard(suitId, 1));
  }
  return deck;
}

// Deterministic shuffle (mulberry32) so seeded games and screenshots repeat.
export function shuffled(deck, seed) {
  let a = seed >>> 0;
  const rand = () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const out = deck.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function suitOf(card) {
  return SUITS[card.suit];
}

// Bonus power a card earns against the cards facing it in its lane:
// +2 when its suit counters any opposing suit, and Moon cards gain +2
// when the opposing side spent more energy in that lane (the eclipse).
export function bonusAgainst(card, opposingCards, ownLaneCost, opposingLaneCost) {
  const suit = SUITS[card.suit];
  if (suit.beats && opposingCards.some((c) => c.suit === suit.beats)) return 2;
  if (card.suit === 'moon' && opposingCards.length > 0 && opposingLaneCost > ownLaneCost) return 2;
  return 0;
}

export const LANES = [
  { id: 'shallows', name: 'The Shallows', note: 'first reef' },
  { id: 'channel', name: 'The Channel', note: 'middle reef' },
  { id: 'deep', name: 'The Deep', note: 'last reef' },
];
