/* Tiny synchronous event bus. Game code announces what happened; UI, audio and perks react.
 *
 * Events in use (payload in braces):
 *   runStart {seed}            reset() finished setting up a new run
 *   runEnd   {}                the run is over (game over screen)
 *   shot     {balls, dx, dy, launch}           balls were launched
 *   ballTick {ball}            once per live ball per physics tick, before it moves
 *   pierce   {gem, ball}      saw pierced a crystal
 *   projectileTick {projectile} before each projectile moves
 *   overheal {amount}         healing beyond the HP cap
 *   bombIgnited {gem}         a core blast triggered a bomb
 *   synergy {id, name, needs, description} a pick completed a pair
 *   hit      {gem, amount, fromBall, wasFrozen}  a crystal took damage (and survived or not)
 *   destroy  {gem, points, ball}     a crystal was destroyed and its reward granted
 *   descended {}              crystals and rails moved, before overlap resolution
 *   waveEnd  {wave, lost}      crystals descended and damage was taken; run continues
 *   waveStart {wave}           the new wave's crystals have been spawned
 *   levelUp  {level}           enough XP for a new level: the level-up screen pops up at once
 *   upgradeChosen {id}         a level-up was spent on damage / size / extra
 *   perkEarned {}              a boss was defeated: the 1-of-3 perk screen pops up at once
 *   perkChosen {id}            a perk was taken from the offer
 *   walletChanged {}           cores, owned or equipped ball skins changed (meta/wallet.js)
 *   changed  {}                HUD-visible values changed (also fired ~10×/s by the loop)
 */

const handlers = new Map();

/** Subscribe; returns an unsubscribe function. */
export function on(type, fn) {
  if (!handlers.has(type)) handlers.set(type, []);
  handlers.get(type).push(fn);
  return () => off(type, fn);
}

export function off(type, fn) {
  const list = handlers.get(type);
  if (list)
    handlers.set(
      type,
      list.filter((h) => h !== fn),
    );
}

/** Call every handler for `type`, in subscription order, synchronously. */
export function emit(type, payload = {}) {
  const list = handlers.get(type);
  if (list) for (const fn of list) fn(payload);
}
