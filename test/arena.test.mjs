import test from "node:test";
import assert from "node:assert/strict";
import { Encounter, fighter } from "../dist/encounter.js";
import { createArena } from "../dist/arena.js";
import { incompatible, mutations } from "../dist/balance/arena.js";

function setup(difficulty = "Normal") {
  const fight = new Encounter(difficulty);
  const fox = fighter({ name: "Ember", map: "forest", x: 0, y: -360, dx: 0, dy: 0 });
  const run = (ticks = 1) => {
    for (let i = 0; i < ticks; i++) fight.tick([fox]);
  };
  run();
  Object.assign(fight.state, { phase: "recover", remaining: 600 });
  return { fight, fox, run, arena: fight.state.arena };
}

test("moving through the clearing and aiming basic attacks no longer activate scenery", () => {
  const { fight, fox, run } = setup();
  fox.hp = 40;
  Object.assign(fox, { x: 175, y: -395 });
  run();
  Object.assign(fox, { x: -170, y: -390 });
  run();
  assert.equal(fox.hp, 40);
  assert.equal(fox.shield, 0);
  for (const target of [{ x: -105, y: -515 }, { x: 110, y: -490 }]) {
    Object.assign(fox, { x: target.x, y: -440 });
    fight.cast(fox, "bolt", { x: 0, y: target.y - fox.y + 16 });
    assert.equal(fight.state.bolts.length, 1);
    run(32);
  }
});

test("the Guardian keeps chasing through the former pillar location", () => {
  const { fight, fox, run } = setup();
  fox.y = -625;
  Object.assign(fight.state, { phase: "chase", remaining: 90, guardian: { x: 0, y: -524 } });
  run();
  assert.equal(fight.state.phase, "chase");
  assert.ok(fight.state.guardian.y < -524);
});

test("Normal stays clean and Nightmare draws distinct compatible modifiers", () => {
  assert.deepEqual(createArena("Normal", false).modifiers, []);
  for (let i = 0; i < 100; i++) {
    const { modifiers } = createArena("Nightmare", false);
    assert.equal(new Set(modifiers).size, 2);
    assert.ok(!incompatible.some(pair => pair.every(m => modifiers.includes(m))));
  }
});

test("Spectral echoes and Blazing ground resolve after warnings, with time to escape", () => {
  for (const kind of ["Spectral", "Blazing"]) for (const flee of [false, true]) {
    const { fight, fox, run, arena } = setup("Hard");
    arena.modifiers = [kind];
    Object.assign(fight.state, { phase: "swing", remaining: 1, targets: [{ x: fox.x, y: fox.y }] });
    run();
    const hp = fox.hp;
    assert.equal(arena.hazards[0].kind, kind);
    if (flee) fox.x = 100;
    Object.assign(fight.state, { phase: "recover", remaining: 300 });
    run(mutations[kind].warning - 1);
    assert.equal(fox.hp, hp);
    run();
    assert.equal(fox.hp < hp, !flee);
  }
});

test("periodic hazards telegraph lightning, breakable vines, ice momentum and moving safety", () => {
  for (const kind of ["Stormbound", "Overgrown", "Frozen", "Moonlit"]) {
    const { fight, fox, run, arena } = setup("Hard");
    arena.modifiers = [kind];
    run(209);
    assert.equal(arena.hazards[0].kind, kind);
    const start = arena.hazards[0].x;
    run(mutations[kind].warning - 2);
    assert.equal(fox.hp, 100);
    assert.equal(fox.root, 0);
    if (kind === "Moonlit") assert.ok(arena.hazards[0].x > start);
    run();
    if (kind === "Stormbound") assert.equal(fox.hp, 72);
    if (kind === "Moonlit") assert.equal(fox.hp, 100);
    if (kind === "Overgrown") {
      assert.equal(fox.root, 8);
      fight.cast(fox, "bolt", { x: 0, y: -1 });
      assert.equal(fox.root, 0);
    }
    if (kind === "Frozen") {
      fox.dx = 1;
      run(5);
      fox.dx = 0;
      const x = fox.x;
      run();
      assert.ok(fox.x > x);
    }
  }
});
