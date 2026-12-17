import test from "node:test";
import assert from "node:assert/strict";
import { craft, newProfile, readProgress, reward, rolls as openRolls, setCounts, settle, stats } from "../dist/rewards.js";
import { Encounter, fighter, respawn } from "../dist/encounter.js";

function start() {
  return { profiles: { Ember: newProfile("Ember"), Briar: newProfile("Briar") }, roll: null };
}

test("older saves keep equipment and gain the two different starting styles", () => {
  const progress = start();
  const { Ember, Briar } = progress.profiles;
  delete Ember.weapon;
  delete Briar.weapon;
  delete Briar.origin;
  delete Briar.species;
  delete Ember.origin;
  delete Ember.species;
  Ember.appearance = "Rabbit";
  Briar.bag.push({ id: "gem", slot: "focus", name: "Wispheart Focus", rarity: "Rare", power: 3, health: 0, stance: 0 });
  Briar.equipped.focus = "gem";
  const saved = readProgress(JSON.stringify(progress));
  assert.equal(saved.profiles.Ember.weapon, "magic");
  assert.equal(saved.profiles.Briar.weapon, "daggers");
  assert.equal(saved.profiles.Briar.origin, "Animal Folk");
  assert.equal(saved.profiles.Briar.species, "Fox");
  assert.equal(saved.profiles.Ember.origin, "Animal Folk");
  assert.equal(saved.profiles.Ember.species, "Rabbit");
  assert.equal(stats(saved.profiles.Briar).power, 4);
});

test("every Guardian drop gains a strictly larger bonus at each rarity, including gloves and rings", t => {
  const progress = start();
  const rolls = [];
  t.mock.method(Math, "random", () => rolls.shift());
  const names = new Set();
  for (let index = 0; index < 9; index++) {
    let previous = 0;
    const rarities = [];
    for (const chance of [.1, .6, .9, .99]) {
      rolls.push(chance, (index + .5) / 9, .5, .5, .5);
      reward(progress, new Set(["Ember"]), 0);
      const item = progress.profiles.Ember.bag.at(-1);
      names.add(item.name);
      rarities.push(item.rarity);
      const bonus = item.power + item.health + item.stance;
      assert.ok(bonus > previous, `${item.rarity} ${item.name} failed to improve`);
      previous = bonus;
    }
    assert.deepEqual(rarities, ["Common", "Rare", "Epic", "Legendary"]);
  }
  assert.equal(names.size, 9);
});

test("old gear and pending drops get rarity minimums without reducing a higher bonus", () => {
  const progress = start();
  const profile = progress.profiles.Ember;
  const base = { slot: "gloves", name: "Briar Grips", power: 1, stance: 0, health: 0 };
  profile.bag.push({ ...base, id: "old", rarity: "Epic" }, { ...base, id: "strong", rarity: "Legendary", power: 7 });
  profile.equipped.gloves = "old";
  progress.roll = { item: { ...base, id: "pending", rarity: "Rare" }, votes: {}, expires: 12000 };
  const saved = readProgress(JSON.stringify(progress));
  assert.equal(stats(saved.profiles.Ember).power, 3);
  assert.equal(saved.profiles.Ember.bag[1].power, 7);
  assert.equal(saved.roll.item.power, 2);
});

test("different gear slots stack but a replaced item no longer contributes", () => {
  const progress = start(), p = progress.profiles.Ember;
  for (const [slot, health] of [["head", 8], ["chest", 12], ["head", 16], ["cape", 4]]) {
    const id = String(p.bag.length);
    p.bag.push({ id, slot, name: slot, rarity: "Common", power: 0, health, stance: 0 });
    p.equipped[slot] = id;
  }
  const restored = readProgress(JSON.stringify(progress)).profiles.Ember;
  assert.equal(setCounts(restored).Guardian, 3);
  assert.equal(stats(restored).maxHP, 132 + 30);
});

test("only the solo contributor gets both drops and levels on the second win", t => {
  t.mock.method(Math, "random", () => .5);
  const progress = start();
  const alone = new Set(["Briar"]);
  reward(progress, alone, 0);
  assert.equal(progress.profiles.Briar.level, 1);
  reward(progress, alone, 1000);
  const p = progress.profiles.Briar;
  assert.equal(progress.roll, null);
  assert.equal(p.bag.length, 2);
  assert.equal(p.level, 2);
  assert.equal(p.xp, 0);
  assert.equal(stats(p).maxHP, 105);
  assert.deepEqual(progress.profiles.Ember, newProfile("Ember"));
});

test("ties reroll, a timed out pair gets one random winner, and a settled roll cannot pay twice", t => {
  t.mock.method(Math, "random", () => .5);
  const progress = start();
  for (const votes of [{ Ember: "Need", Briar: "Need" }, { Ember: "Pass" }]) {
    reward(progress, new Set(["Briar", "Ember"]), 100);
    progress.roll.votes = votes;
    const end = progress.roll.expires;
    if (!votes.Briar) assert.equal(settle(progress, end - 1), undefined);
    const rolls = [32, 32, 94, 51];
    const result = settle(progress, end, () => rolls.shift());
    assert.match(result.summary, /Briar won/);
    assert.deepEqual(result.rounds, [
      { name: "Briar", value: 32, round: 1 }, { name: "Ember", value: 32, round: 1 },
      { name: "Briar", value: 94, round: 2 }, { name: "Ember", value: 51, round: 2 }
    ]);
    assert.equal(result.winner, "Briar");
    assert.equal(result.priority, votes.Briar ? "Need" : null);
    assert.equal(settle(progress, end), undefined);
  }
  assert.equal(progress.profiles.Briar.bag.length, 2);
  assert.equal(progress.profiles.Ember.bag.length, 0);
});

test("a persisted group roll pays XP to contributors only and awards exactly one drop among tied Need voters", t => {
  t.mock.method(Math, "random", () => .5);
  const names = Array.from({ length: 10 }, (_, i) => `Fox ${i}`);
  const progress = { profiles: Object.fromEntries(names.map(name => [name, newProfile(name)])), roll: null };
  reward(progress, new Set(names.slice(1)), 100);
  const saved = readProgress(JSON.stringify({ ...progress, version: 2 }), {});
  assert.deepEqual(saved.roll.eligible, names.slice(1));
  assert.deepEqual(Object.values(saved.profiles).map(p => p.xp), [0, ...Array(9).fill(50)]);
  for (const name of names.slice(1)) saved.roll.votes[name] = "Greed";
  for (const name of names.slice(3, 6)) saved.roll.votes[name] = "Need";
  const rolls = [75, 75, 12, 60, 65];
  const result = settle(saved, 200, () => rolls.shift());
  assert.match(result.summary, /Fox 4 won/);
  assert.equal(result.votes.find(v => v.name === "Fox 1").choice, "Greed");
  assert.equal(result.rounds.some(r => r.name === "Fox 1"), false);
  assert.equal(result.rounds.filter(r => r.round === 2).length, 2);
  assert.deepEqual(Object.values(saved.profiles).flatMap(p => p.bag), [saved.profiles["Fox 4"].bag[0]]);
});

test("personal loot, halo and currencies persist independently of concurrent private rolls", t => {
  t.mock.method(Math, "random", () => .01);
  const progress = start();
  progress.profiles.Fern = newProfile("Fern");
  progress.profiles.Moss = newProfile("Moss");
  reward(progress, new Set(["Ember", "Briar"]), 0);
  reward(progress, new Set(["Fern", "Moss"]), 250, "Nightmare");
  const saved = readProgress(JSON.stringify({ ...progress, version: 2 }), {});
  const [normal, nightmare] = openRolls(saved);
  assert.equal(saved.profiles.Ember.gold, 120);
  assert.equal(saved.profiles.Fern.essence, 15);
  assert.ok(saved.profiles.Fern.halo);
  assert.equal(saved.profiles.Ember.crown, false);
  assert.equal(saved.profiles.Fern.crown, true);
  assert.equal(saved.profiles.Fern.bag[0].rarity, "Epic");
  nightmare.votes = { Fern: "Need", Moss: "Pass" };
  settle(saved, 300, () => 95, nightmare);
  assert.equal(saved.profiles.Fern.bag.length, 2);
  assert.equal(saved.roll, normal);
  assert.equal(settle(saved, 400, () => 95, nightmare), undefined);
  normal.votes = { Ember: "Pass", Briar: "Greed" };
  settle(saved, 500);
  assert.equal(saved.profiles.Briar.bag.length, 2);
  assert.equal(saved.profiles.Ember.bag.length, 1);
});

test("enhancement spends essence once per rank; equipped or already salvaged items cannot be dismantled", () => {
  const p = newProfile("Ember");
  const item = { id: "oak", name: "Oakheart Charm", slot: "charm", rarity: "Legendary",
    set: "Guardian", rank: 0, power: 0, stance: 0, health: 80 };
  p.bag.push(item);
  p.equipped.charm = item.id;
  assert.match(craft(p, item, "enhance"), /Not enough/);
  p.essence = 75;
  for (let i = 0; i < 5; i++) assert.equal(craft(p, item, "enhance"), undefined);
  assert.equal(stats(p).maxHP, 200);
  assert.equal(p.essence, 0);
  assert.match(craft(p, item, "enhance"), /maximum/);
  assert.match(craft(p, item, "salvage"), /Unequip/);
  delete p.equipped.charm;
  craft(p, item, "salvage");
  assert.match(craft(p, item, "salvage"), /not found/);
  assert.equal(p.essence, 20);
  assert.equal(p.bag.length, 0);
});

test("power and stance bonuses affect real hits and are retained on knockout", () => {
  const fight = new Encounter();
  const p = fighter({ map: "forest", name: "Ember", x: 0, y: -361, dx: 0, dy: 0 }, { power: 3, stance: 6, maxHP: 120 });
  fight.tick([p]);
  fight.cast(p, "bolt", { x: 0, y: -1 });
  for (let i = 0; i < 10; i++) fight.tick([p]);
  assert.equal(fight.state.hp, 228);
  assert.equal(fight.state.stance, 68);
  p.hp = 1;
  for (let i = 0; i < 40; i++) fight.tick([p]);
  assert.equal(p.defeated, true);
  respawn(p);
  assert.equal(p.hp, 120);
  assert.equal(p.stats.power, 3);
  assert.equal(fight.contributors.size, 0);
});
