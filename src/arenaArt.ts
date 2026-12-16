import { mutations, type Mutation } from "./balance/arena.ts";
import { distance, guardianCore, weapons, type Point } from "./world.ts";
import type { EncounterState, Fighter } from "./encounter.ts";
import { person } from "./art.ts";

const colors = { Blazing: "#ff794f", Frozen: "#9adfff", Overgrown: "#ffbe55", Stormbound: "#fff269",
  Moonlit: "#75ffbd", Spectral: "#e4acff" };
const warnings = { Blazing: "Leave the fire", Frozen: "Slippery ice", Overgrown: "Move out of vines",
  Stormbound: "Lightning! Move", Moonlit: "Enter the green circle", Spectral: "Echo! Move" };

export function hazardHint(s: EncounterState, p: Fighter) {
  if (p.vines) return "VINES · Attack to escape!";
  const h = s.arena.hazards.find(h => (distance(h, p) <= mutations[h.kind].radius) !== (h.kind === "Moonlit"));
  return h ? warnings[h.kind] : "";
}

export function modifierHint(modifiers: Mutation[]) {
  return modifiers.map(m => `${m}: ${mutations[m].hint}`).join(" · ");
}

function ring(ctx: CanvasRenderingContext2D, center: Point, radius: number, color: string, progress = 1) {
  ctx.beginPath();
  ctx.arc(center.x, center.y, radius, -Math.PI / 2, (progress * 2 - .5) * Math.PI);
  ctx.strokeStyle = color;
  ctx.stroke();
}

export function drawArena(ctx: CanvasRenderingContext2D, s: EncounterState) {
  const { hazards } = s.arena;
  if (!hazards.length) return;
  ctx.save();
  ctx.lineWidth = 2;
  ctx.textAlign = "center";
  ctx.font = "bold 9px sans-serif";
  for (const h of hazards) {
    const spec = mutations[h.kind], color = colors[h.kind];
    ring(ctx, h, spec.radius, color);
    ctx.fillStyle = color + "36";
    ctx.fill();
    ring(ctx, h, spec.radius - 4, "#ffffff", Math.min(1, h.age / spec.warning));
    ctx.fillStyle = color;
    ctx.fillText(h.kind === "Moonlit" ? "SAFE" : h.kind, h.x, h.y);
  }
  ctx.restore();
}

export function abilityEffect(ctx: CanvasRenderingContext2D, pos: Point, p: Fighter, boss: Point, reduced: boolean) {
  const core = guardianCore(boss);
  ctx.save();
  ctx.lineWidth = 3;
  const cast = p.ultimate;
  if (p.riposte) {
    if (p.weapon === "daggers") {
      const angle = Math.atan2(boss.y - pos.y, boss.x - pos.x);
      const x = boss.x + 42 * Math.cos(angle), y = boss.y + 42 * Math.sin(angle);
      ctx.globalAlpha = .75;
      person(ctx, x, y, p.cloak, 0, false, { x: -Math.cos(angle), y: -Math.sin(angle) }, "daggers");
      ctx.globalAlpha = 1;
      ring(ctx, { x, y: y - 12 }, 22, "#ffce76", .7);
    }
    ctx.strokeStyle = p.weapon === "magic" ? "#b6ffff" : "#ffce76";
    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y - 16);
    ctx.lineTo(core.x, core.y);
    ctx.stroke();
  }
  if (cast) {
    const age = reduced ? 0 : cast.age;
    if (cast.synced) ring(ctx, core, 39, "#ffdf66");
    if (p.weapon === "magic") {
      for (let i = -1; i <= 1; i++) {
        const x = core.x + i * 17, y = core.y - 72 + ((age + (i + 1) * 3) % weapons.magic.ultimate.interval) * 10;
        ctx.fillStyle = "#b6b2ff88";
        ctx.fillRect(x - 2, y - 20, 4, 20);
        ctx.fillStyle = "#ffec92";
        ctx.fillRect(x - 6, y - 2, 12, 4);
        ctx.fillRect(x - 2, y - 6, 4, 12);
      }
    } else {
      ctx.globalAlpha = .58;
      for (let i = 0; i < 3; i++) {
        const angle = i * Math.PI * 2 / 3 + age * .12;
        const x = Math.cos(angle) * 40, y = Math.sin(angle) * 24;
        person(ctx, core.x + x, core.y + y + 14, p.cloak, age * 30, false, { x: -x, y: -y }, "daggers");
        ring(ctx, { x: core.x + x, y: core.y + y }, 18, "#c997ff", .65);
      }
    }
  }
  ctx.restore();
}
