import { tickRate } from "./player.ts";

export const mutations = {
  Blazing: { hint: "Leave burning ground after slams", radius: 38, warning: 24, duration: 90, damage: 7 },
  Frozen: { hint: "Ice carries your momentum", radius: 58, warning: 30, duration: 135, damage: 0 },
  Stormbound: { hint: "Move off lightning marks", radius: 44, warning: 42, duration: 1, damage: 24 },
  Overgrown: { hint: "Sidestep vines or attack to escape", radius: 33, warning: 36, duration: 1, damage: 0 },
  Spectral: { hint: "Dodge delayed slam echoes", radius: 40, warning: 33, duration: 1, damage: 17 },
  Moonlit: { hint: "Follow the moving green circle", radius: 88, warning: 90, duration: 1, damage: 22 }
};
export type Mutation = keyof typeof mutations;
export const mutationNames = Object.keys(mutations) as Mutation[];
export const mutationInterval = 7 * tickRate;
export const iceGrip = .12, moonSpeed = .7;
export const vineTicks = 2 * tickRate, vineHP = 8;
export const incompatible: [Mutation, Mutation][] = [
  ["Frozen", "Moonlit"], ["Overgrown", "Moonlit"], ["Blazing", "Spectral"], ["Frozen", "Overgrown"]
];
