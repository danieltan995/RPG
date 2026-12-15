import { heroes, isCloak, maxHP, starterCloak, starterWeapon, type Cloak, type Hero, type LocalHero, type Weapon } from "./world.ts";

export const xpPerWin = 50;
export const levelCap = 100;
export const nextLevel = (level: number) => 100 + 25 * (level - 1);
export const levelHP = (level: number) => maxHP + 5 * (level - 1);
export const choices = ["Need", "Greed", "Pass"] as const;
export type Choice = typeof choices[number];
export const slots = ["focus", "charm", "head", "chest", "gloves", "boots", "ring", "cape"] as const;
export type Slot = typeof slots[number];
const tiers = ["Common", "Rare", "Epic", "Legendary"] as const;
export type Item = {
  id: string; name: string; slot: Slot; rarity: typeof tiers[number];
  power: number; health: number; stance: number;
};
export type Profile = {
  level: number; xp: number; cloak: Cloak; weapon: Weapon; bag: Item[]; equipped: Partial<Record<Slot, string>>;
};
export type Roll = { item: Item; eligible: Hero[]; votes: Partial<Record<Hero, Choice>>; expires: number };
export type Progress = { profiles: Record<Hero, Profile>; roll: Roll | null };
export type LegacyNames = Partial<Record<LocalHero, string>>;

export function newProfile(hero: Hero, cloak = starterCloak(hero), weapon = starterWeapon(hero)): Profile {
  return { level: 1, xp: 0, cloak, weapon, bag: [], equipped: {} };
}

export function stats(profile: Profile) {
  const result = { maxHP: levelHP(profile.level), power: 0, stance: 0 };
  for (const item of profile.bag) {
    if (profile.equipped[item.slot] !== item.id) continue;
    result.power += item.power;
    result.maxHP += item.health;
    result.stance += item.stance;
  }
  return result;
}

export function describe(item: Item) {
  if (item.power) return `+${item.power} attack power`;
  if (item.health) return `+${item.health} max HP`;
  return `+${item.stance} stance damage`;
}

const drops = [
  { slot: "focus", name: "Wispheart Focus", stat: "power", scale: 1 },
  { slot: "charm", name: "Oakheart Charm", stat: "health", scale: 10 },
  { slot: "charm", name: "Rootbreaker Charm", stat: "stance", scale: 2 },
  { slot: "head", name: "Fern Crown", stat: "health", scale: 4 },
  { slot: "chest", name: "Barkplate", stat: "health", scale: 6 },
  { slot: "gloves", name: "Briar Grips", stat: "power", scale: .5 },
  { slot: "boots", name: "Thorn Treads", stat: "stance", scale: 1 },
  { slot: "ring", name: "Ember Ring", stat: "power", scale: .5 },
  { slot: "cape", name: "Mossweave Cape", stat: "health", scale: 4 }
] as const;

function scaleItem(item: Item) {
  const drop = drops.find(d => d.name === item.name && d.slot === item.slot);
  if (!drop) return;
  const minimum = (tiers.indexOf(item.rarity) + 1) * 2 * drop.scale;
  item[drop.stat] = Math.max(item[drop.stat], minimum);
}

function drop(): Item {
  const chance = Math.random();
  const tier = chance < .55 ? 0 : chance < .88 ? 1 : chance < .98 ? 2 : 3;
  const { slot, name } = drops[Math.floor(Math.random() * drops.length)]!;
  const item: Item = { id: crypto.randomUUID(), name, slot, rarity: tiers[tier], power: 0, health: 0, stance: 0 };
  scaleItem(item);
  return item;
}

export function reward(progress: Progress, contributors: Set<Hero>, now: number) {
  const item = drop();
  const notices: Partial<Record<Hero, string>> = Object.create(null);
  for (const name of contributors) {
    const p = progress.profiles[name]!;
    let text = "Guardian defeated!";
    if (p.level < levelCap) {
      p.xp += xpPerWin;
      text += ` +${xpPerWin} XP`;
      if (p.xp >= nextLevel(p.level)) {
        p.xp -= nextLevel(p.level);
        p.level++;
        if (p.level === levelCap) p.xp = 0;
        text += ` · Level ${p.level}! +5 HP`;
      }
    }
    if (contributors.size === 1) {
      p.bag.push(item);
      text += ` · ${item.rarity} ${item.name} (${describe(item)})`;
    }
    notices[name] = text;
  }
  if (contributors.size > 1) {
    progress.roll = { item, eligible: [...contributors].sort(), votes: Object.create(null), expires: now + 12000 };
  }
  return notices;
}

export function settle(progress: Progress, now: number, die = () => 1 + Math.floor(Math.random() * 100)) {
  const roll = progress.roll;
  if (!roll || (now < roll.expires && roll.eligible.some(name => !Object.hasOwn(roll.votes, name)))) return;
  const priority = choices.find(choice => choice !== "Pass" && roll.eligible.some(name => roll.votes[name] === choice));
  let pool = priority ? roll.eligible.filter(name => roll.votes[name] === priority) : roll.eligible;
  let best = 0;
  do {
    const scores = pool.map(() => die());
    best = Math.max(...scores);
    pool = pool.filter((_, i) => scores[i] === best);
  } while (pool.length > 1);
  const winner = pool[0]!;
  progress.profiles[winner]!.bag.push(roll.item);
  progress.roll = null;
  const summary = priority ? `${priority} · ${best}` : "Everyone passed · random draw";
  return `${winner} won ${roll.item.name}! ${summary}`;
}

function validProfile(p: Profile) {
  return p && Number.isInteger(p.level) && p.level >= 1 && p.level <= levelCap
    && isCloak(p.cloak) && (p.weapon === "magic" || p.weapon === "daggers")
    && Number.isInteger(p.xp) && p.xp >= 0 && p.xp < nextLevel(p.level)
    && Array.isArray(p.bag) && p.equipped && p.bag.every(validItem)
    && Object.entries(p.equipped).every(([slot, id]) => p.bag.some(i => i.slot === slot && i.id === id));
}
function validItem(i: Item) {
  return i && typeof i.id === "string" && typeof i.name === "string" && tiers.includes(i.rarity)
    && slots.includes(i.slot) && [i.power, i.stance, i.health].every(Number.isSafeInteger);
}
export function readProgress(text: string, legacy?: LegacyNames): Progress {
  const p: Progress & { version?: number } = JSON.parse(text);
  if (!p?.profiles || typeof p.profiles !== "object" || Array.isArray(p.profiles)) throw new Error("Invalid profiles.");
  if (!legacy || p.version !== 2) {
    for (const hero of heroes) {
      const profile = p.profiles[hero];
      if (!profile) throw new Error(`Missing ${hero} profile.`);
      profile.weapon ??= starterWeapon(hero);
      profile.cloak ??= starterCloak(hero);
    }
    const names = legacy ?? { Ember: "Ember", Briar: "Briar" };
    const entries = heroes.flatMap(hero => names[hero] ? [[names[hero], p.profiles[hero]!] as const] : []);
    p.profiles = Object.fromEntries(entries);
    if (p.roll) {
      const votes = p.roll.votes;
      p.roll.eligible = Object.keys(p.profiles);
      p.roll.votes = Object.fromEntries(heroes.flatMap(hero => names[hero] && votes[hero] ? [[names[hero], votes[hero]]] : []));
    }
  }
  const roll = p.roll;
  if (!Object.values(p.profiles).every(validProfile) ||
    (roll !== null && (!validItem(roll.item) || !Number.isFinite(roll.expires) ||
      !Array.isArray(roll.eligible) || !roll.eligible.length || !roll.eligible.every(name => Object.hasOwn(p.profiles, name)) ||
      !Object.entries(roll.votes).every(([name, v]) => roll.eligible.includes(name) && v && choices.includes(v))))) {
    throw new Error("Invalid Evervale progress save");
  }
  for (const profile of Object.values(p.profiles)) profile.bag.forEach(scaleItem);
  Object.setPrototypeOf(p.profiles, null);
  if (roll) {
    scaleItem(roll.item);
    Object.setPrototypeOf(roll.votes, null);
  }
  return p;
}
