import { tickRate } from "./player.ts";

export const guardianHP = 240, maxStance = 80;
export const groupHP = 4000, groupStance = 160;
export const rageScaling = {
  Normal: { start: 70, interval: 1, cap: 200 },
  Hard: { start: 60, interval: 4, cap: 100 },
  Nightmare: { start: 60, interval: 4, cap: 100 }
};
export const impactTicks = 6, staggerTicks = 3 * tickRate;
export const rageThreshold = .4, eclipseThreshold = .2;
export const difficultyStats = {
  Normal: { soloHP: guardianHP, groupMultiplier: 1, damage: 1, mutations: 0 },
  Hard: { soloHP: 1200, groupMultiplier: 1.25, damage: 1.15, mutations: 1 },
  Nightmare: { soloHP: 2100, groupMultiplier: 1.5, damage: 1.35, mutations: 2 }
};
export const shareRadius = 60, shareTicks = 75, shareDamage = 90;
export const rootPrison = { warningTicks: 30, radius: 28, duration: 4 * tickRate };
export const guardianAttacks = {
  strike: { swingTicks: 15, reach: 56, radius: 26, damage: 34 },
  slam: { warningTicks: 72, radius: 80, damage: 60 }
};
export const shockwave = {
  warningTicks: 42, travelTicks: 60, speed: 6, halfWidth: 7, safeAngle: Math.PI / 9, damage: 40
};
