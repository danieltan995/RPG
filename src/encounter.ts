import {
  attackBonus, checkpoint, clearing, distance, dodgeTicks, guardianAttacks, guardianBody,
  guardianCore, guardianHP, guardianSpawn, inClearing, maxHP, maxStance, meleeRange,
  starterCloak, starterWeapon, step, tickRate, walkSpeed, weapons,
  type Actor, type Cloak, type Hero, type Point, type Weapon
} from "./world.ts";

export type Skill = "bolt" | "burst" | "dodge";
export type Fighter = Actor & {
  cloak: Cloak;
  weapon: Weapon;
  nextHand: -1 | 1;
  casting: { dx: number; dy: number; strong: boolean; age: number } | null;
  hp: number; bolt: number; burst: number; charges: number; recharge: number;
  dodge: number; dash: Point; hurt: number;
  stats: { maxHP: number; power: number; stance: number };
};
type Attack = Point & { dx: number; dy: number; strong: boolean; owner: Hero; damage: number; stance: number };
type Bolt = Attack & { life: number };
type Slash = Attack & { age: number; hand?: -1 | 1 };
const groupHP = 5250;
const groupStance = 160;
const impactTicks = 6;
export type EncounterState = {
  phase: "idle" | "chase" | "swing" | "warning" | "impact" | "recover" | "stagger" | "rest";
  guardian: Point; prey: Hero | null; groupSize: number;
  attack: keyof typeof guardianAttacks;
  remaining: number; hp: number; maxHP: number; stance: number; maxStance: number;
  targets: Point[]; bolts: Bolt[]; slashes: Slash[]; hit: number;
};

export function fighter(actor: Actor, stats = { maxHP, power: 0, stance: 0 }, weapon = starterWeapon(actor.name), cloak = starterCloak(actor.name)): Fighter {
  return { ...actor, stats, weapon, cloak, nextHand: -1, casting: null, hp: stats.maxHP, bolt: 0, burst: 0, charges: 2, recharge: 0,
    dodge: 0, dash: { x: 0, y: 0 }, hurt: 0 };
}

function fresh(): EncounterState {
  return { phase: "idle", attack: "strike", remaining: 0, hp: guardianHP, maxHP: guardianHP,
    guardian: { ...guardianSpawn }, prey: null, groupSize: 1,
    stance: maxStance, maxStance, targets: [], bolts: [], slashes: [], hit: 0 };
}

function advance(p: Fighter, boss: Point) {
  const busy = p.dx || p.dy || p.hurt || p.dodge || p.bolt || p.burst || p.recharge || p.casting;
  if (p.casting && ++p.casting.age > (p.casting.strong ? 10 : 7)) p.casting = null;
  if (p.hurt) p.hurt--;
  if (p.bolt) p.bolt--;
  if (p.burst) p.burst--;
  if (p.recharge) {
    p.recharge--;
    if (!p.recharge) {
      p.charges++;
      if (p.charges < 2) p.recharge = 4 * tickRate;
    }
  }
  if (p.dodge) {
    step(p, p.dash.x, p.dash.y, 240, boss);
    p.dodge--;
  } else step(p, p.dx, p.dy, walkSpeed, boss);
  if (!inClearing(p)) p.hp = p.stats.maxHP;
  return !!busy;
}

export class Encounter {
  state = fresh();
  readonly contributors = new Set<Hero>();
  private clock = 0;
  private recent: { owner: Hero; damage: number; expires: number }[] = [];

  private reset() {
    this.state = fresh();
    this.contributors.clear();
    this.recent = [];
  }

  cast(p: Fighter, skill: Skill, aim: Point) {
    const s = this.state;
    if (!inClearing(p) || s.phase === "rest" || p.dodge) return;
    const length = Math.hypot(aim.x, aim.y);
    if (!Number.isFinite(length) || length < 0.01) return;
    const x = aim.x / length, y = aim.y / length;
    if (skill === "dodge") {
      if (!p.charges) return;
      p.casting = null;
      if (p.charges === 2) p.recharge = 4 * tickRate;
      p.charges--;
      p.dodge = dodgeTicks;
      p.dash = p.dx || p.dy ? { x: p.dx, y: p.dy } : { x, y };
    } else if (!p[skill]) {
      const strong = skill === "burst";
      const kit = weapons[p.weapon];
      p[skill] = strong ? 3 * tickRate : kit.interval;
      const hit = { x: p.x, y: p.y - 16, strong, owner: p.name,
        damage: kit[skill].damage + attackBonus(p.weapon, p.stats.power),
        stance: kit[skill].stance + attackBonus(p.weapon, p.stats.stance) };
      if (p.weapon === "daggers") {
        for (let i = 0; i < (strong ? kit.hits : 1); i++) {
          s.slashes.push({ ...hit, dx: x, dy: y, age: -i * 4 });
        }
      } else {
        if (strong || !p.casting?.strong) p.casting = { dx: x, dy: y, strong, age: 0 };
        s.bolts.push({ ...hit, dx: x * 11, dy: y * 11, life: tickRate });
      }
    }
  }

  private hit(attack: Attack) {
    const s = this.state;
    s.hit = 5;
    this.contributors.add(attack.owner);
    const damage = attack.damage * (s.phase === "stagger" ? 2 : 1);
    this.recent.push({ owner: attack.owner, damage, expires: this.clock + 5 * tickRate });
    s.hp = Math.max(0, s.hp - damage);
    if (!s.hp) {
      s.phase = "rest";
      s.prey = null;
      s.remaining = 15 * tickRate;
      s.targets = [];
      s.bolts = [];
      s.slashes = [];
    } else if (s.phase !== "stagger") {
      s.stance = Math.max(0, s.stance - attack.stance);
      if (!s.stance) {
        s.phase = "stagger";
        s.prey = null;
        s.remaining = 2 * tickRate;
        s.targets = [];
      }
    }
  }

  private attacks(inside: Fighter[]) {
    const s = this.state;
    const core = guardianCore(s.guardian);
    for (const b of s.bolts) {
      b.x += b.dx;
      b.y += b.dy;
      b.life--;
      if (distance(b, core) > 31) continue;
      b.life = 0;
      this.hit(b);
      if (!s.hp) return;
    }
    s.bolts = s.bolts.filter(b => b.life > 0);
    for (const slash of s.slashes) {
      const p = inside.find(player => player.name === slash.owner);
      if (!p || p.dodge) {
        slash.age = 5;
        continue;
      }
      if (slash.age++ !== 0) continue;
      // Assign hands on execution, since basic strikes can land between flurry hits.
      slash.hand = p.nextHand;
      p.nextHand = p.nextHand === -1 ? 1 : -1;
      // Each swing follows the fox but keeps the aim chosen at the start of the flurry.
      slash.x = p.x;
      slash.y = p.y - 16;
      const facing = (core.x - slash.x) * slash.dx + (core.y - slash.y) * slash.dy;
      if (distance(p, s.guardian) > meleeRange || facing < distance(slash, core) * .5) continue;
      this.hit(slash);
      if (!s.hp) return;
    }
    s.slashes = s.slashes.filter(slash => slash.age < 5);
  }

  private chase(inside: Fighter[]) {
    const s = this.state, boss = s.guardian;
    const damage = new Map<Hero, number>();
    for (const hit of this.recent) damage.set(hit.owner, (damage.get(hit.owner) ?? 0) + hit.damage);
    const target = inside.reduce((a, b) => {
      const difference = (damage.get(a.name) ?? 0) - (damage.get(b.name) ?? 0);
      if (difference) return difference > 0 ? a : b;
      return distance(a, boss) <= distance(b, boss) ? a : b;
    });
    s.prey = target.name;
    if (distance(target, boss) <= guardianAttacks.strike.reach) {
      s.attack = "strike";
      s.phase = "swing";
      s.remaining = guardianAttacks.strike.swingTicks;
      s.targets = [{ x: target.x, y: target.y }];
      return;
    }

    const edge = clearing.width - guardianBody;
    const north = clearing.north + guardianBody, south = clearing.entrance - guardianBody;
    const goalX = Math.max(-edge, Math.min(edge, target.x));
    const goalY = Math.max(north, Math.min(south, target.y));
    const angle = Math.atan2(goalY - boss.y, goalX - boss.x);
    const stride = walkSpeed / tickRate;
    // Reject blocked steps instead of clamping them in place against a wall.
    for (const turn of [0, .6, -.6, 1.2, -1.2, Math.PI / 2, -Math.PI / 2, 1.9, -1.9, 2.3, -2.3]) {
      const x = boss.x + Math.cos(angle + turn) * stride;
      const y = boss.y + Math.sin(angle + turn) * stride;
      if (Math.abs(x) > edge || y < north || y > south) continue;
      if (inside.some(p => distance(p, { x, y }) <= guardianBody)) continue;
      s.guardian = { x, y };
      break;
    }
  }

  tick(players: Fighter[]) {
    this.clock++;
    while (this.recent.length && this.recent[0]!.expires <= this.clock) this.recent.shift();
    let changed = false;
    const s = this.state;
    for (const p of players) if (advance(p, s.guardian)) changed = true;
    const inside = players.filter(inClearing);
    if (s.hit) s.hit--;
    if (s.phase === "rest") {
      if (--s.remaining === 0) {
        this.reset();
        // A fox can stand on the original spawn while the Guardian rests elsewhere.
        if (inside.some(p => distance(p, guardianSpawn) <= guardianBody)) this.state.guardian = s.guardian;
      }
      return true;
    }
    if (!inside.length) {
      if (s.phase === "idle") return changed;
      this.reset();
      return true;
    }
    // Keep damage dealt and the largest group size through knockouts and re-entry.
    if (inside.length > s.groupSize) {
      const hardened = s.groupSize > 1 && s.maxStance === groupStance * s.groupSize;
      s.groupSize = inside.length;
      s.hp += groupHP * s.groupSize - s.maxHP;
      s.maxHP = groupHP * s.groupSize;
      const stance = s.groupSize * (hardened ? groupStance : maxStance / 2);
      if (s.phase !== "stagger") s.stance += stance - s.maxStance;
      s.maxStance = stance;
    }
    this.attacks(inside);
    if (!s.hp) {
      for (const p of inside) p.hp = p.stats.maxHP;
      return true;
    }
    if (s.remaining && --s.remaining > 0) {
      if (s.phase === "chase") this.chase(inside);
      return true;
    }
    if (s.phase === "warning" || s.phase === "swing") {
      const attack = guardianAttacks[s.attack];
      s.phase = "impact";
      s.prey = null;
      s.remaining = impactTicks;
      for (const p of inside) {
        // A pair of overlapping telegraphs still resolves as one attack.
        if (p.dodge || !s.targets.some(t => distance(t, p) <= attack.radius)) continue;
        p.hp = Math.max(0, p.hp - attack.damage);
        p.hurt = 12;
        if (!p.hp) Object.assign(p, fighter({ ...checkpoint(p.name), name: p.name, dx: 0, dy: 0 }, p.stats, p.weapon, p.cloak));
      }
      if (!inside.some(inClearing)) this.reset();
    } else if (s.phase === "impact") {
      s.phase = "recover";
      s.remaining = tickRate - impactTicks;
      s.targets = [];
    } else {
      if (s.phase === "stagger") {
        // Two opening bursts can interrupt, but repeated bursts cannot lock out every attack.
        if (s.groupSize > 1) s.maxStance = groupStance * s.groupSize;
        s.stance = s.maxStance;
      }
      if (s.phase !== "idle" && s.attack === "strike" && Math.random() < .45) {
        s.attack = "slam";
        s.phase = "warning";
        s.prey = null;
        s.remaining = guardianAttacks.slam.warningTicks;
        s.targets = inside.map(p => ({ x: p.x, y: p.y }));
      } else {
        s.phase = "chase";
        s.remaining = 2 * tickRate;
        this.chase(inside);
      }
    }
    return true;
  }
}
