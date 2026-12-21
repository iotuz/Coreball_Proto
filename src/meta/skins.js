/* Ball skins sold in the ball shop. Purely cosmetic: a skin never changes the rules.
 * The art for each id lives in render/ball-skins.js (`BALL_ART[id]`). `rarity` indexes the same
 * colours as the level-up cards (0 common … 4 legendary) and only decides the card's frame colour.
 */
export const SKINS = [
  { id: 'classic', name: 'CLASSIC CORE', price: 0, rarity: 0, blurb: 'The original ember orb' },
  { id: 'frost', name: 'FROST', price: 150, rarity: 1, blurb: 'Pale ice with a cold glow' },
  { id: 'toxic', name: 'TOXIC', price: 150, rarity: 1, blurb: 'Bubbling green slime core' },
  {
    id: 'ember',
    name: 'EMBER',
    price: 300,
    rarity: 2,
    blurb: 'Molten rock with flickering flames',
  },
  { id: 'plasma', name: 'PLASMA', price: 300, rarity: 2, blurb: 'Crackling blue electricity' },
  { id: 'prism', name: 'PRISM', price: 600, rarity: 3, blurb: 'Faceted crystal splitting light' },
  { id: 'void', name: 'VOID', price: 600, rarity: 3, blurb: 'A tiny black hole with a violet rim' },
  { id: 'nebula', name: 'NEBULA', price: 1200, rarity: 4, blurb: 'A swirling pocket galaxy' },
  { id: 'golden', name: 'GOLDEN CORE', price: 1200, rarity: 4, blurb: 'Polished gold, radiant' },
];

export const DEFAULT_SKIN = 'classic';
export const skinById = (id) => SKINS.find((s) => s.id === id);
