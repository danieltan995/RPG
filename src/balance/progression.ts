import { maxHP } from "./player.ts";

export const xpPerWin = 50, levelCap = 100;
export const nextLevel = (level: number) => 100 + 25 * (level - 1);
export const levelHP = (level: number) => maxHP + 5 * (level - 1);
export const salvageValue = { Common: 1, Rare: 3, Epic: 8, Legendary: 20 };
export const rankLimit = 5;
export const payout = { gold: 120, essence: 5, personalChance: .25, haloChance: .02, rollMs: 12000 };
export const rewardMultiplier = { Normal: 1, Hard: 2, Nightmare: 3 };
export const rarityThresholds = [.55, .88, .98];
