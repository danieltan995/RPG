import { mutations, type Mutation } from "./balance/arena.ts";
import { distance, guardianCore, weapons, type Point, type SkillImpact } from "./world.ts";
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

function plus(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.fillStyle = "#175035";
  ctx.fillRect(x - 6, y - 2, 13, 5);
  ctx.fillRect(x - 2, y - 6, 5, 13);
  ctx.fillStyle = "#bcff8a";
  ctx.fillRect(x - 5, y - 1, 11, 3);
  ctx.fillRect(x - 1, y - 5, 3, 11);
}

// Keep impacts visible after a close-range projectile has already left the simulation.
export function skillImpact(ctx: CanvasRenderingContext2D, hit: Point, effect: SkillImpact, caster: Point, age: number, reduced: boolean) {
  ctx.save();
  ctx.translate(Math.round(hit.x), Math.round(hit.y));
  ctx.globalAlpha = Math.min(1, (1 - age) * 4);
  const t = reduced ? .4 : age;
  if (effect.kind === "verdant") {
    for (let i = 0; i < 6; i++) {
      const angle = i * Math.PI / 3 + t;
      const radius = 8 + t * 28;
      const x = Math.round(radius * Math.cos(angle)), y = Math.round(radius * Math.sin(angle));
      ctx.fillStyle = "#33d486";
      ctx.fillRect(x - 3, y - 2, 7, 5);
      ctx.fillStyle = "#ddff91";
      ctx.fillRect(x - 1, y - 4, 4, 5);
    }
    if (effect.healed > 0) {
      const x = caster.x - hit.x, y = caster.y - hit.y - 18;
      if (!reduced) for (let i = 0; i < 5; i++) {
        const f = Math.max(0, Math.min(1, (age - i * .045) / .7));
        const size = 8 - i;
        ctx.fillStyle = i ? "#71ffae" : "#fffbb2";
        ctx.fillRect(Math.round(x * f - size / 2), Math.round(y * f - 24 * Math.sin(f * Math.PI)), size, size);
      }
      if (reduced || age > .62) plus(ctx, Math.round(x), Math.round(y - 18 * t));
    }
  } else {
    ctx.rotate(Math.atan2(effect.dy, effect.dx));
    if (effect.kind === "pierce") {
      const tip = 18 + t * 45;
      ctx.fillStyle = "#ff9a33aa";
      ctx.fillRect(-25 + t * 36, -4, 43 + t * 9, 8);
      ctx.fillStyle = "#fff6ab";
      ctx.fillRect(-28 + t * 36, -1, 46 + t * 9, 3);
      for (const side of [-1, 1]) for (let i = 0; i < 5; i++) {
        ctx.fillRect(tip - i * 3, side * i * 2 - 1, 4, 3);
        ctx.fillRect(5 + t * 22 + i * 2, side * (8 + t * 16 + i * 2), 3, 3);
      }
    } else {
      for (let i = -4; i <= 4; i++) {
        const angle = i * .39, radius = 9 + t * 27;
        ctx.fillStyle = i % 2 ? "#8cecff" : "#f8ffff";
        ctx.fillRect(Math.cos(angle) * radius, Math.sin(angle) * radius, 5, 5);
      }
      ctx.fillStyle = "#67bfff";
      ctx.fillRect(-14, -2, 28, 5);
      ctx.fillRect(-2, -14, 5, 28);
    }
  }
  ctx.restore();
}

export function rally(ctx: CanvasRenderingContext2D, pos: Point, age: number, reduced: boolean) {
  const t = reduced ? .7 : age / 10;
  const radius = weapons.sword.sustain.radius;
  ctx.save();
  ctx.lineWidth = 2;
  ctx.globalAlpha = reduced ? .8 : 1 - t * .7;
  ring(ctx, pos, radius * (.25 + .75 * t), "#ffdf83");
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3;
    plus(ctx, Math.round(pos.x + Math.cos(a) * radius * .7), Math.round(pos.y + Math.sin(a) * radius * .7 - t * 14));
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
      person(ctx, x, y, p.cloak, 0, false, { x: -Math.cos(angle), y: -Math.sin(angle) }, "daggers", p.appearance);
      ctx.globalAlpha = 1;
      ring(ctx, { x, y: y - 12 }, 22, "#ffce76", .7);
    }
    if (p.weapon === "bow") {
      ctx.save();
      ctx.translate(pos.x, pos.y - 16);
      ctx.rotate(Math.atan2(core.y - pos.y + 16, core.x - pos.x));
      const travel = reduced ? .5 : 1 - p.riposte / 9;
      const x = Math.hypot(core.x - pos.x, core.y - pos.y + 16) * travel;
      for (const side of [-1, 1]) for (let i = 0; i < 5; i++) {
        ctx.fillStyle = i % 2 ? "#76eaff" : "#f2ffff";
        ctx.fillRect(x - 5 * i, side * i * 3 - 2, 12 - i, 4);
      }
      ctx.restore();
    } else if (p.weapon === "sword") {
      ctx.save();
      ctx.translate(core.x, core.y);
      ctx.rotate(-Math.PI / 4);
      ctx.fillStyle = "#ffe377";
      for (let i = 0; i < 2; i++) {
        ctx.fillRect(-2, -46, 5, 92);
        ctx.fillRect(-16, -29, 32, 5);
        ctx.rotate(Math.PI / 2);
      }
      ctx.restore();
    }
    ctx.strokeStyle = p.weapon === "magic" ? "#b6ffff" : p.weapon === "bow" ? "#83eaff" : "#ffce76";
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
    } else if (p.weapon === "bow") {
      const interval = weapons.bow.ultimate.interval;
      const fall = reduced ? .55 : (age % interval) / interval;
      for (const i of [-2, -1, 1, 2]) {
        const x = core.x + i * (25 - fall * 7), y = core.y - 85 + fall * 75 + Math.abs(i) * 5;
        ctx.fillStyle = "#79ffca80";
        ctx.fillRect(x - 2, y - 14, 5, 34);
        ctx.fillStyle = "#fff6bc";
        ctx.fillRect(x, y, 2, 21);
        for (let j = 0; j < 4; j++) ctx.fillRect(x - 4 + j, y + 17 + j * 2, 10 - 2 * j, 2);
      }
    } else if (p.weapon === "sword") {
      const interval = weapons.sword.ultimate.interval;
      const beat = reduced ? .5 : ((age + interval - 1) % interval) / interval;
      ring(ctx, core, 29 + beat * 23, "#ffdc68");
      ctx.translate(core.x, core.y);
      ctx.fillStyle = "#ffe57a";
      ctx.fillRect(-12, -53, 25, 4);
      for (const x of [-10, 0, 10]) ctx.fillRect(x - 2, -60, 5, 8);
      ctx.rotate(Math.floor(Math.max(0, age - 1) / interval) * Math.PI / 2);
      const y = -54 + Math.min(1, beat * 4) * 26;
      ctx.fillStyle = "#fffbd9";
      ctx.fillRect(-2, y - 23, 5, 27);
      ctx.fillRect(-9, y - 17, 19, 4);
    } else {
      ctx.globalAlpha = .58;
      for (let i = 0; i < 3; i++) {
        const angle = i * Math.PI * 2 / 3 + age * .12;
        const x = Math.cos(angle) * 40, y = Math.sin(angle) * 24;
        person(ctx, core.x + x, core.y + y + 14, p.cloak, age * 30, false, { x: -x, y: -y }, "daggers", p.appearance);
        ring(ctx, { x: core.x + x, y: core.y + y }, 18, "#c997ff", .65);
      }
    }
  }
  ctx.restore();
}
