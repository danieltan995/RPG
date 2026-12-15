import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { randomBytes, scryptSync } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import WebSocket from "ws";
import { openAccounts } from "../dist/accounts.js";
import { startTown } from "../dist/server.js";
import { newProfile } from "../dist/rewards.js";
import { cloaks, spawn, step, river, bridgeY, walkable, checkpoint, inClearing } from "../dist/world.js";

test("walking diagonally isn't faster and river crossing requires the bridge", () => {
  const straight = { ...spawn.Ember, dx: 1, dy: 0 };
  const diagonal = { ...spawn.Ember, dx: 1, dy: 1 };
  step(straight);
  step(diagonal);
  assert.ok(Math.abs(straight.x - Math.hypot(diagonal.x, diagonal.y - spawn.Ember.y)) < 1e-6);
  assert.equal(walkable({ map: "town", x: river(90), y: 90 }), false);
  assert.equal(walkable({ map: "town", x: river(bridgeY), y: bridgeY }), true);
});

test("travel only through marked exits, arriving safely clear of the reverse trigger", () => {
  const p = { map: "town", x: 64, y: -227, dx: 0, dy: -1 };
  step(p);
  assert.equal(p.map, "town");
  p.x = 0;
  step(p);
  assert.equal(p.map, "forest");
  assert.ok(walkable(p) && !inClearing(p));
  assert.equal(p.dy, 0);
  p.dy = 1;
  for (let i = 0; i < 30; i++) step(p);
  assert.equal(p.map, "town");
  assert.ok(walkable(p));
  assert.equal(p.dy, 0);
});

function waitFor(socket, match) {
  return new Promise(resolve => {
    function read(data) {
      const packet = JSON.parse(data);
      if (match(packet)) {
        socket.off("message", read);
        resolve(packet);
      }
    }
    socket.on("message", read);
  });
}

function connect(town, name) {
  const port = town.server.address().port;
  const socket = new WebSocket(`ws://127.0.0.1:${port}/`, { origin: `http://127.0.0.1:${port}` });
  if (name) socket.once("open", () => socket.send(JSON.stringify({ type: "join", name })));
  return socket;
}

test("the picker reserves only the chosen fox and updates as seats are released", { timeout: 5000 }, async t => {
  const dir = mkdtempSync(join(tmpdir(), "evervale-"));
  const town = startTown(0, dir);
  t.after(() => {
    town.stop();
    rmSync(dir, { recursive: true });
  });
  await once(town.server, "listening");
  const lobby = connect(town);
  const roster = () => waitFor(lobby, p => p.type === "roster");
  const initial = await roster();
  assert.deepEqual(initial.characters.map(c => c.inUse), [false, false]);
  const rejected = waitFor(lobby, p => p.type === "error");
  lobby.send(JSON.stringify({ type: "move", dx: 1, dy: 0 }));
  await rejected;
  const busy = waitFor(lobby, p => p.characters?.some(c => c.name === "Briar" && c.inUse));
  const first = connect(town, "Briar");
  assert.equal((await waitFor(first, p => p.type === "welcome")).name, "Briar");
  assert.deepEqual((await busy).characters.map(c => c.inUse), [false, true]);
  const taken = waitFor(lobby, p => p.type === "error");
  lobby.send(JSON.stringify({ type: "join", name: "Briar" }));
  assert.match((await taken).text, /in use/);
  const free = roster();
  first.close();
  assert.deepEqual((await free).characters, initial.characters);
  const welcome = waitFor(lobby, p => p.type === "welcome");
  lobby.send(JSON.stringify({ type: "join", name: "Briar" }));
  assert.equal((await welcome).name, "Briar");
});

test("hosted mode requires an HTTPS origin, exposes probes and opens only the account lobby", { timeout: 5000 }, async t => {
  const dir = mkdtempSync(join(tmpdir(), "evervale-"));
  const host = "127.0.0.1", origin = "https://evervale.example";
  t.after(() => rmSync(dir, { recursive: true }));
  for (const invalid of ["", "http://evervale.example", `${origin}/game`]) {
    assert.throws(() => startTown(0, dir, { host, origin: invalid }), /HTTPS origin/);
  }
  const town = startTown(0, dir, { host, origin });
  t.after(() => town.stop());
  await once(town.server, "listening");
  const address = `${host}:${town.server.address().port}`;
  for (const path of ["/healthz", "/readyz", "/"]) {
    const response = await fetch(`http://${address}${path}`);
    assert.equal(response.status, 200);
    await response.text();
  }
  const socket = new WebSocket(`ws://${address}/`, { origin });
  assert.deepEqual(await waitFor(socket, () => true), { type: "account" });
  const rejected = new WebSocket(`ws://${address}/`, { origin: "https://other.example" });
  const [error] = await once(rejected, "error");
  assert.match(error.message, /Unexpected server response: 401/);
});

test("open registration checks 5–15 characters, style and concurrent nickname claims", async t => {
  const dir = mkdtempSync(join(tmpdir(), "evervale-"));
  t.after(() => rmSync(dir, { recursive: true }));
  const { authenticate } = openAccounts(dir);
  const request = { type: "register", username: "Star Fox", password: randomBytes(12).toString("hex").slice(0, 15), cloak: "Gold", weapon: "magic" };
  for (const invalid of [{ password: "abcd" }, { password: request.password + "!" }, { username: "   " },
    { weapon: "unknown" }, { cloak: "unknown" }]) {
    assert.ok((await authenticate({ ...request, ...invalid })).error);
  }
  const results = await Promise.all([authenticate(request), authenticate({ ...request, username: " star  FOX " })]);
  assert.equal(results.filter(result => result.name).length, 1);
  assert.equal(results.filter(result => result.error?.includes("taken")).length, 1);
  const stored = readFileSync(join(dir, "accounts.json"), "utf8");
  assert.ok(!stored.includes(request.password));
});

function act(socket, message) {
  const reply = waitFor(socket, () => true);
  socket.send(JSON.stringify(message));
  return reply;
}

test("existing invitation-era players keep long passwords, ownership, position and gear", { timeout: 15000 }, async t => {
  const dir = mkdtempSync(join(tmpdir(), "evervale-"));
  const folder = join(dir, "accounts");
  mkdirSync(folder);
  const salt = randomBytes(16), password = randomBytes(18).toString("hex");
  const hash = scryptSync(password, salt, 32, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 });
  writeFileSync(join(folder, "accounts.json"), JSON.stringify({
    Briar: { username: "trailrunner", hash: hash.toString("hex"), salt: salt.toString("hex") }
  }));
  writeFileSync(join(folder, "town.json"), JSON.stringify({ ...spawn, Briar: checkpoint("Briar") }));
  const old = { ...newProfile("Briar"), level: 4, weapon: "magic" };
  delete old.cloak;
  old.bag.push({ id: "gem", slot: "focus", name: "Focus", rarity: "Rare", power: 3, health: 0, stance: 0 });
  old.equipped.focus = "gem";
  writeFileSync(join(folder, "progress.json"), JSON.stringify({ profiles: { Ember: newProfile("Ember"), Briar: old }, roll: null }));
  const town = startTown(0, dir, "accounts");
  t.after(() => { town.stop(); rmSync(dir, { recursive: true }); });
  await once(town.server, "listening");
  const socket = connect(town);
  await waitFor(socket, p => p.type === "account");
  const state = waitFor(socket, p => p.type === "state");
  const welcome = await act(socket, { type: "login", username: "TrailRunner", password });
  assert.equal(welcome.name, "trailrunner");
  const [fox] = (await state).players;
  assert.equal(fox.map, "forest");
  assert.equal(fox.cloak, "Violet");
  assert.equal(fox.stats.power, 3);
  assert.equal(fox.weapon, "magic");
});

test("account mode admits ten simultaneous players, saves an eleventh registration and reuses free spots", { timeout: 40000 }, async t => {
  const dir = mkdtempSync(join(tmpdir(), "evervale-"));
  const town = startTown(0, dir, "accounts");
  t.after(() => { town.stop(); rmSync(dir, { recursive: true }); });
  await once(town.server, "listening");
  const sockets = await Promise.all(Array.from({ length: 11 }, async () => {
    const socket = connect(town);
    await waitFor(socket, p => p.type === "account");
    return socket;
  }));
  const request = i => ({ type: "register", username: `Player ${i}`, password: "abc45",
    weapon: i % 2 ? "daggers" : "magic", cloak: Object.keys(cloaks)[i % 10] });
  const full = waitFor(sockets[0], p => p.players?.length === 10);
  const replies = await Promise.all(sockets.slice(0, 10).map((socket, i) => act(socket, request(i))));
  assert.ok(replies.every((p, i) => p.name === request(i).username));
  const { players } = await full;
  assert.equal(new Set(players.map(p => p.cloak)).size, 10);
  assert.ok(players.every(p => walkable(p)));
  const chat = waitFor(sockets[9], p => p.type === "chat");
  sockets[2].send(JSON.stringify({ type: "chat", text: "Ready!" }));
  assert.equal((await chat).name, "Player 2");
  assert.deepEqual(await act(sockets[10], request(10)), { type: "full", registered: true });
  const left = waitFor(sockets[0], p => p.players?.length === 9);
  sockets[5].close();
  await left;
  assert.equal((await act(sockets[10], { ...request(10), type: "login" })).name, "Player 10");
});

test("private accounts get fresh, independent foxes and retain ownership and progress after restart", { timeout: 20000 }, async t => {
  const dir = mkdtempSync(join(tmpdir(), "evervale-"));
  const localTown = JSON.stringify({ ...spawn, Ember: checkpoint("Ember") });
  const localProgress = JSON.stringify({ profiles: {
    Ember: { ...newProfile("Ember"), level: 4 }, Briar: newProfile("Briar")
  }, roll: null });
  writeFileSync(join(dir, "town.json"), localTown);
  writeFileSync(join(dir, "progress.json"), localProgress);
  let town = startTown(0, dir, "accounts");
  t.after(() => {
    town.stop();
    rmSync(dir, { recursive: true });
  });
  await once(town.server, "listening");
  async function lobby() {
    const socket = connect(town);
    assert.deepEqual(await waitFor(socket, () => true), { type: "account" });
    return socket;
  }
  const first = await lobby(), second = await lobby();
  const login = { type: "login", username: "Scout", password: randomBytes(5).toString("hex") };
  const register = { ...login, type: "register", cloak: "Ocean", weapon: "magic", name: "Briar" };
  assert.equal((await act(first, { type: "join", name: "Ember" })).type, "error");
  const progress = waitFor(first, p => p.type === "progress");
  const state = waitFor(first, p => p.type === "state");
  assert.deepEqual(await act(first, register), { type: "welcome", name: "Scout" });
  assert.deepEqual((await progress).profile, newProfile("Scout", "Ocean"));
  assert.equal((await state).players[0].map, "town");
  assert.equal((await act(second, register)).type, "error");
  assert.match((await act(second, login)).text, /already in use/);
  const other = { ...register, cloak: "Frost", weapon: "daggers", username: "scout" };
  assert.match((await act(second, other)).text, /nickname is taken/);
  const together = waitFor(first, p => p.players?.length === 2);
  assert.deepEqual(await act(second, { ...other, username: "Ranger" }), { type: "welcome", name: "Ranger" });
  assert.deepEqual((await together).players.map(p => [p.name, p.cloak, p.weapon]), [["Scout", "Ocean", "magic"], ["Ranger", "Frost", "daggers"]]);
  const switched = waitFor(first, p => p.profile?.weapon === "daggers");
  first.send(JSON.stringify({ type: "weapon", weapon: "daggers" }));
  await switched;
  const closed = once(town.server, "close");
  town.stop();
  await closed;
  assert.equal(readFileSync(join(dir, "town.json"), "utf8"), localTown);
  assert.equal(readFileSync(join(dir, "progress.json"), "utf8"), localProgress);
  town = startTown(0, dir, "accounts");
  await once(town.server, "listening");
  const returning = await lobby();
  assert.equal((await act(returning, { ...login, password: login.password + "!" })).type, "error");
  const saved = waitFor(returning, p => p.type === "progress");
  assert.deepEqual(await act(returning, { ...login, username: "SCOUT", name: "Briar" }), { type: "welcome", name: "Scout" });
  assert.deepEqual((await saved).profile, newProfile("Scout", "Ocean", "daggers"));
});

test("both sockets see the moving Guardian stagger and save at the safe trail", { timeout: 5000 }, async t => {
  const dir = mkdtempSync(join(tmpdir(), "evervale-"));
  const file = join(dir, "town.json");
  writeFileSync(file, JSON.stringify({ Ember: checkpoint("Ember"), Briar: checkpoint("Briar") }));
  const town = startTown(0, dir);
  t.after(() => {
    town.stop();
    rmSync(dir, { recursive: true });
  });
  await once(town.server, "listening");
  const team = [connect(town, "Ember"), connect(town, "Briar")];
  await Promise.all(team.map(socket => waitFor(socket, p => p.type === "welcome")));
  const entered = waitFor(team[0], p => p.encounter?.phase === "swing" && p.players.every(inClearing));
  for (const socket of team) socket.send(JSON.stringify({ type: "move", dx: 0, dy: -1 }));
  const swing = await entered;
  const interrupted = team.map(socket => waitFor(socket, p => p.encounter?.phase === "stagger"));
  for (const socket of team) {
    socket.send(JSON.stringify({ type: "move", dx: 0, dy: 0 }));
    socket.send(JSON.stringify({ type: "cast", skill: "burst", x: 0, y: -1 }));
  }
  const [a, b] = await Promise.all(interrupted);
  assert.deepEqual(a.encounter, b.encounter);
  const ember = a.players.find(p => p.name === "Ember");
  assert.equal(ember.casting.strong, true);
  assert.deepEqual(ember.casting, b.players.find(p => p.name === "Ember").casting);
  assert.deepEqual(a.encounter.guardian, swing.encounter.guardian);
  assert.equal(a.encounter.stance, 0);
  assert.equal(a.encounter.targets.length, 0);
  const rejected = waitFor(team[1], p => p.type === "error");
  team[1].send(JSON.stringify({ type: "weapon", weapon: "magic" }));
  assert.match((await rejected).text, /outside combat/);
  const closed = once(town.server, "close");
  town.stop();
  await closed;
  assert.deepEqual(JSON.parse(readFileSync(file, "utf8")), { Ember: checkpoint("Ember"), Briar: checkpoint("Briar") });
});

test("distinct seats share movement and chat; map and coordinates survive a restart", { timeout: 8000 }, async t => {
  const dir = mkdtempSync(join(tmpdir(), "evervale-"));
  let town = startTown(0, dir);
  t.after(() => {
    town.stop();
    rmSync(dir, { recursive: true });
  });
  const welcome = socket => waitFor(socket, p => p.type === "welcome");
  await once(town.server, "listening");
  const first = connect(town, "Ember");
  assert.equal((await welcome(first)).name, "Ember");
  const switched = waitFor(first, p => p.profile?.weapon === "daggers");
  first.send(JSON.stringify({ type: "weapon", weapon: "daggers" }));
  await switched;
  const second = connect(town, "Briar");
  assert.equal((await welcome(second)).name, "Briar");
  const full = await waitFor(connect(town), p => p.type === "roster");
  assert.ok(full.characters.every(c => c.inUse));
  const moved = waitFor(second, p => p.type === "state" && p.players[0].x > 5);
  first.send(JSON.stringify({ type: "move", dx: 1, dy: 0 }));
  await moved;
  const stopped = waitFor(second, p => p.type === "state" && p.players[0].dx === 0);
  first.send(JSON.stringify({ type: "move", dx: 0, dy: 0 }));
  const position = (await stopped).players[0].x;
  const received = waitFor(first, p => p.type === "chat");
  second.send(JSON.stringify({ type: "chat", text: "Hi!", name: "Ember" }));
  assert.deepEqual(await received, { type: "chat", text: "Hi!", name: "Briar" });
  town.stop();
  await once(town.server, "close");
  const saved = JSON.parse(readFileSync(join(dir, "town.json"), "utf8"));
  assert.deepEqual(saved, { Ember: { ...spawn.Ember, x: position }, Briar: spawn.Briar });
  town = startTown(0, dir);
  await once(town.server, "listening");
  const state = await waitFor(connect(town, "Ember"), p => p.type === "state");
  assert.equal(state.players[0].x, position);
  assert.equal(state.players[0].weapon, "daggers");
});

test("a shared victory pays once, Need wins, and the winner's equipped bonus survives reconnect", { timeout: 12000 }, async t => {
  const dir = mkdtempSync(join(tmpdir(), "evervale-"));
  writeFileSync(join(dir, "town.json"), JSON.stringify({ Ember: {x: -6, y: -246}, Briar: {x: 12, y: -246} }));
  let town = startTown(0, dir);
  t.after(() => {
    town.stop();
    rmSync(dir, { recursive: true });
  });
  await once(town.server, "listening");
  const team = [connect(town, "Ember"), connect(town, "Briar")];
  const payouts = team.map(socket => waitFor(socket, p => p.type === "progress" && p.roll));
  const entered = waitFor(team[0], p => p.type === "state" && p.players.length === 2 && p.players.every(inClearing));
  for (const socket of team) {
    let name;
    socket.on("open", () => socket.send(JSON.stringify({ type: "move", dx: 0, dy: -1 })));
    socket.on("message", data => {
      const msg = JSON.parse(data);
      if (msg.type === "welcome") name = msg.name;
      if (msg.type !== "state" || !msg.encounter.hp) return;
      const me = msg.players.find(p => p.name === name);
      if (!inClearing(me)) return;
      for (const skill of ["bolt", "burst"]) {
        if (!me[skill]) socket.send(JSON.stringify({ type: "cast", skill, x: 0, y: -1 }));
      }
    });
  }
  await entered;
  // Play out the last few hits over real sockets; the full fight runs in simulated ticks.
  town.encounter.state.hp = 100;
  const [a, b] = await Promise.all(payouts);
  assert.equal(a.profile.xp, 50);
  assert.equal(b.profile.xp, 50);
  assert.deepEqual(a.roll, b.roll);
  const id = a.roll.item.id;
  const won = waitFor(team[0], p => p.profile?.bag.length === 1);
  team[0].send(JSON.stringify({ type: "vote", choice: "Need", id }));
  team[1].send(JSON.stringify({ type: "vote", choice: "Greed", id }));
  assert.equal((await won).profile.bag[0].id, id);
  const equipped = waitFor(team[0], p => p.profile?.equipped[a.roll.item.slot] === id);
  team[0].send(JSON.stringify({ type: "equip", id }));
  const { profile } = await equipped;
  assert.equal(profile.xp, 50);
  const closed = once(town.server, "close");
  town.stop();
  await closed;
  town = startTown(0, dir);
  await once(town.server, "listening");
  const socket = connect(town, "Ember");
  const saved = waitFor(socket, p => p.type === "progress");
  const state = waitFor(socket, p => p.type === "state");
  assert.deepEqual((await saved).profile, profile);
  const item = a.roll.item;
  assert.deepEqual((await state).players[0].stats, { maxHP: 100 + item.health, power: item.power, stance: item.stance });
  const removed = waitFor(socket, p => p.type === "progress" && !p.profile.equipped[item.slot]);
  const restored = waitFor(socket, p => p.type === "state" && p.players[0].stats.maxHP === 100 && !p.players[0].stats.power && !p.players[0].stats.stance);
  socket.send(JSON.stringify({ type: "unequip", id }));
  assert.deepEqual((await removed).profile.bag, profile.bag);
  assert.equal((await restored).players[0].hp, 100);
  const savedGear = JSON.parse(readFileSync(join(dir, "progress.json"), "utf8")).profiles.Ember;
  assert.deepEqual(savedGear.equipped, {});
  assert.deepEqual(savedGear.bag, profile.bag);
  const stale = waitFor(socket, p => p.type === "error");
  socket.send(JSON.stringify({ type: "unequip", id }));
  assert.match((await stale).text, /not equipped/);
});
