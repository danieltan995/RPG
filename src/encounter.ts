import {
  attackBonus, barrierRadius, canRevive, clearing, distance, dodgeTicks, guardianAttacks, guardianBody,
  guardianCore, guardianSpawn, inClearing, maxStance, meleeRange,
  counterTicks, difficultyStats, eclipseThreshold, groupHP, groupStance, impactTicks, meter, rageScaling, rageThreshold, rechargeTicks,
  shareDamage, shareTicks, specialCooldown, spiritLink, staggerTicks,
  reviveTicks, safeLane, sameParty, shockwave, tickRate, walkSpeed, waveRadius, weapons,
  rootPrison, shareRadius, type CombatCue, type Damage, type Difficulty, type Hero, type Point, type PracticeLesson, type Weapon
} from "./world.ts";
import { behind, gain, startUltimate } from "./abilities.ts";
import { advanceHazards, afterSlam, createArena, type Arena } from "./arena.ts";
import { skillDamage } from "./rewards.ts";
import { advance, type Fighter } from "./fighter.ts";
export { fighter, respawn, type Fighter } from "./fighter.ts";

export type Skill = "bolt" | "burst" | "dodge" | "defend" | "sustain" | "ultimate" | "link";
export type Score = {
  name: Hero; damage: number; rescues: number; combos: number; dodges: number;
  breaks: number; saved: number; freed: number; healing: number;
};
type Attack = Point & { dx: number; dy: number; strong: boolean; owner: Hero; damage: number; stance: number;
  weapon: Weapon; critical: boolean; echo: boolean; siphon?: boolean; special?: boolean };
type Bolt = Attack & { life: number; pierced?: boolean };
type Slash = Attack & { age: number; hand?: -1 | 1 };
export type EncounterState = {
  arena: Arena;
  phase: "idle" | "chase" | "swing" | "warning" | "impact" | "recover" | "stagger" | "rest" | "windup" | "wave" | "snare" | "prison" | "share";
  difficulty: Difficulty; eclipse: boolean; explosion: number; event: { text: string; ticks: number } | null;
  rage: boolean; combo: 0 | 1 | 2; vulnerability: number;
  guardian: Point; prey: Hero | null; groupSize: number;
  attack: keyof typeof guardianAttacks;
  remaining: number; hp: number; maxHP: number; stance: number; maxStance: number;
  targets: Point[]; bolts: Bolt[]; slashes: Slash[]; hit: number;
  opening: number;
  practice: { lesson: PracticeLesson; passed: boolean; attempts: number } | null;
};

function fresh(difficulty: Difficulty, lesson: PracticeLesson | null): EncounterState {
  const hp = difficultyStats[difficulty].soloHP;
  return { difficulty, arena: createArena(difficulty, !!lesson), eclipse: false, explosion: 0, event: null, opening: 0,
    practice: lesson ? { lesson, passed: false, attempts: 0 } : null,
    phase: "idle", attack: "strike", remaining: 0, hp, maxHP: hp,
    guardian: { ...guardianSpawn }, prey: null, groupSize: 1, rage: false, combo: 0, vulnerability: 0,
    stance: maxStance, maxStance, targets: [], bolts: [], slashes: [], hit: 0 };
}

export class Encounter {
  state: EncounterState;
  private readonly lesson: PracticeLesson | null;
  constructor(difficulty: Difficulty = "Normal", lesson: PracticeLesson | null = null) {
    this.lesson = lesson;
    this.state = fresh(difficulty, lesson);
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
  readonly cues: CombatCue[] = [];
  readonly contributors = new Set<Hero>();
  private waveHits = new Set<Hero>();
  private waveNext = false;
  private clock = 0;
  private recent: { owner: Hero; damage: number; expires: number }[] = [];
  private stanceWarned = false;

  private reset() {
    this.state = fresh(this.state.difficulty, this.lesson);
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
    this.stanceWarned = false;
  }

  private cue(p: Fighter, text: string, kind: CombatCue["kind"] = "defence") {
    this.cues.push({ x: p.x, y: p.y - 28, name: p.name, text, kind });
  }

  private opening() {
    this.state.opening = 2 * tickRate;
    this.state.event = { text: "Roots exposed! +50% stance damage for 2s", ticks: 2 * tickRate };
  }

  private practiceRound(inside: Fighter[]) {
    const s = this.state, practice = s.practice!;
    if ((practice.lesson === "share" || practice.lesson === "combo") && inside.length < 2) {
      s.phase = "recover";
      s.remaining = tickRate;
      s.event = { text: "Wait for a party member to enter the practice clearing.", ticks: tickRate };
      return;
    }
    if (!practice.attempts) {
      practice.attempts++;
      s.phase = "recover";
      s.remaining = 3 * tickRate;
      return;
    }
    practice.attempts++;
    for (const p of inside) {
      p.hp = p.stats.maxHP;
      p.burst = p.bolt = p.defense = p.sustain = p.energy = p.recharge = p.root = 0;
      p.ultimate = null;
      p.charges = 2;
    }
    s.opening = 0;
    s.stance = s.maxStance;
    this.stanceWarned = false;
    const target = inside.find(p => !p.disconnected) ?? inside[0]!;
    s.targets = [{ x: target.x, y: target.y }];
    s.prey = target.name;
    s.combo = 0;
    if (practice.lesson === "dodge") this.swing(target, 0);
    else if (practice.lesson === "roots") {
      s.phase = "snare";
      s.remaining = rootPrison.warningTicks;
    } else if (practice.lesson === "share") {
      s.phase = "share";
      s.remaining = shareTicks;
    } else {
      s.phase = "recover";
      s.remaining = 6 * tickRate;
      s.targets = [];
    }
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
      (s.phase === "share" && s.remaining <= .15 * tickRate && s.targets.some(t => distance(p, t) <= shareRadius)) ||
      (s.phase === "snare" && s.remaining <= .15 * tickRate && s.targets.some(t => distance(p, t) <= rootPrison.radius));
    if (s.phase === "wave") {
      const gap = distance(p, s.guardian) - waveRadius(s.remaining) - shockwave.halfWidth;
      if (this.waveHits.has(p.name) || gap <= 0 || gap > shockwave.speed * .15 * tickRate || safeLane(s.guardian, p, s.eclipse)) return;
    } else if (!danger) return;
    if (p.evade) p.evade.perfect = true;
  }

  private confirmDodge(p: Fighter) {
    if (p.evade?.confirmed) return;
    if (p.evade) p.evade.confirmed = true;
    this.cue(p, p.evade?.perfect ? "PERFECT DODGE!" : "DODGED!");
    if (this.state.practice?.lesson === "dodge") this.state.practice.passed = true;
    if (!p.evade?.perfect) return;
    p.perfect = 2 * tickRate;
    p.counter = counterTicks;
    gain(p, meter.perfect);
    p.burst = Math.max(0, p.burst - tickRate);
    p.defense = Math.max(0, p.defense - 2 * tickRate);
    if (p.sets.Guardian >= 6) p.shield = 2 * tickRate;
    if (p.sets.Shadowleaf >= 6) p.empowered = 3;
    p.feedback = { text: "Perfect dodge!", ticks: tickRate };
    this.score(p.name).dodges++;
    this.charge(p, 5);
  }

  private heal(caster: Fighter, target: Fighter, limit: number) {
    const amount = Math.min(limit, target.stats.maxHP - target.hp);
    if (amount <= 0 || !target.hp) return 0;
    target.hp += amount;
    target.feedback = { text: `+${amount} HP`, ticks: tickRate };
    if (caster !== target) {
      gain(caster, Math.min(amount, meter.help));
      this.score(caster.name).healing += amount;
      this.contributors.add(caster.name);
    }
    return amount;
  }

  cast(p: Fighter, skill: Skill, aim: Point) {
    const s = this.state;
    if (!p.hp || p.disconnected || p.reviving || !inClearing(p) || s.phase === "rest" || s.practice?.passed || p.dodge) return;
    if (skill === "link") {
      if (!p.leader || p.spirit < 100 || p.link || !this.active.some(a => a !== p && a.hp && sameParty(a, p))) return;
      for (const ally of this.active) if (sameParty(p, ally)) {
        ally.spirit = 0;
        if (ally.hp) {
          ally.link = spiritLink.duration;
          this.linkCaster.set(ally.name, p.name);
        }
      }
      return;
    }
    if (skill === "ultimate") {
      if (s.practice) return;
      const text = startUltimate(p, this.active, s.guardian, () => this.critical(p));
      if (text) s.event = { text, ticks: 2 * tickRate };
      return;
    }
    if (skill === "sustain") {
      if (p.sustain || p.root) return;
      const bloom = weapons[p.weapon].sustain;
      if ("radius" in bloom) {
        p.sustain = bloom.cooldown;
        p.casting = { age: 0, dx: 0, dy: -1, strong: true, bloom: true };
        this.heal(p, p, bloom.heal);
        for (const ally of this.active) {
          if (ally !== p && !ally.disconnected && distance(p, ally) <= bloom.radius) this.heal(p, ally, bloom.heal);
        }
        return;
      }
    }
    if (skill === "defend") {
      if (p.defense || p.root) return;
      const guard = weapons[p.weapon].defense;
      if ("duration" in guard) {
        p.defense = guard.cooldown;
        p.barrier = guard.duration;
        p.casting = { age: 0, dx: 0, dy: -1, strong: true };
        if (p.weapon === "sword") this.cue(p, "GUARD · Taunting", "teamwork");
      } else if (p.weapon === "bow") {
        p.defense = guard.cooldown;
        p.casting = { dx: 0, dy: -1, strong: true, age: 0, focus: true };
        p.empowered = Math.max(1, p.empowered);
        p.charges = Math.min(2, p.charges + 1);
        if (p.charges === 2) p.recharge = 0;
        this.cue(p, "FOCUS · Next hit +50%");
      } else if (behind(p, s.guardian)) {
        p.empowered = Math.max(1, p.empowered);
        p.defense = weapons.daggers.defense.cooldown;
      }
      return;
    }
    const length = Math.hypot(aim.x, aim.y);
    if (!Number.isFinite(length) || length < 0.01) return;
    const x = aim.x / length, y = aim.y / length;
    if (skill === "dodge") {
      if (!p.charges || p.root) return;
      p.feedback = { text: "Dodge!", ticks: 18 };
      p.evade = { x: p.x, y: p.y, perfect: false, confirmed: false };
      this.perfectDodge(p);
      p.casting = null;
      if (p.charges === 2) p.recharge = rechargeTicks;
      p.charges--;
      p.dodge = dodgeTicks;
      p.dash = p.dx || p.dy ? { x: p.dx, y: p.dy } : { x, y };
    } else if (!p[skill]) {
      if (skill === "bolt" && p.ultimate && !p.root && !p.counter) return;
      const strong = skill === "burst";
      const kit = weapons[p.weapon];
      const drain = skill === "sustain" && "damage" in kit.sustain ? kit.sustain : null;
      p[skill] = skill === "sustain" ? kit.sustain.cooldown :
        strong ? specialCooldown(p.sets.Whisperwood) : kit.interval;
      if (skill === "bolt" && !p.root && p.counter && distance(p, s.guardian) <= kit.counter.range) {
        p.counter = 0;
        p.riposte = 9;
        if (!kit.melee) p.casting = { dx: x, dy: y, strong: true, age: 0 };
        return;
      }
      const attack = drain ?? (strong ? kit.burst : kit.bolt);
      const damage = drain ? drain.damage + attackBonus(p.weapon, p.stats.power) :
        skillDamage(p.weapon, strong ? "burst" : "bolt", p.stats.power, p.sets);
      const critical = this.critical(p);
      const hit = { x: p.x, y: p.y - 16, strong, owner: p.name, weapon: p.weapon, critical,
        echo: strong && p.weapon === "magic" && p.sets.Whisperwood >= 6,
        damage: Math.round(damage * (critical ? 1.5 : 1) * (p.link ? spiritLink.multiplier : 1)),
        siphon: !!drain, stance: attack.stance + attackBonus(p.weapon, p.stats.stance) };
      if (kit.melee) {
        for (let i = 0; i < (strong ? kit.hits : 1); i++) {
          s.slashes.push({ ...hit, dx: x, dy: y, age: -i * 4 });
        }
      } else {
        if (strong || drain || (!p.casting?.strong && !p.casting?.drain)) {
          p.casting = { dx: x, dy: y, strong, age: 0, drain: !!drain };
        }
        if (p.root) this.cutRoot(p, hit);
        else {
          const speed = p.weapon === "bow" ? 13 : 11;
          s.bolts.push({ ...hit, dx: x * speed, dy: y * speed, life: tickRate });
        }
      }
    }
  }

  private critical(p: Fighter) {
    const critical = p.empowered > 0 || (p.sets.Shadowleaf >= 4 && Math.random() < .1);
    if (p.empowered) p.empowered--;
    return critical;
  }

  private synergy(p: Fighter, attack: Attack) {
    if (!p.leader || p.comboDelay) return;
    const partner = this.active.find(a => a !== p && a.hp && !a.disconnected && sameParty(a, p) &&
      (attack.strong ? a.mark : a.exposed >= 3));
    if (!partner) return;
    const ranged = !weapons[attack.weapon].melee;
    const label = attack.strong ? ranged ? "Twin Nova" : "Arcane Detonation" : ranged ? "Shatter" : "Cross Cut";
    if (attack.strong) partner.mark = 0;
    else partner.exposed = partner.exposeTime = 0;
    if (attack.strong || !ranged) attack.damage += attack.strong ? 12 : 6;
    else attack.stance += 12;
    p.comboDelay = 4 * tickRate;
    this.score(p.name).combos++;
    this.score(partner.name).combos++;
    gain(p, meter.combo);
    gain(partner, meter.combo);
    this.charge(p, 10);
    this.state.event = { text: `${label} · ${partner.name} + ${p.name}`, ticks: 40 };
    this.cue(p, label, "teamwork");
    if (this.state.practice?.lesson === "combo") this.state.practice.passed = true;
  }

  private hit(attack: Attack) {
    const s = this.state;
    const p = this.active.find(a => a.name === attack.owner);
    if (p?.hp && p.leader && !attack.special) {
      if (!attack.siphon) this.synergy(p, attack);
      if (!weapons[attack.weapon].melee && attack.strong) p.mark = 5 * tickRate;
      if (weapons[attack.weapon].melee) {
        p.exposed = Math.min(3, p.exposed + 1);
        p.exposeTime = 5 * tickRate;
      }
    }
    s.hit = 5;
    this.contributors.add(attack.owner);
    const damage = Math.min(s.hp - (s.practice ? 1 : 0), Math.round(attack.damage * (1 + s.vulnerability / 100)) * (s.phase === "stagger" ? 2 : 1));
    const hit: Damage = { ...guardianCore(s.guardian), source: attack.owner, amount: damage,
      critical: s.phase === "stagger" || attack.critical, incoming: false };
    if (attack.strong && (attack.weapon === "bow" || attack.weapon === "sword")) {
      hit.effect = { kind: attack.weapon === "bow" ? "pierce" : "bash", dx: attack.dx, dy: attack.dy };
    }
    this.hits.push(hit);
    this.score(attack.owner).damage += damage;
    if (p && !attack.special) gain(p, damage / (s.groupSize > 1 ? meter.groupDamagePerPoint : meter.soloDamagePerPoint));
    this.recent.push({ owner: attack.owner, damage, expires: this.clock + 5 * tickRate });
    s.hp -= damage;
    if (p && attack.siphon && damage > 0) {
      const healed = this.heal(p, p, weapons[attack.weapon].sustain.heal);
      if (attack.weapon === "bow") hit.effect = { kind: "verdant", healed };
    }
    if (attack.echo && s.hp) {
      const amount = Math.min(s.hp - (s.practice ? 1 : 0), Math.ceil(damage / 2));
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
      s.stance = Math.max(0, s.stance - Math.round(attack.stance * (s.opening ? 1.5 : 1)));
      if (s.stance > 0 && s.stance <= s.maxStance * .2 && !this.stanceWarned) {
        this.stanceWarned = true;
        s.event = { text: "Stance almost broken! Coordinate skill 1!", ticks: 2 * tickRate };
      }
      if (!s.stance) {
        this.score(attack.owner).breaks++;
        if (p) {
          this.charge(p, 10);
          gain(p, meter.stagger);
        }
        s.phase = "stagger";
        s.combo = 0;
        s.prey = null;
        s.remaining = staggerTicks;
        s.targets = [];
        s.opening = 0;
        this.cues.push({ ...guardianCore(s.guardian), name: attack.owner, kind: "stagger", text: "STANCE BROKEN!" });
      }
    }
  }

  private cutRoot(prisoner: Fighter, attack: Pick<Attack, "damage" | "owner">) {
    const amount = Math.min(attack.damage, prisoner.root);
    prisoner.root -= amount;
    this.hits.push({ x: prisoner.x, y: prisoner.y - 20, amount, source: attack.owner, incoming: false, critical: false });
    if (!prisoner.vines && attack.owner !== prisoner.name) this.cutters.add(attack.owner);
    if (prisoner.root) return;
    if (prisoner.vines) {
      prisoner.vines = 0;
      this.cue(prisoner, "VINES CUT!", "teamwork");
      return;
    }
    for (const name of this.cutters) {
      this.score(name).freed++;
      this.contributors.add(name);
      const ally = this.active.find(p => p.name === name);
      if (ally) {
        gain(ally, meter.help);
        this.cue(ally, `FREED ${prisoner.name}!`, "teamwork");
      }
    }
    const helper = this.active.find(a => this.cutters.has(a.name) && sameParty(a, prisoner));
    if (helper) this.charge(helper, 10);
    this.cue(prisoner, "FREE!", "teamwork");
    this.opening();
    if (this.state.practice?.lesson === "roots") this.state.practice.passed = true;
  }

  private special(p: Fighter, damage: number, stance: number, critical = false) {
    this.hit({ ...guardianCore(this.state.guardian), dx: 0, dy: 0, owner: p.name, weapon: p.weapon,
      strong: false, echo: false, special: true, damage, stance, critical });
  }

  private attacks(inside: Fighter[]) {
    const s = this.state;
    const core = guardianCore(s.guardian);
    for (const p of inside) {
      if (p.disconnected) continue;
      const kit = weapons[p.weapon];
      if (p.riposte && p.riposte-- === 9) {
        this.cue(p, kit.counter.name, "teamwork");
        const critical = this.critical(p);
        this.special(p, Math.round((kit.counter.damage + attackBonus(p.weapon, p.stats.power)) *
          (critical ? 1.5 : 1) * (p.link ? spiritLink.multiplier : 1)), kit.counter.stance + attackBonus(p.weapon, p.stats.stance), critical);
        if (!s.hp) return;
      }
      const cast = p.ultimate;
      if (!cast) continue;
      if (cast.age++ % kit.ultimate.interval === 0) {
        const bonus = cast.synced && cast.age === 1 ? Math.round(cast.damage * kit.ultimate.hits * meter.syncBonus) : 0;
        this.special(p, cast.damage + bonus, 0, cast.critical);
        if (!s.hp) return;
      }
      if (cast.age >= kit.ultimate.hits * kit.ultimate.interval) p.ultimate = null;
    }
    for (const b of s.bolts) {
      b.x += b.dx;
      b.y += b.dy;
      b.life--;
      const prisoner = inside.find(p => p.root && Math.hypot(b.x - p.x, b.y - p.y + 14) <= 18);
      if (prisoner && !b.pierced) {
        this.cutRoot(prisoner, b);
        if (b.weapon === "bow" && b.strong) b.pierced = true;
        else {
          b.life = 0;
          continue;
        }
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
    if (p.dodge) {
      this.confirmDodge(p);
      return;
    }
    if (p.protection || p.shadow || p.shield) return;
    const difficulty = this.state.difficulty;
    damage = Math.round(damage * difficultyStats[difficulty].damage);
    if (p.sets.Guardian >= 4) damage = Math.round(damage * .9);
    const caster = this.active.find(a => a !== p && a.hp && a.barrier && distance(a, p) <= barrierRadius);
    if (caster || p.barrier) {
      const saved = Math.min(p.hp, damage) - Math.min(p.hp, Math.ceil(damage / 2));
      if (saved > 0) this.cue(p, `BLOCKED ${saved}`);
      if (saved > 0) gain(caster ?? p, meter.block);
      if (caster && saved > 0) {
        this.score(caster.name).saved += saved;
        this.contributors.add(caster.name);
      }
      damage = Math.ceil(damage / 2);
    }
    this.hits.push({ x: p.x, y: p.y - 20, amount: Math.min(p.hp - (this.state.practice ? 1 : 0), damage),
      source: p.name, incoming: true, critical: false });
    p.hp = Math.max(this.state.practice ? 1 : 0, p.hp - damage);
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
    const target = inside.find(p => p.weapon === "sword" && p.barrier && !p.disconnected) ?? inside.reduce((a, b) => {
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
    this.cues.length = 0;
    const changed = this.simulate(players);
    let recovering = false;
    for (const p of players) {
      p.rescueSpent = this.rescued.has(p.name);
      if (!p.hp || !inClearing(p) || this.state.phase === "rest" || this.state.phase === "idle") {
        p.barrier = p.root = p.mark = p.exposed = p.empowered = p.link = p.spirit = p.shield = p.perfect = 0;
        p.shadow = null;
        p.ultimate = null;
        p.energy = p.counter = p.sync = p.riposte = p.vines = 0;
        p.icy = false;
      }
      if (this.state.phase !== "prison" && !p.vines) p.root = 0;
      if (p.protection) {
        p.protection--;
        recovering = true;
      }
      if (!p.hp && (p.rescueSpent || !players.some(ally => sameParty(p, ally) && ally.hp && !ally.disconnected && inClearing(ally)))) {
        p.defeated = true;
        p.reviving = null;
        recovering = true;
      }
      if (p.dodge && !--p.dodge) p.evade = null;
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
        gain(p, meter.help);
        this.charge(p, 15);
        this.cue(p, `REVIVED ${target.name}!`, "teamwork");
        p.reviving = null;
      }
    }
    return changed || recovering;
  }

  private simulate(players: Fighter[]) {
    let changed = false;
    const s = this.state;
    for (const p of players) if (advance(p, s.guardian, inClearing(p))) changed = true;
    const bodies = players.filter(inClearing);
    let inside = bodies.filter(p => p.hp > 0);
    this.active = inside;
    if (s.hit) s.hit--;
    if (s.explosion) s.explosion--;
    if (s.opening) s.opening--;
    if (s.event && !--s.event.ticks) s.event = null;
    if (s.practice?.passed) {
      s.phase = "recover";
      s.remaining = 0;
      s.targets = [];
      s.bolts = [];
      s.slashes = [];
      for (const p of inside) {
        p.hp = p.stats.maxHP;
        p.root = 0;
        p.ultimate = null;
      }
      return true;
    }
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
    if (!s.practice) {
      advanceHazards(s.arena, this.clock, inside, (p, damage) => this.hurt(p, damage));
      inside = inside.filter(p => p.hp > 0);
      this.active = inside;
      if (!inside.length) {
        this.reset();
        return true;
      }
    }
    for (const p of inside) {
      if (!p.leader) p.spirit = p.link = p.mark = p.exposed = 0;
      else p.spirit = Math.max(...inside.filter(a => sameParty(p, a)).map(a => a.spirit));
      if (p.link && --p.link % tickRate === 0 && p.hp < p.stats.maxHP) {
        const caster = inside.find(a => a.name === this.linkCaster.get(p.name));
        if (caster && sameParty(p, caster) && distance(caster, p) <= spiritLink.radius) {
          this.heal(caster, p, spiritLink.healing);
        }
      }
    }
    while (this.recent.length && this.recent[0]!.expires <= this.clock) this.recent.shift();
    // Keep damage dealt and the largest group size through knockouts and re-entry.
    if (!s.practice && inside.length > s.groupSize) {
      const hardened = s.groupSize > 1 && s.maxStance === groupStance * s.groupSize;
      s.groupSize = inside.length;
      const total = Math.round(groupHP * s.groupSize * difficultyStats[s.difficulty].groupMultiplier);
      // Late arrivals must not push the Guardian back above its Rage threshold.
      s.hp = s.rage ? Math.floor(s.hp * total / s.maxHP) : s.hp + total - s.maxHP;
      s.maxHP = total;
      const stance = s.groupSize * (hardened ? groupStance : maxStance / 2);
      if (s.phase !== "stagger") s.stance += stance - s.maxStance;
      s.maxStance = stance;
    }
    // In longer group fights, Rage gradually exposes the core without granting free damage.
    if (s.rage && s.groupSize > 1) {
      const scaling = rageScaling[s.difficulty];
      const seconds = Math.max(0, this.clock / tickRate - scaling.start);
      s.vulnerability = Math.min(scaling.cap, 10 * Math.floor(seconds / scaling.interval));
    }
    const wasStaggered = s.phase === "stagger";
    this.attacks(inside);
    if (!s.practice && s.hp && s.difficulty === "Nightmare" && !s.eclipse && s.hp <= s.maxHP * eclipseThreshold) {
      s.eclipse = true;
      s.rage = true;
      this.waveNext = true;
      if (s.phase !== "stagger") {
        this.windup();
        return true;
      }
    }
    if (!s.practice && s.hp && !s.rage && s.hp <= s.maxHP * rageThreshold) {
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
        p.defeated = false;
        p.reviving = null;
        p.protection = 0;
      }
      return true;
    }
    if (s.phase === "wave") {
      const radius = waveRadius(--s.remaining);
      for (const p of inside) {
        if (this.waveHits.has(p.name) ||
            (Math.abs(distance(p, s.guardian) - radius) > shockwave.halfWidth &&
            !(p.dodge && p.evade && Math.abs(distance(p.evade, s.guardian) - radius) <= shockwave.halfWidth))) continue;
        this.waveHits.add(p.name);
        if (!safeLane(s.guardian, p, s.eclipse) ||
            (p.dodge && p.evade && !safeLane(s.guardian, p.evade, s.eclipse))) this.hurt(p, shockwave.damage);
      }
      if (!inside.some(p => p.hp)) this.reset();
      else if (!s.remaining) {
        s.phase = "recover";
        s.remaining = tickRate;
      }
      return true;
    }
    if (s.phase === "snare") {
      if (--s.remaining > 0) return true;
      const target = inside.find(p => p.name === s.prey);
      if (target && s.targets.some(t => distance(target, t) <= rootPrison.radius) &&
          !target.dodge && !target.protection && !target.shadow && !target.shield) {
        target.vines = 0;
        target.root = inside.length === 1 ? 8 : 24;
        target.reviving = null;
        this.cutters.clear();
        s.phase = "prison";
        s.remaining = rootPrison.duration;
      } else {
        if (target) {
          if (target.dodge && s.targets.some(t => distance(target.evade ?? target, t) <= rootPrison.radius)) this.confirmDodge(target);
          this.cue(target, "ROOTS AVOIDED!", "teamwork");
          this.charge(target, 5);
        }
        this.opening();
        if (target && s.practice?.lesson === "roots") s.practice.passed = true;
        s.phase = "recover";
        s.remaining = tickRate;
        s.targets = [];
        s.prey = null;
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
          if (group.length > 1) {
            this.cue(target, `Damage shared: ${group.length} players`, "teamwork");
            const charged = new Set<Hero>();
            for (const p of group) if (p.leader && !charged.has(p.leader)) {
              charged.add(p.leader);
              this.charge(p, 5);
            }
            if (s.practice?.lesson === "share") s.practice.passed = true;
          }
          for (const p of group) this.hurt(p, Math.ceil(shareDamage / group.length));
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
      afterSlam(s.arena, s.targets);
      s.phase = "impact";
      if (s.combo !== 1) s.prey = null;
      s.remaining = impactTicks;
      for (const p of inside) {
        // A pair of overlapping telegraphs still resolves as one attack.
        if (s.targets.some(t => distance(t, p) <= attack.radius ||
            (p.dodge && p.evade && distance(t, p.evade) <= attack.radius))) this.hurt(p, attack.damage);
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
        this.stanceWarned = false;
      }
      if (s.practice) {
        this.practiceRound(inside);
      } else if (this.clock >= this.nextMechanic) {
        const target = inside[Math.floor(Math.random() * inside.length)]!;
        const prison = this.prisonNext || inside.length === 1;
        this.prisonNext = !prison;
        this.nextMechanic = this.clock + tickRate * (s.eclipse ? 6 : s.difficulty === "Normal" ? 14 : 10);
        s.phase = prison ? "snare" : "share";
        s.prey = target.name;
        s.targets = [{ x: target.x, y: target.y }];
        s.combo = 0;
        s.remaining = prison ? rootPrison.warningTicks : shareTicks;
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
