import { checkpoint, dodgeSpeed, inClearing, maxHP, rechargeTicks, starterCloak, starterWeapon, step, walkSpeed,
  type Actor, type Appearance, type Cloak, type Hero, type Point, type Weapon } from "./world.ts";
import { iceGrip } from "./balance/arena.ts";
import type { SetCounts } from "./rewards.ts";

export type Fighter = Actor & {
  arena: number; rescueSpent: boolean; defeated: boolean; root: number; sets: SetCounts; halo: boolean; crown: boolean;
  defense: number; barrier: number; shadow: (Point & { ticks: number }) | null;
  perfect: number; shield: number; empowered: number; spirit: number; link: number;
  mark: number; exposed: number; exposeTime: number; comboDelay: number;
  feedback: { text: string; ticks: number } | null;
  leader: Hero | null; level: number; disconnected: boolean;
  reviving: { target: Hero; ticks: number } | null; protection: number;
  cloak: Cloak;
  appearance: Appearance;
  weapon: Weapon;
  nextHand: -1 | 1;
  casting: { dx: number; dy: number; strong: boolean; age: number; bloom?: boolean; focus?: boolean; drain?: boolean } | null;
  sustain: number; energy: number; sync: number; syncLeader: Hero | null;
  ultimate: { age: number; critical: boolean; damage: number; synced: boolean } | null;
  counter: number; riposte: number; vines: number; icy: boolean; drift: Point;
  hp: number; bolt: number; burst: number; charges: number; recharge: number;
  dodge: number; dash: Point; hurt: number;
  evade: (Point & { perfect: boolean; confirmed: boolean }) | null;
  stats: { maxHP: number; power: number; stance: number };
};

export function fighter(actor: Actor, stats = { maxHP, power: 0, stance: 0 }, weapon = starterWeapon(actor.name), cloak = starterCloak(actor.name), level = 1): Fighter {
  return { ...actor, stats, weapon, cloak, level, appearance: "Fox", leader: null, disconnected: false, reviving: null, protection: 0,
    arena: 0, rescueSpent: false, defeated: false, root: 0, sets: { Guardian: 0, Whisperwood: 0, Shadowleaf: 0 }, halo: false, crown: false,
    defense: 0, sustain: 0, energy: 0, sync: 0, syncLeader: null, ultimate: null, counter: 0, riposte: 0,
    vines: 0, icy: false, drift: { x: 0, y: 0 },
    barrier: 0, shadow: null, perfect: 0, shield: 0, empowered: 0, spirit: 0, link: 0,
    mark: 0, exposed: 0, exposeTime: 0, comboDelay: 0, feedback: null,
    nextHand: -1, casting: null, hp: stats.maxHP, bolt: 0, burst: 0, charges: 2, recharge: 0,
    dodge: 0, dash: { x: 0, y: 0 }, evade: null, hurt: 0 };
}

export function respawn(p: Fighter) {
  const fresh = fighter({ ...checkpoint(p.name), name: p.name, dx: 0, dy: 0 }, p.stats, p.weapon, p.cloak, p.level);
  Object.assign(p, fresh, { leader: p.leader, disconnected: p.disconnected, arena: p.arena,
    appearance: p.appearance, sets: p.sets, halo: p.halo, crown: p.crown, defense: p.defense, sustain: p.sustain, rescueSpent: p.rescueSpent });
}

export function advance(p: Fighter, boss: Point, confined: boolean) {
  if (!p.hp) return false;
  const busy = p.dx || p.dy || p.hurt || p.dodge || p.bolt || p.burst || p.recharge || p.casting ||
    p.defense || p.sustain || p.ultimate || p.barrier || p.shadow || p.perfect || p.shield || p.link || p.feedback || p.mark || p.exposeTime || p.comboDelay;
  if (p.vines && !--p.vines) p.root = 0;
  const recovery = p.link ? 2 : 1;
  if (p.defense) p.defense = Math.max(0, p.defense - recovery);
  if (p.burst) p.burst = Math.max(0, p.burst - recovery);
  for (const key of ["barrier", "perfect", "shield", "mark", "comboDelay", "counter", "sync", "sustain", "hurt", "bolt"] as const) {
    if (p[key]) p[key]--;
  }
  if (p.exposeTime && !--p.exposeTime) p.exposed = 0;
  if (p.feedback && !--p.feedback.ticks) p.feedback = null;
  if (p.shadow && !--p.shadow.ticks) p.shadow = null;
  if (p.casting && ++p.casting.age > (p.casting.strong ? 10 : 7)) p.casting = null;
  if (p.recharge && !--p.recharge) {
    p.charges++;
    if (p.charges < 2) p.recharge = rechargeTicks;
  }
  if (p.root) return true;
  if (p.dodge) {
    step(p, p.dash.x, p.dash.y, dodgeSpeed, boss, confined);
  } else {
    const grip = p.icy ? iceGrip : 1;
    p.drift.x += (p.dx - p.drift.x) * grip;
    p.drift.y += (p.dy - p.drift.y) * grip;
    const speed = walkSpeed * (p.sets.Shadowleaf >= 2 ? 1.05 : 1) * (p.perfect ? 1.3 : 1);
    const momentum = p.icy ? Math.min(1, Math.hypot(p.drift.x, p.drift.y)) : 1;
    if (momentum > .05) step(p, p.drift.x, p.drift.y, speed * momentum, boss, confined);
  }
  if (!inClearing(p)) p.hp = p.stats.maxHP;
  return !!busy;
}
