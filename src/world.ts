import type { EncounterState, Fighter, Score } from "./encounter.ts";
import type { Profile, Roll, RollResult } from "./rewards.ts";
import { tickRate, walkSpeed, reviveRange, type Weapon } from "./balance/player.ts";
import { guardianAttacks, rootPrison, shockwave } from "./balance/guardian.ts";
export * from "./balance/player.ts";
export * from "./balance/guardian.ts";

export type Point = { x: number; y: number };
export const heroes = ["Ember", "Briar"] as const;
export type LocalHero = typeof heroes[number];
export type Hero = string;
export const difficulties = ["Normal", "Hard", "Nightmare"] as const;
export type Difficulty = typeof difficulties[number];
export const practiceLessons = ["dodge", "roots", "share", "combo"] as const;
export type PracticeLesson = typeof practiceLessons[number];
export const playerLimit = 10;
export const partyLimit = 4;
export const reconnectSeconds = 20;
export const cloaks = {
  Forest: { dark: "#115447", light: "#4fa851" },
  Violet: { dark: "#3b378b", light: "#8e84ef" },
  Ocean: { dark: "#164587", light: "#45b9ef" },
  Rose: { dark: "#971f45", light: "#f76582" },
  Gold: { dark: "#a65b10", light: "#ffcb42" },
  Frost: { dark: "#60768b", light: "#e3f4ff" },
  Teal: { dark: "#146263", light: "#3edaba" },
  Night: { dark: "#1c2033", light: "#565e79" },
  Sunset: { dark: "#a33f1b", light: "#fa8846" },
  Blossom: { dark: "#893875", light: "#f69ce3" }
};
export type Cloak = keyof typeof cloaks;
export const origins = ["Animal Folk", "Human", "Elf", "Dwarf"] as const;
export const animalSpecies = ["Fox", "Cat", "Rabbit", "Bear"] as const;
export type Origin = typeof origins[number];
export type Species = typeof animalSpecies[number];
export type Appearance = Exclude<Origin, "Animal Folk"> | Species;
export const isOrigin = (value: unknown): value is Origin => origins.some(origin => origin === value);
export const isSpecies = (value: unknown): value is Species => animalSpecies.some(species => species === value);
export const appearanceFor = (origin: Origin, species: Species): Appearance => origin === "Animal Folk" ? species : origin;
export const isCloak = (value: unknown): value is Cloak => typeof value === "string" && Object.hasOwn(cloaks, value);
export const starterCloak = (name: Hero): Cloak => name === "Briar" ? "Violet" : "Forest";
export type Region = "town" | "forest";
export type Position = Point & { map: Region };
export type Actor = Position & { name: Hero; dx: number; dy: number };
export type SkillImpact = { kind: "pierce" | "bash"; dx: number; dy: number } | { kind: "verdant"; healed: number };
export type Damage = Point & { amount: number; source: Hero; incoming: boolean; critical: boolean; effect?: SkillImpact };
export type CombatCue = Point & { name: Hero; text: string; kind: "defence" | "teamwork" | "stagger" };
export type Update =
  | { type: "account" }
  | { type: "full"; registered: boolean }
  | { type: "roster"; characters: { name: LocalHero; level: number; weapon: Weapon; appearance: Appearance; inUse: boolean }[] }
  | { type: "welcome"; name: Hero; resume?: string }
  | { type: "state"; players: Fighter[]; encounter: EncounterState; online: number }
  | { type: "victory"; scores: Score[]; ticks: number; difficulty: Difficulty; rewards: string }
  | { type: "progress"; profile: Profile; roll: Roll | null; notice: string }
  | { type: "loot"; result: RollResult }
  | { type: "chat"; name: Hero; text: string; channel?: "party" }
  | { type: "party"; text: string; invitation?: Hero | null }
  | { type: "damage"; hits: Damage[] }
  | { type: "combat"; cues: CombatCue[] }
  | { type: "error"; text: string };

export const spawn: Record<LocalHero, Position> = { Ember: { map: "town", x: 0, y: 22 }, Briar: { map: "town", x: 41, y: 24 } };
export const gates = { town: { x: 0, y: -228 }, forest: { x: 0, y: -142 } };
export const gateRadius = 21;
export const maribel = { x: -113, y: -15 };
export const fountain = { x: 0, y: -48 };
export const talkRange = 33;
export const sameParty = (a: Fighter, b: Fighter) => !!a.leader && a.leader === b.leader;
export function canRevive(a: Fighter, b: Fighter) {
  return a.hp > 0 && b.hp === 0 && !b.defeated && sameParty(a, b) && a.arena === b.arena && !a.root && !b.rescueSpent && !a.disconnected && !b.disconnected &&
    inClearing(a) && inClearing(b) && distance(a, b) <= reviveRange;
}
export const mossprout = { x: -22, y: -250 };
export const guardianSpawn = { x: 0, y: -418 };
export const guardianCore = (boss: Point) => ({ x: boss.x, y: boss.y - 30 });
export const guardianBody = 32;
export const clearing = { entrance: -292, north: -640, width: 250 };
export const inClearing = (p: Position) => p.map === "forest" && p.y <= clearing.entrance;
export const checkpoint = (name: Hero): Position => ({ map: "forest", x: name === "Ember" ? -6 : 12, y: -246 });
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
export const dungeonExit = { x: 0, y: clearing.entrance };
export const atDungeonExit = (p: Position) => inClearing(p) && distance(p, dungeonExit) <= 46;
export const starterWeapon = (hero: Hero): Weapon => hero === "Briar" ? "daggers" : "magic";
export const waveRadius = (remaining: number) => (shockwave.travelTicks - remaining) * shockwave.speed;
export function safeLane(center: Point, p: Point, diagonal = false) {
  const dx = p.x - center.x, dy = p.y - center.y;
  const x = Math.abs(diagonal ? dx + dy : dx), y = Math.abs(diagonal ? dx - dy : dy);
  return Math.min(x, y) <= Math.max(x, y) * Math.tan(shockwave.safeAngle);
}
export function threatened(s: EncounterState, p: Point) {
  if (s.phase === "wave") return !safeLane(s.guardian, p, s.eclipse) &&
    distance(s.guardian, p) >= waveRadius(s.remaining) - shockwave.halfWidth;
  if (s.phase === "windup") return !safeLane(s.guardian, p, s.eclipse);
  const radius = s.phase === "snare" ? rootPrison.radius :
    s.phase === "swing" || s.phase === "warning" ? guardianAttacks[s.attack].radius : 0;
  return radius > 0 && s.targets.some(t => distance(t, p) <= radius);
}
export const river = (y: number) => Math.round(234 + 11 * Math.sin(y / 46) + 4 * Math.sin(y / 17));
export const bridgeY = 12;

export type PropKind = "inn" | "cottage" | "stall" | "tree" | "pine" | "garden" | "fountain" | "lamp" | "sign" | "well";
export type Prop = Point & { kind: PropKind; width: number; depth: number };
export const props: Prop[] = [];
function place(kind: PropKind, x: number, y: number, width: number, depth: number) {
  props.push({ kind, x, y, width, depth });
}
place("inn", -156, -48, 119, 52);
place("cottage", 128, -60, 92, 48);
place("cottage", -336, 106, 92, 48);
place("cottage", 358, 157, 92, 48);
place("garden", -151, 132, 110, 63);
place("garden", 359, -89, 110, 63);
place("fountain", fountain.x, fountain.y, 65, 36);
place("stall", 124, 116, 83, 30);
place("stall", -123, 246, 83, 30);
place("well", 342, 5, 37, 22);
place("well", -299, -146, 37, 22);
place("sign", 64, 4, 14, 7);
for (const [x, y] of [[-75, -48], [74, -48], [-82, 68], [190, 33], [284, 33], [-270, 5], [34, 216], [29, -185]] as const) {
  place("lamp", x, y, 8, 6);
}
function tree(x: number, y: number) {
  place((x + y) % 3 === 0 ? "pine" : "tree", x, y, 22, 13);
}
for (const [x, y] of [
  [-258, -58], [-212, 28], [-235, 61], [-263, 98], [-240, 138], [-82, -124],
  [-49, -104], [47, -124], [198, -69], [196, 100], [225, 151], [171, 180],
  [-45, 152], [-65, 199], [65, 192], [-197, 200], [-293, 195],
  [-334, -47], [-369, -94], [-375, 201], [311, -59], [399, 26], [298, 164],
  [-185, -197], [-92, -171], [111, -195], [168, -156], [329, 232]
] as const) tree(x, y);
for (let x = -464; x <= 464; x += 37) {
  if (Math.abs(x - 234) < 46) continue;
  if (Math.abs(x) > 43) tree(x, -236 + x % 23);
  tree(x, 292 + x % 17);
}
for (let y = -197; y < 290; y += 43) {
  tree(-430 + y % 17, y);
  tree(430 + y % 17, y);
}

export function walkable(point: Position, boss = guardianSpawn) {
  const { x, y } = point;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
  if (inClearing(point)) return y >= clearing.north && Math.abs(x) <= clearing.width && distance(point, boss) > guardianBody;
  if (point.map === "forest") return y <= gates.forest.y && Math.abs(x) <= 59 && distance(point, mossprout) >= 11;
  if (point.map !== "town" || Math.abs(x) > 412 || y < gates.town.y || y > 264) return false;
  if (Math.abs(x - river(y)) < 37 && Math.abs(y - bridgeY) > 15) return false;
  if (Math.hypot(x - maribel.x, y - maribel.y) < 12) return false;
  return !props.some(p => Math.abs(x - p.x) < p.width / 2 + 5 && y > p.y - p.depth - 2 && y < p.y + 4);
}

export function step(actor: Actor, dx = actor.dx, dy = actor.dy, speed = walkSpeed, boss = guardianSpawn, confined = false) {
  if (!dx && !dy) return;
  const stride = speed / tickRate / Math.hypot(dx, dy);
  const x = actor.x + dx * stride;
  const y = confined ? Math.min(clearing.entrance, actor.y + dy * stride) : actor.y + dy * stride;
  const { map } = actor;
  if (walkable({ map, x, y: actor.y }, boss)) actor.x = x;
  if (Math.abs(actor.x) <= gateRadius && (map === "town" ? y < gates.town.y : y > gates.forest.y)) {
    actor.map = map === "town" ? "forest" : "town";
    actor.x = 0;
    actor.y = gates[actor.map].y + (map === "town" ? -43 : 43);
    actor.dx = actor.dy = 0;
  } else if (walkable({ map, x: actor.x, y }, boss)) actor.y = y;
}
