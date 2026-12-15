import {
  attackBonus, barrierRadius, canRevive, checkpoint, clearing, distance, dodgeTicks, guardianAttacks, guardianBody,
  guardianCore, guardianHP, guardianSpawn, inClearing, maxHP, maxStance, meleeRange,
  reviveTicks, safeLane, sameParty, shockwave, starterCloak, starterWeapon, step, tickRate, walkSpeed, waveRadius, weapons,
  shareRadius, walkable, type Actor, type Cloak, type Damage, type Difficulty, type Hero, type Point, type Weapon
} from "./world.ts";
import { skillDamage, type SetCounts } from "./rewards.ts";

export type Skill = "bolt" | "burst" | "dodge" | "defend" | "link";
export type Score = {
  name: Hero; damage: number; rescues: number; combos: number; dodges: number;
  breaks: number; saved: number; freed: number; healing: number;
};
export type Fighter = Actor & {
  arena: number; rescueSpent: boolean; root: number; sets: SetCounts; halo: boolean; crown: boolean;
  defense: number; barrier: number; shadow: (Point & { ticks: number }) | null;
  perfect: number; shield: number; empowered: number; spirit: number; link: number;
  mark: number; exposed: number; exposeTime: number; comboDelay: number;
  feedback: { text: string; ticks: number } | null;
  leader: Hero | null; level: number; disconnected: boolean;
  reviving: { target: Hero; ticks: number } | null; protection: number;
  cloak: Cloak;
  weapon: Weapon;
  nextHand: -1 | 1;
  casting: { dx: number; dy: number; strong: boolean; age: number } | null;
  hp: number; bolt: number; burst: number; charges: number; recharge: number;
  dodge: number; dash: Point; hurt: number;
  stats: { maxHP: number; power: number; stance: number };
};
type Attack = Point & { dx: number; dy: number; strong: boolean; owner: Hero; damage: number; stance: number;
  weapon: Weapon; critical: boolean; echo: boolean };
type Bolt = Attack & { life: number };
type Slash = Attack & { age: number; hand?: -1 | 1 };
const groupHP = 4050;
const groupStance = 160;
const impactTicks = 6;
export type EncounterState = {
  phase: "idle" | "chase" | "swing" | "warning" | "impact" | "recover" | "stagger" | "rest" | "windup" | "wave" | "prison" | "share";
  difficulty: Difficulty; eclipse: boolean; explosion: number; event: { text: string; ticks: number } | null;
  rage: boolean; combo: 0 | 1 | 2; vulnerability: number;
  guardian: Point; prey: Hero | null; groupSize: number;
  attack: keyof typeof guardianAttacks;
  remaining: number; hp: number; maxHP: number; stance: number; maxStance: number;
  targets: Point[]; bolts: Bolt[]; slashes: Slash[]; hit: number;
};

export function fighter(actor: Actor, stats = { maxHP, power: 0, stance: 0 }, weapon = starterWeapon(actor.name), cloak = starterCloak(actor.name), level = 1): Fighter {
  return { ...actor, stats, weapon, cloak, level, leader: null, disconnected: false, reviving: null, protection: 0,
    arena: 0, rescueSpent: false, root: 0, sets: { Guardian: 0, Whisperwood: 0, Shadowleaf: 0 }, halo: false, crown: false,
    defense: 0, barrier: 0, shadow: null, perfect: 0, shield: 0, empowered: 0, spirit: 0, link: 0,
    mark: 0, exposed: 0, exposeTime: 0, comboDelay: 0, feedback: null,
    nextHand: -1, casting: null, hp: stats.maxHP, bolt: 0, burst: 0, charges: 2, recharge: 0,
    dodge: 0, dash: { x: 0, y: 0 }, hurt: 0 };
}

export function respawn(p: Fighter) {
  const fresh = fighter({ ...checkpoint(p.name), name: p.name, dx: 0, dy: 0 }, p.stats, p.weapon, p.cloak, p.level);
  Object.assign(p, fresh, { leader: p.leader, disconnected: p.disconnected, arena: p.arena,
    sets: p.sets, halo: p.halo, crown: p.crown, defense: p.defense, rescueSpent: p.rescueSpent });
}

function fresh(difficulty: Difficulty): EncounterState {
  const hp = difficulty === "Normal" ? guardianHP : difficulty === "Hard" ? 1200 : 2100;
  return { difficulty, eclipse: false, explosion: 0, event: null,
    phase: "idle", attack: "strike", remaining: 0, hp, maxHP: hp,
    guardian: { ...guardianSpawn }, prey: null, groupSize: 1, rage: false, combo: 0, vulnerability: 0,
    stance: maxStance, maxStance, targets: [], bolts: [], slashes: [], hit: 0 };
}

function advance(p: Fighter, boss: Point) {
  if (!p.hp) return false;
  const busy = p.dx || p.dy || p.hurt || p.dodge || p.bolt || p.burst || p.recharge || p.casting ||
    p.defense || p.barrier || p.shadow || p.perfect || p.shield || p.link || p.feedback || p.mark || p.exposeTime || p.comboDelay;
  const recovery = p.link ? 2 : 1;
  if (p.defense) p.defense = Math.max(0, p.defense - recovery);
  for (const key of ["barrier", "perfect", "shield", "mark", "comboDelay"] as const) if (p[key]) p[key]--;
  if (p.exposeTime && !--p.exposeTime) p.exposed = 0;
  if (p.feedback && !--p.feedback.ticks) p.feedback = null;
  if (p.shadow && !--p.shadow.ticks) p.shadow = null;
  if (p.casting && ++p.casting.age > (p.casting.strong ? 10 : 7)) p.casting = null;
  if (p.hurt) p.hurt--;
  if (p.bolt) p.bolt--;
  if (p.burst) p.burst = Math.max(0, p.burst - recovery);
  if (p.recharge) {
    p.recharge--;
    if (!p.recharge) {
      p.charges++;
      if (p.charges < 2) p.recharge = 4 * tickRate;
    }
  }
  if (p.root) return true;
  if (p.dodge) {
    step(p, p.dash.x, p.dash.y, 240, boss);
    p.dodge--;
  } else step(p, p.dx, p.dy, walkSpeed * (p.sets.Shadowleaf >= 2 ? 1.05 : 1) * (p.perfect ? 1.3 : 1), boss);
  if (!inClearing(p)) p.hp = p.stats.maxHP;
  return !!busy;
}

export class Encounter {
  state: EncounterState;
  constructor(difficulty: Difficulty = "Normal") {
    this.state = fresh(difficulty);
  }
  readonly scores = new Map<Hero, Score>();
  private active: Fighter[] = [];
  private rescued = new Set<Hero>();
  private nextMechanic = 10 * tickRate;
  private prisonNext = true;
  private cutters = new Set<Hero>();
  private linkCaster = new Map<Hero, Hero>();
  get elapsed() { return this.clock; }
  readonly hits: Damage[] = [];
  readonly contributors = new Set<Hero>();
  private waveHits = new Set<Hero>();
  private waveNext = false;
  private clock = 0;
  private recent: { owner: Hero; damage: number; expires: number }[] = [];

  private reset() {
    this.state = fresh(this.state.difficulty);
    this.scores.clear();
    this.rescued.clear();
    this.cutters.clear();
    this.linkCaster.clear();
    this.nextMechanic = 10 * tickRate;
    this.prisonNext = true;
    this.clock = 0;
    this.contributors.clear();
    this.waveHits.clear();
    this.waveNext = false;
    this.recent = [];
  }

  private score(name: Hero) {
    let score = this.scores.get(name);
    if (!score) {
      score = { name, damage: 0, rescues: 0, combos: 0, dodges: 0, breaks: 0, saved: 0, freed: 0, healing: 0 };
      this.scores.set(name, score);
    }
    return score;
  }

  private charge(p: Fighter, amount: number) {
    if (!p.leader || p.link) return;
    const value = Math.min(100, p.spirit + amount);
    for (const ally of this.active) if (sameParty(ally, p)) ally.spirit = value;
  }

  private perfectDodge(p: Fighter) {
    const s = this.state;
    const danger = ((s.phase === "swing" || s.phase === "warning") && s.remaining <= .15 * tickRate &&
      s.targets.some(t => distance(p, t) <= guardianAttacks[s.attack].radius)) ||
      (s.phase === "share" && s.remaining <= .15 * tickRate && s.targets.some(t => distance(p, t) <= shareRadius));
    if (s.phase === "wave") {
      const gap = distance(p, s.guardian) - waveRadius(s.remaining) - shockwave.halfWidth;
      if (this.waveHits.has(p.name) || gap <= 0 || gap > shockwave.speed * .15 * tickRate || safeLane(s.guardian, p, s.eclipse)) return;
    } else if (!danger) return;
    p.perfect = 2 * tickRate;
    p.burst = Math.max(0, p.burst - tickRate);
    p.defense = Math.max(0, p.defense - 2 * tickRate);
    if (p.sets.Guardian >= 6) p.shield = 2 * tickRate;
    if (p.sets.Shadowleaf >= 6) p.empowered = 3;
    p.feedback = { text: "Perfect dodge!", ticks: tickRate };
    this.score(p.name).dodges++;
    this.charge(p, 5);
  }

  cast(p: Fighter, skill: Skill, aim: Point) {
    const s = this.state;
    if (!p.hp || p.disconnected || p.reviving || !inClearing(p) || s.phase === "rest" || p.dodge) return;
    if (skill === "link") {
      if (!p.leader || p.spirit < 100 || p.link || !this.active.some(a => a !== p && a.hp && sameParty(a, p))) return;
      for (const ally of this.active) if (sameParty(p, ally)) {
        ally.spirit = 0;
        if (ally.hp) {
          ally.link = 8 * tickRate;
          this.linkCaster.set(ally.name, p.name);
        }
      }
      return;
    }
    if (skill === "defend") {
      if (p.defense || p.root) return;
      if (p.weapon === "magic") {
        p.defense = 20 * tickRate;
        p.barrier = 4 * tickRate;
        p.casting = { age: 0, dx: 0, dy: -1, strong: true };
      } else {
        const angle = Math.atan2(s.guardian.y - p.y, s.guardian.x - p.x);
        for (const turn of [0, .45, -.45, .9, -.9, 1.4, -1.4, 1.9, -1.9]) {
          const destination = { map: p.map, x: s.guardian.x + 42 * Math.cos(angle + turn),
            y: s.guardian.y + 42 * Math.sin(angle + turn) };
          if (!inClearing(destination) || !walkable(destination, s.guardian)) continue;
          p.shadow = { x: p.x, y: p.y, ticks: 10 };
          Object.assign(p, destination);
          p.empowered = Math.max(1, p.empowered);
          p.defense = 12 * tickRate;
          break;
        }
      }
      return;
    }
    const length = Math.hypot(aim.x, aim.y);
    if (!Number.isFinite(length) || length < 0.01) return;
    const x = aim.x / length, y = aim.y / length;
    if (skill === "dodge") {
      if (!p.charges || p.root) return;
      this.perfectDodge(p);
      p.casting = null;
      if (p.charges === 2) p.recharge = 4 * tickRate;
      p.charges--;
      p.dodge = dodgeTicks;
      p.dash = p.dx || p.dy ? { x: p.dx, y: p.dy } : { x, y };
    } else if (!p[skill]) {
      const strong = skill === "burst";
      const kit = weapons[p.weapon];
      p[skill] = strong ? Math.round(3 * tickRate * (p.sets.Whisperwood >= 4 ? .85 : 1)) : kit.interval;
      const critical = p.empowered > 0 || (p.sets.Shadowleaf >= 4 && Math.random() < .1);
      if (p.empowered) p.empowered--;
      const hit = { x: p.x, y: p.y - 16, strong, owner: p.name, weapon: p.weapon, critical,
        echo: strong && p.weapon === "magic" && p.sets.Whisperwood >= 6,
        damage: Math.round(skillDamage(p.weapon, skill, p.stats.power, p.sets) * (critical ? 1.5 : 1) * (p.link ? 1.25 : 1)),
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

  private synergy(p: Fighter, attack: Attack) {
    if (!p.leader || p.comboDelay) return;
    const partner = this.active.find(a => a !== p && a.hp && !a.disconnected && sameParty(a, p) &&
      (attack.strong ? a.mark : a.exposed >= 3));
    if (!partner) return;
    const magic = attack.weapon === "magic";
    const label = attack.strong ? magic ? "Twin Nova" : "Arcane Detonation" : magic ? "Shatter" : "Cross Cut";
    if (attack.strong) partner.mark = 0;
    else partner.exposed = partner.exposeTime = 0;
    if (attack.strong || !magic) attack.damage += attack.strong ? 12 : 6;
    else attack.stance += 12;
    p.comboDelay = 4 * tickRate;
    this.score(p.name).combos++;
    this.score(partner.name).combos++;
    this.charge(p, 10);
    this.state.event = { text: `${label} · ${partner.name} + ${p.name}`, ticks: 40 };
  }

  private hit(attack: Attack) {
    const s = this.state;
    const p = this.active.find(a => a.name === attack.owner);
    if (p?.hp && p.leader) {
      this.synergy(p, attack);
      if (attack.weapon === "magic" && attack.strong) p.mark = 5 * tickRate;
      if (attack.weapon === "daggers") {
        p.exposed = Math.min(3, p.exposed + 1);
        p.exposeTime = 5 * tickRate;
      }
    }
    s.hit = 5;
    this.contributors.add(attack.owner);
    const damage = Math.min(s.hp, Math.round(attack.damage * (1 + s.vulnerability / 100)) * (s.phase === "stagger" ? 2 : 1));
    this.hits.push({ ...guardianCore(s.guardian), source: attack.owner, amount: damage,
      critical: s.phase === "stagger" || attack.critical, incoming: false });
    this.score(attack.owner).damage += damage;
    this.recent.push({ owner: attack.owner, damage, expires: this.clock + 5 * tickRate });
    s.hp -= damage;
    if (attack.echo && s.hp) {
      const amount = Math.min(s.hp, Math.ceil(damage / 2));
      s.explosion = 12;
      s.hp -= amount;
      this.score(attack.owner).damage += amount;
      this.hits.push({ ...guardianCore(s.guardian), amount, incoming: false, critical: false, source: attack.owner });
    }
    if (!s.hp) {
      s.phase = "rest";
      s.rage = false;
      s.vulnerability = 0;
      s.combo = 0;
      s.prey = null;
      s.remaining = 15 * tickRate;
      s.targets = [];
      s.bolts = [];
      s.slashes = [];
    } else if (s.phase !== "stagger") {
      s.stance = Math.max(0, s.stance - attack.stance);
      if (!s.stance) {
        this.score(attack.owner).breaks++;
        if (p) this.charge(p, 10);
        s.phase = "stagger";
        s.combo = 0;
        s.prey = null;
        s.remaining = 3 * tickRate;
        s.targets = [];
      }
    }
  }

  private cutRoot(prisoner: Fighter, attack: Attack) {
    const amount = Math.min(attack.damage, prisoner.root);
    prisoner.root -= amount;
    this.hits.push({ x: prisoner.x, y: prisoner.y - 20, amount, source: attack.owner, incoming: false, critical: false });
    if (attack.owner !== prisoner.name) this.cutters.add(attack.owner);
    if (prisoner.root) return;
    for (const name of this.cutters) {
      this.score(name).freed++;
      this.contributors.add(name);
    }
    const helper = this.active.find(a => this.cutters.has(a.name) && sameParty(a, prisoner));
    if (helper) this.charge(helper, 10);
    this.state.event = { text: `${prisoner.name} broke free!`, ticks: 36 };
  }

  private attacks(inside: Fighter[]) {
    const s = this.state;
    const core = guardianCore(s.guardian);
    for (const b of s.bolts) {
      b.x += b.dx;
      b.y += b.dy;
      b.life--;
      const prisoner = inside.find(p => p.root && Math.hypot(b.x - p.x, b.y - p.y + 14) <= 18);
      if (prisoner) {
        b.life = 0;
        this.cutRoot(prisoner, b);
        continue;
      }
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
      const prisoner = inside.find(a => a.root && (a === p || (distance(a, p) <= meleeRange &&
        (a.x - p.x) * slash.dx + (a.y - p.y) * slash.dy >= distance(a, p) * .5)));
      if (prisoner) {
        this.cutRoot(prisoner, slash);
        continue;
      }
      const facing = (core.x - slash.x) * slash.dx + (core.y - slash.y) * slash.dy;
      if (distance(p, s.guardian) > meleeRange || facing < distance(slash, core) * .5) continue;
      this.hit(slash);
      if (!s.hp) return;
    }
    s.slashes = s.slashes.filter(slash => slash.age < 5);
  }

  private swing(target: Fighter, combo: EncounterState["combo"]) {
    const s = this.state;
    s.attack = "strike";
    s.phase = "swing";
    s.combo = combo;
    this.waveNext = s.rage;
    s.prey = target.name;
    s.remaining = guardianAttacks.strike.swingTicks;
    s.targets = [{ x: target.x, y: target.y }];
  }

  private windup() {
    const s = this.state;
    this.waveNext = false;
    s.phase = "windup";
    s.remaining = shockwave.warningTicks;
    s.combo = 0;
    s.targets = [];
    s.prey = null;
    this.waveHits.clear();
  }

  private hurt(p: Fighter, damage: number) {
    if (p.dodge || p.protection || p.shadow || p.shield) return;
    const difficulty = this.state.difficulty;
    damage = Math.round(damage * (difficulty === "Nightmare" ? 1.35 : difficulty === "Hard" ? 1.15 : 1));
    if (p.sets.Guardian >= 4) damage = Math.round(damage * .9);
    const caster = this.active.find(a => a !== p && a.hp && a.barrier && distance(a, p) <= barrierRadius);
    if (caster || p.barrier) {
      if (caster) {
        this.score(caster.name).saved += Math.floor(damage / 2);
        this.contributors.add(caster.name);
      }
      damage = Math.ceil(damage / 2);
    }
    this.hits.push({ x: p.x, y: p.y - 20, amount: Math.min(p.hp, damage),
      source: p.name, incoming: true, critical: false });
    p.hp = Math.max(0, p.hp - damage);
    p.reviving = null;
    p.hurt = p.hp ? 12 : 0;
    if (!p.hp) {
      p.dx = p.dy = 0;
      p.casting = null;
      p.barrier = p.root = p.link = p.mark = p.exposed = p.empowered = 0;
      p.feedback = null;
    }
  }

  private chase(inside: Fighter[], bodies: Fighter[]) {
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
      this.swing(target, s.rage ? 1 : 0);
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
      if (bodies.some(p => distance(p, { x, y }) <= guardianBody)) continue;
      s.guardian = { x, y };
      break;
    }
  }

  tick(players: Fighter[]) {
    this.hits.length = 0;
    const changed = this.simulate(players);
    let recovering = false;
    for (const p of players) {
      p.rescueSpent = this.rescued.has(p.name);
      if (!p.hp || !inClearing(p) || this.state.phase === "rest" || this.state.phase === "idle") {
        p.barrier = p.root = p.mark = p.exposed = p.empowered = p.link = p.spirit = p.shield = p.perfect = 0;
        p.shadow = null;
      }
      if (this.state.phase !== "prison") p.root = 0;
      if (p.protection) {
        p.protection--;
        recovering = true;
      }
      if (!p.hp && (p.rescueSpent || !players.some(ally => sameParty(p, ally) && ally.hp && !ally.disconnected && inClearing(ally)))) {
        respawn(p);
        recovering = true;
      }
    }
    // Resolve after impacts: a hit on the last tick still interrupts a rescue.
    for (const p of players) {
      const rescue = p.reviving;
      if (!rescue) continue;
      recovering = true;
      const target = players.find(ally => ally.name === rescue.target);
      if (!target || !canRevive(p, target) || p.dx || p.dy || p.dodge) {
        p.reviving = null;
      } else if (++rescue.ticks >= reviveTicks) {
        target.hp = Math.ceil(target.stats.maxHP * .35);
        target.protection = 3 * tickRate;
        if (this.state.difficulty === "Nightmare") {
          this.rescued.add(target.name);
          target.rescueSpent = true;
        }
        this.contributors.add(p.name);
        this.score(p.name).rescues++;
        this.charge(p, 15);
        p.reviving = null;
      }
    }
    return changed || recovering;
  }

  private simulate(players: Fighter[]) {
    let changed = false;
    const s = this.state;
    for (const p of players) if (advance(p, s.guardian)) changed = true;
    const bodies = players.filter(inClearing);
    const inside = bodies.filter(p => p.hp > 0);
    this.active = inside;
    if (s.hit) s.hit--;
    if (s.explosion) s.explosion--;
    if (s.event && !--s.event.ticks) s.event = null;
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
    this.clock++;
    for (const p of inside) {
      if (!p.leader) p.spirit = p.link = p.mark = p.exposed = 0;
      else p.spirit = Math.max(...inside.filter(a => sameParty(p, a)).map(a => a.spirit));
      if (p.link && --p.link % tickRate === 0 && p.hp < p.stats.maxHP) {
        const caster = inside.find(a => a.name === this.linkCaster.get(p.name));
        if (caster && sameParty(p, caster) && distance(caster, p) <= 110) {
          const amount = Math.min(5, p.stats.maxHP - p.hp);
          p.hp += amount;
          if (caster !== p) {
            this.score(caster.name).healing += amount;
            this.contributors.add(caster.name);
          }
        }
      }
    }
    while (this.recent.length && this.recent[0]!.expires <= this.clock) this.recent.shift();
    // Keep damage dealt and the largest group size through knockouts and re-entry.
    if (inside.length > s.groupSize) {
      const hardened = s.groupSize > 1 && s.maxStance === groupStance * s.groupSize;
      s.groupSize = inside.length;
      const total = Math.round(groupHP * s.groupSize * (s.difficulty === "Nightmare" ? 1.5 : s.difficulty === "Hard" ? 1.25 : 1));
      // Late arrivals must not push the Guardian back above its Rage threshold.
      s.hp = s.rage ? Math.floor(s.hp * total / s.maxHP) : s.hp + total - s.maxHP;
      s.maxHP = total;
      const stance = s.groupSize * (hardened ? groupStance : maxStance / 2);
      if (s.phase !== "stagger") s.stance += stance - s.maxStance;
      s.maxStance = stance;
    }
    // In longer group fights, Rage gradually exposes the core without granting free damage.
    if (s.rage && s.groupSize > 1) {
      const normal = s.difficulty === "Normal";
      const seconds = Math.max(0, this.clock / tickRate - (normal ? 70 : 60));
      s.vulnerability = Math.min(normal ? 200 : 100, 10 * Math.floor(seconds / (normal ? 1 : 4)));
    }
    const wasStaggered = s.phase === "stagger";
    this.attacks(inside);
    if (s.hp && s.difficulty === "Nightmare" && !s.eclipse && s.hp <= s.maxHP * .2) {
      s.eclipse = true;
      s.rage = true;
      this.waveNext = true;
      if (s.phase !== "stagger") {
        this.windup();
        return true;
      }
    }
    if (s.hp && !s.rage && s.hp <= s.maxHP * .4) {
      s.rage = true;
      this.waveNext = true;
      if (s.phase !== "stagger") {
        this.windup();
        return true;
      }
    }
    if (!wasStaggered && s.phase === "stagger") return true;
    if (!s.hp) {
      s.eclipse = false;
      this.rescued.clear();
      for (const p of bodies) {
        p.hp = p.stats.maxHP;
        p.reviving = null;
        p.protection = 0;
      }
      return true;
    }
    if (s.phase === "wave") {
      const radius = waveRadius(--s.remaining);
      for (const p of inside) {
        if (this.waveHits.has(p.name) || Math.abs(distance(p, s.guardian) - radius) > shockwave.halfWidth) continue;
        this.waveHits.add(p.name);
        if (!safeLane(s.guardian, p, s.eclipse)) this.hurt(p, shockwave.damage);
      }
      if (!inside.some(p => p.hp)) this.reset();
      else if (!s.remaining) {
        s.phase = "recover";
        s.remaining = tickRate;
      }
      return true;
    }
    if (s.phase === "share" || s.phase === "prison") {
      const target = inside.find(p => p.name === s.prey);
      if (target && (s.phase === "share" || target.root)) {
        s.targets = [{ x: target.x, y: target.y }];
        if (--s.remaining > 0) return true;
        if (s.phase === "share") {
          const group = inside.filter(p => distance(p, target) <= shareRadius);
          for (const p of group) this.hurt(p, Math.ceil(90 / group.length));
        } else target.root = 0;
      }
      if (!inside.some(p => p.hp)) this.reset();
      else {
        s.phase = "recover";
        s.prey = null;
        s.targets = [];
        s.remaining = impactTicks;
      }
      return true;
    }
    if (s.remaining && --s.remaining > 0) {
      if (s.phase === "chase") this.chase(inside, bodies);
      return true;
    }
    if (s.phase === "windup") {
      s.phase = "wave";
      s.remaining = shockwave.travelTicks;
    } else if (s.phase === "warning" || s.phase === "swing") {
      const attack = guardianAttacks[s.attack];
      s.phase = "impact";
      if (s.combo !== 1) s.prey = null;
      s.remaining = impactTicks;
      for (const p of inside) {
        // A pair of overlapping telegraphs still resolves as one attack.
        if (s.targets.some(t => distance(t, p) <= attack.radius)) this.hurt(p, attack.damage);
      }
      if (!inside.some(p => p.hp)) this.reset();
    } else if (s.phase === "impact") {
      if (s.combo === 1) {
        const nearby = inside.filter(p => distance(p, s.guardian) <= meleeRange);
        const target = nearby.find(p => p.name === s.prey) ?? nearby[0];
        if (target) {
          this.swing(target, 2);
          return true;
        }
      }
      s.prey = null;
      s.phase = "recover";
      s.remaining = tickRate - impactTicks;
      s.targets = [];
    } else {
      if (s.phase === "stagger") {
        // Two opening bursts can interrupt, but repeated bursts cannot lock out every attack.
        if (s.groupSize > 1) s.maxStance = groupStance * s.groupSize;
        s.stance = s.maxStance;
      }
      if (this.clock >= this.nextMechanic) {
        const target = inside[Math.floor(Math.random() * inside.length)]!;
        const prison = this.prisonNext || inside.length === 1;
        this.prisonNext = !prison;
        this.nextMechanic = this.clock + tickRate * (s.eclipse ? 6 : s.difficulty === "Normal" ? 14 : 10);
        s.phase = prison ? "prison" : "share";
        s.prey = target.name;
        s.targets = [{ x: target.x, y: target.y }];
        s.combo = 0;
        s.remaining = prison ? 4 * tickRate : 75;
        if (prison) {
          this.cutters.clear();
          target.dodge = 0;
          target.reviving = null;
          target.root = inside.length === 1 ? 8 : 24;
        }
      } else if (s.rage && (s.phase === "chase" || this.waveNext)) {
        this.windup();
      } else if (!s.rage && s.phase !== "idle" && s.attack === "strike" && Math.random() < .45) {
        s.attack = "slam";
        s.phase = "warning";
        s.prey = null;
        s.remaining = guardianAttacks.slam.warningTicks;
        s.targets = inside.map(p => ({ x: p.x, y: p.y }));
      } else {
        s.phase = "chase";
        s.remaining = 2 * tickRate;
        this.chase(inside, bodies);
      }
    }
    return true;
  }
}
