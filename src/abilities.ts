import type { Fighter } from "./encounter.ts";
import { distance, inClearing, meter, sameParty, spiritLink, tickRate, ultimateBonus, walkable, weapons, type Point } from "./world.ts";

export function gain(p: Fighter, points: number) {
  if (p.hp && !p.disconnected) p.energy = Math.min(meter.full, p.energy + points);
}

export function behind(p: Fighter, boss: Point) {
  const angle = Math.atan2(boss.y - p.y, boss.x - p.x);
  for (const turn of [0, .45, -.45, .9, -.9, 1.4, -1.4, 1.9, -1.9]) {
    const destination = { map: p.map, x: boss.x + 42 * Math.cos(angle + turn), y: boss.y + 42 * Math.sin(angle + turn) };
    if (!inClearing(destination) || !walkable(destination, boss)) continue;
    p.shadow = { x: p.x, y: p.y, ticks: 10 };
    Object.assign(p, destination);
    return true;
  }
  return false;
}

export function startUltimate(p: Fighter, active: Fighter[], boss: Point, critical: () => boolean) {
  const skill = weapons[p.weapon].ultimate;
  if (p.root || p.energy < meter.full || p.ultimate) return;
  if (distance(p, boss) > skill.range) {
    p.feedback = { text: "Move closer!", ticks: tickRate };
    return;
  }
  const partner = active.find(a => a !== p && a.sync && a.syncLeader === p.leader && a.hp && !a.disconnected && sameParty(a, p));
  p.energy = 0;
  p.sync = p.leader && !partner ? meter.syncTicks : 0;
  p.syncLeader = p.leader;
  const crit = critical();
  const base = skill.damage + ultimateBonus(p.weapon, p.stats.power);
  p.ultimate = { age: 0, critical: crit, damage: Math.round(base * (crit ? 1.5 : 1) *
    (p.link ? spiritLink.multiplier : 1)), synced: !!partner };
  if (p.weapon === "magic") p.casting = { dx: 0, dy: -1, strong: true, age: 0 };
  if (!partner) return skill.name;
  partner.sync = 0;
  const label = partner.weapon !== p.weapon ? "Astral Execution" : {
    magic: "Celestial Supernova", daggers: "Shadow Tempest", bow: "Emerald Storm", sword: "Royal Legion"
  }[p.weapon];
  return `SYNC: ${label} · ${partner.name} + ${p.name}`;
}
