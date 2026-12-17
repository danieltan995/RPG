export const tickRate = 30;
export const maxHP = 100, walkSpeed = 87;
export const reviveTicks = 2 * tickRate, reviveRange = 40;
export const dodgeTicks = 12, dodgeSpeed = 180, rechargeTicks = 4 * tickRate;
export const barrierRadius = 65, meleeRange = 72;
export const counterTicks = 1.5 * tickRate;
export const specialTicks = 3 * tickRate;
export const specialCooldown = (pieces: number) => Math.round(specialTicks * (pieces >= 4 ? .85 : 1));
export const spiritLink = { duration: 8 * tickRate, radius: 110, healing: 5, multiplier: 1.25 };
export const meter = {
  full: 100, soloDamagePerPoint: 1.6, groupDamagePerPoint: 20, perfect: 8, block: 4, help: 5, combo: 5, stagger: 5,
  syncTicks: 2 * tickRate, syncBonus: .25
};

export const weapons = {
  magic: {
    name: "Magic", melee: false, interval: 11, hits: 1,
    defense: { cooldown: 20 * tickRate, duration: 4 * tickRate },
    counter: { name: "Spirit Beam", damage: 18, stance: 6, range: 330 },
    ultimate: { name: "Celestial Downpour", damage: 9, interval: 8, hits: 5, range: 330 },
    sustain: { name: "Healing Bloom", heal: 15, cooldown: 20 * tickRate, radius: 65 },
    bolt: { name: "Bolt", damage: 9, stance: 6 },
    burst: { name: "Burst", damage: 22, stance: 50 }
  },
  daggers: {
    name: "Twin daggers", melee: true, interval: 6, hits: 3,
    defense: { cooldown: 12 * tickRate },
    counter: { name: "Shadow Riposte", damage: 15, stance: 3, range: 145 },
    ultimate: { name: "Thousand Shadows", damage: 6, interval: 5, hits: 8, range: 150 },
    sustain: { name: "Siphon Strike", heal: 12, cooldown: 12 * tickRate, damage: 12, stance: 6 },
    bolt: { name: "Slash", damage: 5, stance: 3 },
    burst: { name: "Flurry", damage: 9, stance: 14 }
  },
  bow: {
    name: "Bow", melee: false, interval: 9, hits: 1,
    defense: { cooldown: 15 * tickRate },
    counter: { name: "Falcon Shot", damage: 17, stance: 7, range: 390 },
    ultimate: { name: "Arrow Rain", damage: 6, interval: 5, hits: 8, range: 390 },
    sustain: { name: "Verdant Shot", heal: 10, damage: 11, stance: 5, cooldown: 14 * tickRate },
    bolt: { name: "Arrow", damage: 7, stance: 4 },
    burst: { name: "Piercing Arrow", damage: 25, stance: 35 }
  },
  sword: {
    name: "Sword & Shield", melee: true, interval: 14, hits: 1,
    defense: { cooldown: 16 * tickRate, duration: 3 * tickRate },
    counter: { name: "Royal Riposte", damage: 16, stance: 14, range: 110 },
    ultimate: { name: "Lionheart", damage: 11, interval: 10, hits: 4, range: 120 },
    sustain: { name: "Rally", heal: 12, cooldown: 18 * tickRate, radius: 90 },
    bolt: { name: "Cleave", damage: 11, stance: 9 },
    burst: { name: "Shield Bash", damage: 18, stance: 55 }
  }
} as const;
export type Weapon = keyof typeof weapons;
export const isWeapon = (value: unknown): value is Weapon => typeof value === "string" && Object.hasOwn(weapons, value);
export function attackBonus(weapon: Weapon, value: number) {
  return weapon === "daggers" ? Math.ceil(value / 2) : value;
}
export function ultimateBonus(weapon: Weapon, value: number) {
  return Math.ceil(attackBonus(weapon, value) / weapons[weapon].ultimate.hits);
}
