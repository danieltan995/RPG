import test from "node:test";
import assert from "node:assert/strict";
import { Encounter, fighter } from "../dist/encounter.js";
import { newProfile, reward } from "../dist/rewards.js";
import { checkpoint, distance, guardianAttacks, guardianCore, guardianHP, guardianSpawn,
  maxHP, maxStance, safeLane, tickRate, walkable, walkSpeed, waveRadius, weapons } from "../dist/world.js";

function fox(name = "Ember", x = 0, y = -360) {
  return fighter({ name, x, y, map: "forest", dx: 0, dy: 0 });
}
function aim(p, boss = guardianSpawn) {
  const core = guardianCore(boss);
  return { x: core.x - p.x, y: core.y - p.y + 16 };
}
function run(fight, players, ticks) {
  for (let i = 0; i < ticks; i++) fight.tick(players);
}
function until(fight, team, phase) {
  for (let i = 0; i < 5 * tickRate && fight.state.phase !== phase; i++) fight.tick(team);
  assert.equal(fight.state.phase, phase);
}

function strike(fight, team, target) {
  Object.assign(fight.state, { phase: "swing", remaining: 1, attack: "strike", targets: [{ x: target.x, y: target.y }] });
  fight.tick(team);
}

test("only the first uninterrupted two-second rescue earns contribution, with 35% HP and 90 protected ticks", () => {
  const fight = new Encounter();
  const fallen = fox(), helper = fox("Briar", 32), second = fox("Fern", -32), solo = fox("Sky", 95);
  const team = [fallen, helper, second, solo];
  fallen.leader = helper.leader = second.leader = fallen.name;
  fallen.stats.maxHP = 120;
  fallen.hp = 8;
  strike(fight, team, fallen);
  assert.equal(fallen.hp, 0);
  assert.equal(fight.hits[0].amount, 8);
  assert.equal(fight.hits[0].incoming, true);
  fight.cast(fallen, "dodge", aim(fallen));
  fight.cast(fallen, "bolt", aim(fallen));
  assert.equal(fallen.dodge, 0);
  assert.equal(fight.state.bolts.length, 0);
  Object.assign(fight.state, { phase: "recover", remaining: 300 });
  for (const p of [helper, second, solo]) p.reviving = { target: fallen.name, ticks: 0 };
  run(fight, team, 2 * tickRate - 1);
  assert.equal(solo.reviving, null);
  assert.equal(fallen.hp, 0);
  assert.equal(fight.contributors.size, 0);
  fight.tick(team);
  assert.equal(fallen.hp, 42);
  assert.equal(fallen.protection, 90);
  assert.equal(second.reviving, null);
  assert.deepEqual([...fight.contributors], ["Briar"]);
  fight.state.remaining = 300;
  run(fight, team, 89);
  strike(fight, team, fallen);
  assert.equal(fallen.hp, 42);
  assert.equal(fallen.protection, 0);
  strike(fight, team, fallen);
  assert.equal(fallen.hp, 8);
  fight.cast(solo, "bolt", aim(solo));
  fight.state.hp = 1;
  run(fight, team, 15);
  assert.equal(fight.state.phase, "rest");
  const profiles = Object.fromEntries(team.map(p => [p.name, newProfile(p.name)]));
  const progress = { profiles, roll: null };
  reward(progress, fight.contributors, Date.now());
  assert.deepEqual(progress.roll.eligible.sort(), ["Briar", "Sky"]);
  assert.equal(profiles.Briar.xp, 50);
  assert.equal(profiles.Fern.xp, 0);
});

test("movement, distance or final-tick damage cancels rescue; a party wipe leaves the public fight running", () => {
  const fight = new Encounter(), a = fox(), b = fox("Briar", 30), solo = fox("Sky", -120);
  const team = [a, b, solo];
  a.leader = b.leader = a.name;
  a.hp = 1;
  strike(fight, team, a);
  b.reviving = { target: a.name, ticks: 2 * tickRate - 1 };
  b.dx = 1;
  fight.tick(team);
  assert.equal(b.reviving, null);
  b.dx = 0;
  b.x = 41;
  b.reviving = { target: a.name, ticks: 2 * tickRate - 1 };
  fight.tick(team);
  assert.equal(b.reviving, null);
  b.x = 30;
  b.reviving = { target: a.name, ticks: 2 * tickRate - 1 };
  strike(fight, team, b);
  assert.equal(b.reviving, null);
  assert.equal(a.hp, 0);
  assert.equal(fight.contributors.size, 0);
  b.hp = 1;
  strike(fight, team, b);
  for (const p of [a, b]) {
    assert.equal(p.y, checkpoint(p.name).y);
    assert.equal(p.hp, p.stats.maxHP);
    assert.equal(p.leader, a.name);
  }
  assert.equal(fight.state.phase, "impact");
});

test("simultaneous stagger hits report individual critical damage once, capped by remaining HP", () => {
  const fight = new Encounter(), team = [fox("Briar", -16), fox("Fern", 16)];
  fight.tick(team);
  Object.assign(fight.state, { phase: "stagger", remaining: 30, hp: 13 });
  for (const p of team) {
    p.weapon = "daggers";
    fight.cast(p, "bolt", aim(p));
  }
  fight.tick(team);
  assert.deepEqual(fight.hits.map(h => [h.source, h.amount, h.critical]), [["Briar", 10, true], ["Fern", 3, true]]);
  fight.tick(team);
  assert.equal(fight.hits.length, 0);
});

test("the Guardian pursues at running speed, commits to a short swing and cools down for one second", t => {
  t.mock.method(Math, "random", () => .9);
  for (let y = -145; y >= -360; y--) assert.ok(walkable({ map: "forest", x: 0, y }));
  const fight = new Encounter();
  const p = fox("Ember", 0, -287);
  fight.cast(p, "bolt", aim(p));
  run(fight, [p], 90);
  assert.equal(fight.state.phase, "idle");
  assert.equal(fight.state.bolts.length, 0);
  p.dy = -1;
  run(fight, [p], 2);
  p.dy = 0;
  assert.equal(fight.state.phase, "chase");
  assert.ok(Math.abs(distance(fight.state.guardian, guardianSpawn) - walkSpeed / tickRate) < .001);
  until(fight, [p], "swing");
  const boss = fight.state.guardian;
  assert.ok(distance(p, boss) <= guardianAttacks.strike.reach);
  assert.ok(walkable({ map: "forest", ...guardianSpawn }, boss));
  assert.ok(!walkable({ map: "forest", ...boss }, boss));
  run(fight, [p], tickRate / 2 - 1);
  assert.equal(p.hp, maxHP);
  fight.tick([p]);
  assert.equal(p.hp, 66);
  run(fight, [p], tickRate - 1);
  assert.equal(fight.state.phase, "recover");
  fight.tick([p]);
  assert.equal(fight.state.phase, "swing");
  p.dx = 1;
  run(fight, [p], fight.state.remaining);
  assert.equal(p.hp, 66);
});

test("the chase switches to the recent damage leader and ignores anyone outside the arena", () => {
  const fight = new Encounter(), a = fox("Ember", -94), b = fox("Briar", 88);
  b.weapon = "magic";
  const team = [a, b];
  fight.tick(team);
  assert.equal(fight.state.prey, "Briar");
  fight.cast(a, "bolt", aim(a, fight.state.guardian));
  run(fight, team, 16);
  assert.equal(fight.state.prey, "Ember");
  fight.cast(b, "burst", aim(b, fight.state.guardian));
  run(fight, team, 16);
  assert.equal(fight.state.prey, "Briar");
  Object.assign(b, checkpoint(b.name));
  fight.tick(team);
  assert.equal(fight.state.prey, "Ember");
  fight.tick([]);
  assert.deepEqual(fight.state.guardian, guardianSpawn);
});

test("the Guardian can go around the other fox to reach a damage leader near the wall", t => {
  t.mock.method(Math, "random", () => .9);
  const fight = new Encounter(), a = fox("Ember", 155, -480), b = fox("Briar", 100, -447);
  fight.cast(a, "bolt", aim(a));
  for (let i = 0; i < 4 * tickRate && fight.state.phase !== "swing"; i++) {
    fight.tick([a, b]);
    assert.ok(walkable(b, fight.state.guardian));
  }
  assert.equal(fight.state.phase, "swing");
  assert.equal(fight.state.prey, "Ember");
});

test("a long pursuit can turn into a charged slam without a melee hit", t => {
  t.mock.method(Math, "random", () => 0);
  const fight = new Encounter(), p = fox("Ember", -160, -300);
  run(fight, [p], 28);
  p.dy = -1;
  until(fight, [p], "warning");
  assert.equal(p.hp, maxHP);
  assert.equal(fight.state.attack, "slam");
});

test("magic casts outlast close hits, prioritize Burst, and stop on dodge or recovery", () => {
  const fight = new Encounter(), p = fox("Ember", 0, -380);
  fight.cast(p, "bolt", aim(p));
  run(fight, [p], 3);
  assert.equal(fight.state.bolts.length, 0);
  assert.equal(p.casting.strong, false);
  run(fight, [p], 8);
  assert.equal(p.casting, null);
  fight.cast(p, "burst", { x: 1, y: 0 });
  fight.cast(p, "bolt", aim(p));
  assert.equal(p.casting.strong, true);
  assert.equal(p.casting.dx, 1);
  fight.cast(p, "dodge", aim(p));
  assert.equal(p.casting, null);
});

test("a giant slam locks both marks, hits farther after a longer charge and cannot repeat", t => {
  t.mock.method(Math, "random", () => 0);
  const fight = new Encounter(), a = fox("Ember", -100), b = fox("Briar", 100);
  const team = [a, b];
  until(fight, team, "warning");
  assert.equal(fight.state.attack, "slam");
  assert.equal(fight.state.targets.length, 2);
  a.x = -15;
  b.x = 35;
  run(fight, team, guardianAttacks.slam.warningTicks - 1);
  assert.equal(b.hp, 100);
  fight.tick(team);
  assert.equal(a.hp, 66);
  assert.equal(b.hp, 40);
  until(fight, team, "swing");
  assert.equal(fight.state.attack, "strike");
});

test("breaking stance cancels the slam even with overlapping marks", t => {
  t.mock.method(Math, "random", () => 0);
  const fight = new Encounter(), team = [fox(), fox("Briar")];
  until(fight, team, "warning");
  assert.equal(fight.state.attack, "slam");
  for (const p of team) fight.cast(p, "burst", aim(p));
  run(fight, team, 9);
  assert.equal(fight.state.phase, "stagger");
  assert.deepEqual(fight.state.targets, []);
  run(fight, team, guardianAttacks.slam.warningTicks - 9);
  assert.equal(fight.state.phase, "stagger");
  assert.deepEqual(team.map(p => p.hp), [66, 66]);
  until(fight, team, "swing");
  assert.equal(fight.state.attack, "strike");
  assert.deepEqual(team.map(p => p.hp), [66, 66]);
});

test("dagger hands alternate through side-facing attacks and interleaved flurry hits", () => {
  const fight = new Encounter(), p = fox("Briar", -54, -415);
  const hands = [];
  for (let tick = 0; tick < 17; tick++) {
    if (tick % 6 === 0) fight.cast(p, "bolt", { x: 1, y: 0 });
    if (tick === 7) fight.cast(p, "burst", { x: -1, y: 0 });
    fight.tick([p]);
    for (const s of fight.state.slashes) if (s.age === 1) hands.push(s.hand);
  }
  assert.deepEqual(hands, [-1, 1, -1, 1, -1, 1]);
});

test("dodge protects against impact, consumes a charge and recharges", () => {
  const fight = new Encounter(), p = fox();
  until(fight, [p], "swing");
  run(fight, [p], fight.state.remaining - 1);
  fight.cast(p, "dodge", { x: 1, y: 0 });
  fight.tick([p]);
  assert.equal(p.hp, maxHP);
  assert.equal(p.charges, 1);
  run(fight, [p], 4 * tickRate);
  assert.equal(p.charges, 2);
});

test("daggers need range and aim, and each flurry hit checks distance again", () => {
  const fight = new Encounter(), p = fox("Briar", 0, -320);
  fight.cast(p, "bolt", aim(p));
  run(fight, [p], 6);
  p.y = -370;
  fight.cast(p, "bolt", { x: 0, y: 1 });
  run(fight, [p], 6);
  assert.equal(fight.state.hp, guardianHP);
  assert.equal(fight.contributors.size, 0);
  assert.equal(fight.state.bolts.length, 0);
  fight.cast(p, "burst", aim(p));
  fight.cast(p, "burst", aim(p));
  run(fight, [p], 5);
  assert.equal(fight.state.hp, guardianHP - 18);
  p.y = -320;
  run(fight, [p], 6);
  assert.equal(fight.state.hp, guardianHP - 18);
  assert.ok(fight.contributors.has("Briar"));
});

test("misses and cooldowns matter; both foxes break one stance and cancel the strike", () => {
  const fight = new Encounter(), a = fox(), b = fox("Briar", 15);
  const team = [a, b];
  fight.tick(team);
  fight.cast(a, "bolt", { x: 1, y: 0 });
  run(fight, team, 1);
  assert.equal(fight.state.hp, fight.state.maxHP);
  fight.cast(a, "burst", aim(a));
  fight.cast(a, "burst", aim(a));
  fight.cast(b, "burst", aim(b));
  run(fight, team, 4);
  assert.equal(fight.state.stance, maxStance - 50 - 14);
  run(fight, team, 7);
  assert.equal(fight.state.phase, "stagger");
  assert.deepEqual(fight.state.targets, []);
  const before = fight.state.hp;
  fight.cast(a, "bolt", aim(a));
  run(fight, team, 45);
  assert.equal(fight.state.hp, before - 18);
  assert.equal(a.hp, maxHP);
  assert.equal(b.hp, maxHP);
  run(fight, team, fight.state.remaining);
  assert.equal(fight.state.stance, fight.state.maxStance);
  assert.ok(fight.state.stance > maxStance);
});

test("duo scaling keeps damage, applies once per attempt and resets with an empty clearing", () => {
  const fight = new Encounter(), a = fox(), b = fox("Briar", 15, -260);
  const team = [a, b];
  fight.cast(a, "bolt", aim(a));
  run(fight, team, 10);
  assert.equal(fight.state.hp, guardianHP - 9);
  b.y = -360;
  fight.tick(team);
  const { hp, maxHP } = fight.state;
  assert.ok(maxHP > guardianHP);
  assert.equal(hp, maxHP - 9);
  fight.tick([a]);
  assert.equal(fight.state.hp, hp);
  fight.tick(team);
  assert.equal(fight.state.hp, hp);
  fight.tick([]);
  fight.tick([a]);
  assert.equal(fight.state.maxHP, guardianHP);
  assert.equal(fight.state.hp, guardianHP);
});

test("Rage begins at 40%, respects a stance break and stays active when more players join", () => {
  const fight = new Encounter(), p = fox("Briar", 0, -370);
  fight.state.hp = guardianHP * .4 + 5;
  fight.tick([p]);
  assert.equal(fight.state.rage, false);
  fight.state.stance = 3;
  fight.cast(p, "bolt", aim(p));
  fight.tick([p]);
  assert.equal(fight.state.hp, 96);
  assert.equal(fight.state.rage, true);
  assert.equal(fight.state.phase, "stagger");
  const team = [p, fox()];
  run(fight, team, 3 * tickRate);
  assert.equal(fight.state.hp, fight.state.maxHP * .4);
  assert.equal(fight.state.phase, "windup");
  assert.equal(fight.state.targets.length, 0);
  until(fight, team, "wave");
  fight.tick([]);
  assert.equal(fight.state.rage, false);
  assert.equal(fight.state.phase, "idle");
});

test("shockwave reaches near and far players once, sparing green lanes, dodges and protected allies", () => {
  const fight = new Encounter();
  const lane = fox("Lane", 0, -350), near = fox("Near", 40, -378), far = fox("Far", 120, -320);
  const dodge = fox("Dodge", -40, -378), shield = fox("Shield", -80, -338);
  const team = [lane, near, far, dodge, shield];
  fight.tick(team);
  fight.state.hp = fight.state.maxHP * .4;
  until(fight, team, "wave");
  assert.equal(team.every(p => p.hp === maxHP), true);
  shield.protection = 30;
  run(fight, team, 6);
  fight.cast(dodge, "dodge", { x: 1, y: -1 });
  run(fight, team, 5);
  assert.equal(near.hp, 60);
  assert.equal(far.hp, maxHP);
  until(fight, team, "recover");
  assert.deepEqual(team.map(p => p.hp), [100, 60, 60, 100, 100]);
});

test("Rage double slam locks a fresh mark for each swing, then charges another wave", () => {
  const fight = new Encounter(), p = fox("Ember", 0, -378);
  fight.state.hp = 96;
  until(fight, [p], "swing");
  assert.equal(fight.state.combo, 1);
  p.dx = 1;
  until(fight, [p], "impact");
  p.dx = 0;
  assert.equal(p.hp, maxHP);
  until(fight, [p], "swing");
  assert.equal(fight.state.combo, 2);
  assert.equal(fight.state.targets[0].x, p.x);
  until(fight, [p], "impact");
  assert.equal(p.hp, 66);
  until(fight, [p], "windup");
  assert.equal(fight.state.combo, 0);
});

test("only active fight time counts for group Rage vulnerability and a fresh battle starts without it", () => {
  const fight = new Encounter(), team = [fox("Briar"), fox()];
  run(fight, [], 110 * tickRate);
  fight.tick(team);
  fight.state.hp = fight.state.maxHP * .4;
  fight.tick(team);
  assert.equal(fight.state.vulnerability, 0);
  Object.assign(fight.state, { phase: "recover", remaining: 120 * tickRate });
  run(fight, team, 71 * tickRate - 3);
  assert.equal(fight.state.vulnerability, 0);
  fight.tick(team);
  assert.equal(fight.state.vulnerability, 10);
  run(fight, team, 45 * tickRate);
  assert.equal(fight.state.vulnerability, 200);
  fight.cast(team[0], "bolt", aim(team[0]));
  fight.tick(team);
  assert.equal(fight.hits[0].amount, 15);
  fight.tick([]);
  assert.equal(fight.state.vulnerability, 0);
});

test("a party can trigger cross-weapon and same-weapon combos; outsiders cannot consume marks", () => {
  for (const [weapon, label] of [["daggers", "Arcane Detonation"], ["magic", "Twin Nova"]]) {
    const fight = new Encounter(), a = fox(), b = fox("Briar"), visitor = fox("Moss");
    a.leader = b.leader = a.name;
    b.weapon = weapon;
    const team = [a, b, visitor];
    fight.tick(team);
    fight.cast(a, "burst", aim(a));
    fight.cast(visitor, "burst", aim(visitor));
    run(fight, team, 6);
    assert.ok(a.mark);
    assert.equal(fight.state.event, null);
    fight.cast(b, "burst", aim(b));
    run(fight, team, 6);
    assert.ok(fight.state.event.text.startsWith(label));
    assert.equal(a.mark, 0);
    assert.equal(fight.scores.get(a.name).combos, 1);
    assert.equal(fight.scores.get(b.name).combos, 1);
    assert.equal(visitor.spirit, 0);
    assert.equal(a.spirit, b.spirit);
  }
});

test("Flurry stacks Exposed; a teammate's basic attack consumes it for stance or damage", () => {
  for (const weapon of ["magic", "daggers"]) {
    const fight = new Encounter(), a = fox(), b = fox("Briar");
    a.leader = b.leader = b.name;
    a.weapon = weapon;
    fight.tick([a, b]);
    fight.cast(b, "burst", aim(b));
    run(fight, [a, b], 9);
    assert.equal(b.exposed, 3);
    const { hp, stance } = fight.state;
    fight.cast(a, "bolt", aim(a, fight.state.guardian));
    run(fight, [a, b], 5);
    assert.equal(b.exposed, 0);
    if (weapon === "magic") assert.equal(stance - fight.state.stance, 18);
    else assert.equal(hp - fight.state.hp, 11);
  }
});

test("Barrier earns support credit only for real mitigation; Shadow Step moves and empowers one attack", () => {
  const fight = new Encounter(), a = fox(), b = fox("Briar", 35);
  fight.tick([a, b]);
  fight.cast(a, "defend", aim(a));
  assert.equal(fight.contributors.size, 0);
  strike(fight, [a, b], b);
  assert.equal(b.hp, 83);
  assert.equal(fight.scores.get("Ember").saved, 17);
  assert.deepEqual([...fight.contributors], ["Ember"]);
  fight.cast(b, "defend", aim(b));
  assert.ok(b.y < fight.state.guardian.y);
  assert.ok(walkable(b, fight.state.guardian));
  strike(fight, [a, b], b);
  assert.equal(b.hp, 83);
  fight.cast(b, "bolt", aim(b, fight.state.guardian));
  fight.tick([a, b]);
  assert.equal(fight.hits[0].amount, 8);
  assert.equal(b.empowered, 0);
});

test("Perfect Dodge requires immediate danger and a full Spirit Link spends the shared meter once", () => {
  const fight = new Encounter(), a = fox(), b = fox("Briar", 20), outsider = fox("Oak", 90);
  const team = [a, b, outsider];
  a.leader = b.leader = a.name;
  fight.tick(team);
  Object.assign(fight.state, { phase: "swing", remaining: 4, targets: [{ x: a.x, y: a.y }] });
  a.spirit = b.spirit = 95;
  a.burst = 80;
  a.sets.Guardian = 6;
  fight.cast(outsider, "dodge", aim(outsider));
  fight.cast(a, "dodge", aim(a));
  assert.equal(outsider.perfect, 0);
  assert.ok(a.perfect && a.shield);
  assert.equal(a.burst, 50);
  assert.equal(b.spirit, 100);
  fight.cast(b, "link", aim(b));
  assert.equal(a.link, 240);
  assert.equal(outsider.link, 0);
  assert.equal(a.spirit + b.spirit, 0);
  a.hp = 70;
  run(fight, team, 30);
  assert.equal(a.hp, 75);
  assert.equal(a.burst, 0);
  assert.equal(fight.scores.get("Briar").healing, 5);
  a.hp = 50;
  a.protection = b.protection = 250;
  run(fight, team, 210);
  assert.equal(a.link, 0);
  assert.equal(a.hp, 85);
});

test("Root Prison blocks movement, gives the rescuer credit and purple impact splits between nearby players", () => {
  const fight = new Encounter(), a = fox(), b = fox("Briar", 35), outsider = fox("Sky", 110);
  const team = [a, b, outsider];
  a.leader = b.leader = a.name;
  fight.tick(team);
  Object.assign(fight.state, { phase: "prison", prey: a.name, remaining: 120 });
  a.root = 10;
  a.dx = 1;
  fight.cast(a, "dodge", aim(a));
  fight.cast(b, "burst", { x: -1, y: 0 });
  run(fight, team, 5);
  assert.equal(a.x, 0);
  assert.equal(a.root, 0);
  assert.equal(b.spirit, 10);
  assert.equal(fight.scores.get("Briar").freed, 1);
  assert.ok(fight.contributors.has("Briar"));
  Object.assign(fight.state, { phase: "share", prey: a.name, remaining: 1 });
  fight.tick(team);
  assert.deepEqual(team.map(p => p.hp), [55, 55, 100]);
});

test("Nightmare triggers Eclipse and each player gets one rescue per attempt", () => {
  const fight = new Encounter("Nightmare"), a = fox(), b = fox("Briar", 12);
  a.leader = b.leader = a.name;
  fight.tick([a, b]);
  fight.state.hp = fight.state.maxHP * .2;
  fight.tick([a, b]);
  assert.ok(fight.state.eclipse);
  a.hp = 0;
  b.reviving = { target: a.name, ticks: 59 };
  fight.tick([a, b]);
  assert.equal(a.hp, 35);
  assert.ok(a.rescueSpent);
  a.hp = 0;
  fight.tick([a, b]);
  assert.equal(a.y, checkpoint(a.name).y);
  Object.assign(b, checkpoint(b.name));
  fight.tick([a, b]);
  assert.equal(a.rescueSpent, false);
  assert.equal(fight.state.eclipse, false);
  assert.equal(fight.state.difficulty, "Nightmare");
});

test("six Whisperwood pieces improve Burst, shorten cooldown and trigger an extra hit", () => {
  const fight = new Encounter(), a = fox();
  a.sets.Whisperwood = 6;
  fight.cast(a, "burst", aim(a));
  assert.equal(a.burst, 77);
  for (let i = 0; !fight.hits.length && i < 10; i++) fight.tick([a]);
  assert.deepEqual(fight.hits.map(hit => hit.amount), [24, 12]);
  assert.equal(fight.scores.get(a.name).damage, 36);
});

test("mixed groups of 2-10 active players can defeat both phases in 75-100 seconds", t => {
  let roll = 0;
  const results = [];
  t.mock.method(Math, "random", () => roll++ % 2 ? .8 : .2);
  for (const grouped of [false, true]) for (let size = 2; size <= 10; size++) for (const { delay, burst, missEvery } of [
    { delay: 0, burst: 90, missEvery: 0 },
    { delay: 2, burst: 105, missEvery: 10 }
  ]) {
    const fight = new Encounter();
    const team = Array.from({ length: size }, (_, i) => {
      const p = fox(`Scout ${i}`, i % 2 ? 30 : -30, -374);
      if (i % 2) p.weapon = "daggers";
      if (grouped && !(i === size - 1 && i % 4 === 0)) p.leader = `Scout ${i - i % 4}`;
      return p;
    });
    let ticks = 0, impacts = 0, waves = 0, doubles = 0;
    while (ticks < 120 * tickRate && fight.state.phase !== "rest") {
      const { phase, targets, guardian, remaining } = fight.state;
      for (const p of team) {
        const direction = p.x > guardian.x ? -1 : 1;
        p.dx = 0;
        if (phase === "swing") {
          if (distance(targets[0], p) < 29) p.dx = targets[0].x > guardian.x ? -1 : 1;
        } else if (phase === "warning" || phase === "share") {
          if (phase === "share" && p.weapon === "magic" && remaining === 15) fight.cast(p, "defend", aim(p, guardian));
          if (remaining === 3) fight.cast(p, "dodge", { x: direction, y: 0 });
        } else if (phase === "wave" && !safeLane(guardian, p)) {
          const gap = distance(p, guardian) - waveRadius(remaining);
          if (gap > 0 && gap < 22) fight.cast(p, "dodge", { x: direction, y: 0 });
        } else if (Math.abs(p.x - guardian.x) > 34) {
          p.dx = direction;
        }
        const bolt = weapons[p.weapon].interval + delay;
        if (p.spirit === 100) fight.cast(p, "link", aim(p, guardian));
        if (ticks % bolt === 0) {
          const miss = missEvery && (ticks / bolt + 1) % missEvery === 0;
          fight.cast(p, "bolt", miss ? { x: 0, y: 1 } : aim(p, guardian));
        }
        if (ticks % burst === 0) fight.cast(p, "burst", aim(p, guardian));
      }
      fight.tick(team);
      if (phase === "swing" && fight.state.phase === "impact") impacts++;
      if (phase === "windup" && fight.state.phase === "wave") waves++;
      if (phase === "impact" && fight.state.combo === 2 && fight.state.phase === "swing") doubles++;
      ticks++;
    }
    assert.equal(fight.state.phase, "rest", `${size} players, grouped ${grouped}, delay ${delay}: ${fight.state.hp} HP left`);
    results.push({ size, grouped, delay, seconds: ticks / tickRate, waves, doubles });
    assert.ok(impacts > 0, "continuous casts must not prevent every strike");
    assert.equal(fight.contributors.size, size);
  }
  for (const { size, grouped, delay, seconds, waves, doubles } of results) {
    t.diagnostic(`${size} players, grouped ${grouped}, delay ${delay}: ${seconds.toFixed(1)}s, ${waves} waves, ${doubles} doubles`);
  }
  assert.ok(results.every(r => r.seconds >= 75 && r.seconds <= 100));
  assert.ok(results.every(r => r.waves > 0 && r.doubles > 0));
});

test("the Guardian scales to ten, locks difficulty, and keeps damage when more foxes arrive", () => {
  const fight = new Encounter();
  const team = Array.from({ length: 10 }, (_, i) => fox(`Scout ${i}`, i * 4 - 20));
  fight.tick(team.slice(0, 3));
  assert.equal(fight.state.maxHP, 12150);
  assert.equal(fight.state.stance, 120);
  for (const p of team.slice(0, 3)) fight.cast(p, "burst", aim(p));
  until(fight, team.slice(0, 3), "stagger");
  const damage = fight.state.maxHP - fight.state.hp;
  run(fight, team, 3 * tickRate - 1);
  assert.equal(fight.state.phase, "stagger");
  fight.tick(team);
  assert.notEqual(fight.state.phase, "stagger");
  assert.equal(fight.state.maxHP, 40500);
  assert.equal(fight.state.hp, 40500 - damage);
  assert.equal(fight.state.maxStance, 1600);
  fight.tick(team.slice(0, 2));
  assert.equal(fight.state.groupSize, 10);
  fight.tick([]);
  assert.equal(fight.state.maxHP, guardianHP);
});

test("a knockout returns to Mossprout; the shared encounter resets only after the last player leaves", () => {
  const fight = new Encounter(), a = fox(), b = fox("Briar");
  a.hp = 20;
  fight.tick([a, b]);
  fight.cast(b, "bolt", aim(b));
  until(fight, [a, b], "impact");
  assert.equal(a.hp, maxHP);
  assert.equal(a.y, checkpoint(a.name).y);
  assert.equal(b.hp, 66);
  assert.equal(fight.state.hp, fight.state.maxHP - 5);
  fight.tick([a]);
  assert.equal(fight.state.phase, "idle");
  assert.equal(fight.state.hp, guardianHP);
});

test("a solo win grants exactly 15 seconds of peace, even if the clearing empties", () => {
  const fight = new Encounter(), p = fox();
  for (let i = 0; i < 500 && fight.state.phase !== "rest"; i++) {
    fight.cast(p, "bolt", aim(p, fight.state.guardian));
    fight.cast(p, "burst", aim(p, fight.state.guardian));
    if (["swing", "warning"].includes(fight.state.phase) && fight.state.remaining === 3) fight.cast(p, "dodge", { x: p.x > 0 ? -1 : 1, y: 0 });
    fight.tick([p]);
  }
  assert.equal(fight.state.phase, "rest");
  assert.equal(fight.state.hp, 0);
  run(fight, [], 15 * tickRate - 1);
  assert.equal(fight.state.phase, "rest");
  fight.tick([p]);
  assert.equal(fight.state.hp, guardianHP);
  fight.tick([p]);
  assert.ok(["chase", "swing"].includes(fight.state.phase));
});
