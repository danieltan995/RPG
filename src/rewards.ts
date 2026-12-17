import { attackBonus, heroes, isCloak, isOrigin, isSpecies, isWeapon, starterCloak, starterWeapon, weapons, type Origin, type Species, type Cloak, type Difficulty, type Hero, type LocalHero, type Weapon } from "./world.ts";
import { xpPerWin, levelCap, nextLevel, levelHP, salvageValue, rankLimit, payout, rewardMultiplier, rarityThresholds } from "./balance/progression.ts";
export { xpPerWin, levelCap, nextLevel, levelHP, salvageValue, rankLimit };

export const choices = ["Need", "Greed", "Pass"] as const;
export type Choice = typeof choices[number];
export const slots = ["focus", "charm", "head", "chest", "gloves", "boots", "ring", "cape"] as const;
export type Slot = typeof slots[number];
const tiers = ["Common", "Rare", "Epic", "Legendary"] as const;
export const sets = ["Guardian", "Whisperwood", "Shadowleaf"] as const;
export type SetCounts = Record<typeof sets[number], number>;
export const enhanceCost = (item: Item) => (item.rank + 1) * 5;
export type Item = {
  set: typeof sets[number]; rank: number;
  id: string; name: string; slot: Slot; rarity: typeof tiers[number];
  power: number; health: number; stance: number;
};
export type Profile = {
  gold: number; essence: number; halo: boolean; crown: boolean;
  level: number; xp: number; origin: Origin; species: Species; cloak: Cloak; weapon: Weapon; bag: Item[]; equipped: Partial<Record<Slot, string>>;
};
export type Roll = { item: Item; eligible: Hero[]; votes: Partial<Record<Hero, Choice>>; expires: number };
export type RollResult = {
  item: Item; winner: Hero; priority: Choice | null; summary: string;
  votes: { name: Hero; choice: Choice }[];
  rounds: { name: Hero; value: number; round: number }[];
};
export type Progress = { profiles: Record<Hero, Profile>; roll: Roll | null; pending?: Roll[] };
export type LegacyNames = Partial<Record<LocalHero, string>>;

export function newProfile(hero: Hero, cloak = starterCloak(hero), weapon = starterWeapon(hero),
    origin: Origin = "Animal Folk", species: Species = "Fox"): Profile {
  return { level: 1, xp: 0, origin, species, cloak, weapon, bag: [], equipped: {}, gold: 0, essence: 0, halo: false, crown: false };
}

export function setCounts(profile: Profile): SetCounts {
  const counts = { Guardian: 0, Whisperwood: 0, Shadowleaf: 0 };
  for (const item of profile.bag) if (profile.equipped[item.slot] === item.id) counts[item.set]++;
  return counts;
}

export function skillDamage(weapon: Weapon, skill: "bolt" | "burst", power: number, counts: SetCounts) {
  const base = weapons[weapon][skill].damage + attackBonus(weapon, power);
  return Math.round(base * (skill === "burst" && counts.Whisperwood >= 2 ? 1.1 : 1));
}

export const enhanced = (item: Item, value: number) => value * (100 + 5 * item.rank) / 100;

export function stats(profile: Profile) {
  const result = { maxHP: levelHP(profile.level), power: 0, stance: 0 };
  for (const item of profile.bag) {
    if (profile.equipped[item.slot] !== item.id) continue;
    result.power += enhanced(item, item.power);
    result.maxHP += enhanced(item, item.health);
    result.stance += enhanced(item, item.stance);
  }
  result.maxHP = Math.round(result.maxHP) + (setCounts(profile).Guardian >= 2 ? 30 : 0);
  result.stance = Math.round(result.stance);
  return result;
}

export function describe(item: Item) {
  const stat = item.power ? "attack power" : item.health ? "max HP" : "stance damage";
  return `+${enhanced(item, item.power || item.health || item.stance)} ${stat} · ${item.set} +${item.rank}`;
}

export function craft(profile: Profile, item: Item, action: "enhance" | "salvage") {
  const index = profile.bag.indexOf(item);
  if (index < 0) return "Item not found in your bag.";
  if (action === "enhance") {
    if (item.rank >= rankLimit) return "Already at maximum enhancement.";
    if (profile.essence < enhanceCost(item)) return "Not enough Guardian Essence.";
    profile.essence -= enhanceCost(item);
    item.rank++;
  } else {
    if (profile.equipped[item.slot] === item.id) return "Unequip before salvaging.";
    profile.essence += salvageValue[item.rarity];
    profile.bag.splice(index, 1);
  }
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
  item.rank ??= 0;
  item.set ??= item.health ? "Guardian" : item.stance || item.slot === "gloves" ? "Shadowleaf" : "Whisperwood";
  const drop = drops.find(d => d.name === item.name && d.slot === item.slot);
  if (!drop) return;
  const minimum = (tiers.indexOf(item.rarity) + 1) * 2 * drop.scale;
  item[drop.stat] = Math.max(item[drop.stat], minimum);
}

function drop(difficulty: Difficulty): Item {
  const chance = Math.random();
  const tier = Math.max(difficulty === "Nightmare" ? 2 : difficulty === "Hard" ? 1 : 0,
    rarityThresholds.filter(limit => chance >= limit).length);
  const { slot, name } = drops[Math.floor(Math.random() * drops.length)]!;
  const item: Item = { id: crypto.randomUUID(), name, slot, rarity: tiers[tier]!, power: 0, health: 0, stance: 0,
    rank: 0, set: sets[Math.floor(Math.random() * sets.length)]! };
  scaleItem(item);
  return item;
}

export function rolls(progress: Progress) {
  return progress.roll ? [progress.roll, ...progress.pending ?? []] : [];
}

export function reward(progress: Progress, contributors: Set<Hero>, now: number, difficulty: Difficulty = "Normal") {
  const item = drop(difficulty);
  const multiplier = rewardMultiplier[difficulty];
  const notices: Partial<Record<Hero, string>> = Object.create(null);
  for (const name of contributors) {
    const p = progress.profiles[name]!;
    p.gold += payout.gold * multiplier;
    p.essence += payout.essence * multiplier;
    let text = `+${payout.gold * multiplier} gold · +${payout.essence * multiplier} essence`;
    if (Math.random() < payout.personalChance) {
      const personal = drop(difficulty);
      p.bag.push(personal);
      text += ` · Personal: ${personal.rarity} ${personal.name} (${personal.set})`;
    }
    if (!p.halo && Math.random() < payout.haloChance * multiplier) {
      p.halo = true;
      text += " · Unlocked Firefly Halo!";
    }
    if (difficulty === "Nightmare" && !p.crown) {
      p.crown = true;
      text += " · Unlocked Eclipse Crown!";
    }
    if (p.level < levelCap) {
      p.xp += xpPerWin * multiplier;
      text += ` · +${xpPerWin * multiplier} XP`;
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
    const roll = { item, eligible: [...contributors].sort(), votes: Object.create(null), expires: now + payout.rollMs };
    if (!progress.roll) progress.roll = roll;
    else (progress.pending ??= []).push(roll);
  }
  return notices;
}

export function settle(progress: Progress, now: number, die = () => 1 + Math.floor(Math.random() * 100), roll = progress.roll) {
  if (!roll || !rolls(progress).includes(roll) || (now < roll.expires && roll.eligible.some(name => !Object.hasOwn(roll.votes, name)))) return;
  const priority = choices.find(choice => choice !== "Pass" && roll.eligible.some(name => roll.votes[name] === choice));
  let pool = priority ? roll.eligible.filter(name => roll.votes[name] === priority) : roll.eligible;
  const rounds: RollResult["rounds"] = [];
  let round = 0;
  let best = 0;
  do {
    round++;
    const scores = pool.map(name => {
      const value = die();
      rounds.push({ name, value, round });
      return value;
    });
    best = Math.max(...scores);
    pool = pool.filter((_, i) => scores[i] === best);
  } while (pool.length > 1);
  const winner = pool[0]!;
  progress.profiles[winner]!.bag.push(roll.item);
  if (roll === progress.roll) progress.roll = progress.pending?.shift() ?? null;
  else progress.pending = progress.pending!.filter(r => r !== roll);
  const summary = priority ? `${priority} · ${best}` : "Everyone passed · random draw";
  return { item: roll.item, winner, priority: priority ?? null, rounds,
    votes: roll.eligible.map(name => ({ name, choice: roll.votes[name] ?? "Pass" })),
    summary: `${winner} won ${roll.item.name}! ${summary}` } satisfies RollResult;
}

function validProfile(p: Profile) {
  return p && Number.isInteger(p.level) && p.level >= 1 && p.level <= levelCap
    && [p.gold, p.essence].every(v => v === undefined || (Number.isSafeInteger(v) && v >= 0))
    && (p.halo === undefined || typeof p.halo === "boolean")
    && (p.crown === undefined || typeof p.crown === "boolean")
    && isCloak(p.cloak) && isWeapon(p.weapon) && isOrigin(p.origin) && isSpecies(p.species)
    && Number.isInteger(p.xp) && p.xp >= 0 && p.xp < nextLevel(p.level)
    && Array.isArray(p.bag) && p.equipped && p.bag.every(validItem)
    && Object.entries(p.equipped).every(([slot, id]) => p.bag.some(i => i.slot === slot && i.id === id));
}
function validItem(i: Item) {
  return i && typeof i.id === "string" && typeof i.name === "string" && tiers.includes(i.rarity)
    && (i.rank === undefined || (Number.isInteger(i.rank) && i.rank >= 0 && i.rank <= rankLimit))
    && (i.set === undefined || sets.includes(i.set))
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
    if (p.roll && (legacy || !p.roll.eligible)) {
      const votes = p.roll.votes;
      p.roll.eligible = Object.keys(p.profiles);
      p.roll.votes = Object.fromEntries(heroes.flatMap(hero => names[hero] && votes[hero] ? [[names[hero], votes[hero]]] : []));
    }
  }
  for (const profile of Object.values(p.profiles)) {
    if (!profile || typeof profile !== "object") throw new Error("Invalid Evervale profile");
    if (profile.origin === undefined) profile.origin = "Animal Folk";
    if ("appearance" in profile) {
      if (!isSpecies(profile.appearance)) throw new Error("Invalid saved animal appearance");
      profile.species = profile.appearance;
      delete profile.appearance;
    }
    if (profile.species === undefined) profile.species = "Fox";
  }
  if (!Object.values(p.profiles).every(validProfile) || p.roll === undefined ||
    (p.pending !== undefined && (!Array.isArray(p.pending) || (p.pending.length && !p.roll))) ||
    rolls(p).some(roll => !roll || !validItem(roll.item) || !Number.isFinite(roll.expires) ||
      !Array.isArray(roll.eligible) || !roll.eligible.length || !roll.eligible.every(name => Object.hasOwn(p.profiles, name)) ||
      !roll.votes || !Object.entries(roll.votes).every(([name, v]) => roll.eligible.includes(name) && v && choices.includes(v)))) {
    throw new Error("Invalid Evervale progress save");
  }
  for (const profile of Object.values(p.profiles)) {
    profile.gold ??= 0;
    profile.essence ??= 0;
    profile.halo ??= false;
    profile.crown ??= false;
    profile.bag.forEach(scaleItem);
  }
  Object.setPrototypeOf(p.profiles, null);
  for (const roll of rolls(p)) {
    scaleItem(roll.item);
    Object.setPrototypeOf(roll.votes, null);
  }
  return p;
}
