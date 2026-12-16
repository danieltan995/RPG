import { incompatible, moonSpeed, mutationInterval, mutationNames, mutations, vineHP, vineTicks, type Mutation } from "./balance/arena.ts";
import { clearing, difficultyStats, distance, tickRate, type Difficulty, type Point } from "./world.ts";
import type { Fighter } from "./encounter.ts";

export type Hazard = Point & { kind: Mutation; age: number };
export type Arena = {
  modifiers: Mutation[]; hazards: Hazard[];
};

export function createArena(difficulty: Difficulty, practice: boolean): Arena {
  const modifiers: Mutation[] = [];
  while (!practice && modifiers.length < difficultyStats[difficulty].mutations) {
    const options = mutationNames.filter(m => !modifiers.includes(m) &&
      !incompatible.some(pair => pair.includes(m) && modifiers.some(other => pair.includes(other))));
    modifiers.push(options[Math.floor(Math.random() * options.length)]!);
  }
  return { modifiers, hazards: [] };
}

export function afterSlam(arena: Arena, targets: Point[]) {
  for (const kind of arena.modifiers) {
    if (kind !== "Blazing" && kind !== "Spectral") continue;
    for (const { x, y } of targets) arena.hazards.push({ x, y, kind, age: 0 });
  }
}

export function advanceHazards(arena: Arena, clock: number, players: Fighter[], hurt: (p: Fighter, damage: number) => void) {
  for (const p of players) p.icy = false;
  for (const [index, kind] of arena.modifiers.entries()) {
    if (kind === "Blazing" || kind === "Spectral" || (clock + index * 3 * tickRate) % mutationInterval) continue;
    const target = players[Math.floor(Math.random() * players.length)]!;
    const x = kind === "Moonlit" ? Math.min(target.x, clearing.width - mutations.Moonlit.warning * moonSpeed) : target.x;
    arena.hazards.push({ kind, age: 0, x, y: target.y });
  }
  for (const h of arena.hazards) {
    if (h.kind === "Moonlit") h.x += moonSpeed;
    h.age++;
  }
  for (const p of players) {
    const applied = new Set<Mutation>();
    for (const h of arena.hazards) {
      const spec = mutations[h.kind];
      const elapsed = h.age - spec.warning;
      if (!p.hp || elapsed < 0 || applied.has(h.kind) || (distance(h, p) <= spec.radius) === (h.kind === "Moonlit")) continue;
      applied.add(h.kind);
      if (h.kind === "Frozen") p.icy = true;
      else if (h.kind === "Overgrown") {
        if (!p.dodge && !p.shield && !p.shadow && !p.protection && !p.root) {
          p.vines = vineTicks;
          p.root = vineHP;
          p.reviving = null;
        }
      } else if (elapsed % tickRate === 0) hurt(p, spec.damage);
    }
  }
  arena.hazards = arena.hazards.filter(h => h.age + 1 < mutations[h.kind].warning + mutations[h.kind].duration);
}
