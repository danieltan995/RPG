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
    { weapon: "unknown" }, { cloak: "unknown" }, { origin: "Cat" }, { origin: "Elf", species: "Fox" },
    { origin: "Animal Folk", species: "Elf" }]) {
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

function request(socket, message, match) {
  const reply = waitFor(socket, match);
  socket.send(JSON.stringify(message));
  return reply;
}

test("independent four-seat parties enforce leadership, invitation consent and private chat", { timeout: 25000 }, async t => {
  const dir = mkdtempSync(join(tmpdir(), "evervale-"));
  const town = startTown(0, dir, "accounts");
  t.after(() => { town.stop(); rmSync(dir, { recursive: true }); });
  await once(town.server, "listening");
  const names = ["Oak", "Pine", "Ash", "Ivy", "Moss", "Elm"];
  const sockets = await Promise.all(names.map(async username => {
    const socket = connect(town);
    await waitFor(socket, p => p.type === "account");
    await request(socket, { type: "register", username, password: "abc45", cloak: "Gold", weapon: "magic" },
      p => p.type === "welcome");
    return socket;
  }));
  const action = (index, action, other, reply = "party") => request(sockets[index],
    { type: "party", action, target: names[other] }, p => p.type === reply);
  const joinParty = async (leader, member) => {
    const invited = waitFor(sockets[member], p => p.invitation === names[leader]);
    await action(leader, "invite", member);
    await invited;
    await action(member, "accept", leader);
  };
  assert.match((await action(1, "accept", 0, "error")).text, /invitation/);
  await action(0, "invite", 1);
  await action(1, "decline", 0);
  for (const member of [1, 2, 3]) await joinParty(0, member);
  assert.match((await action(0, "invite", 4, "error")).text, /full/);
  assert.match((await action(1, "remove", 2, "error")).text, /leader/);
  const privateChat = { type: "chat", channel: "party", text: "Just us" };
  assert.match((await request(sockets[4], privateChat, p => p.type === "error")).text, /Join/);
  await joinParty(4, 5);
  const next = sockets.map(s => waitFor(s, p => p.type === "chat"));
  sockets[1].send(JSON.stringify(privateChat));
  sockets[1].send(JSON.stringify({ type: "chat", text: "All" }));
  const chats = await Promise.all(next);
  assert.deepEqual(chats.map(p => p.text), ["Just us", "Just us", "Just us", "Just us", "All", "All"]);
  assert.equal(chats[0].channel, "party");
  const changed = waitFor(sockets[0], p => p.players?.filter(a => a.leader === "Pine").length === 4);
  await action(0, "promote", 1);
  await changed;
  await action(1, "remove", 2);
  const departed = waitFor(sockets[3], p => p.players?.some(a => a.name === "Pine" && !a.leader));
  await action(1, "leave");
  const { players } = await departed;
  const leader = name => players.find(p => p.name === name).leader;
  assert.equal(leader("Oak"), leader("Ivy"));
  assert.ok(["Oak", "Ivy"].includes(leader("Oak")));
  assert.equal(leader("Ash"), null);
  assert.equal(leader("Elm"), "Moss");
});

test("private Guardians isolate solo players and follow party leadership on the safe trail", { timeout: 8000 }, async t => {
  const dir = mkdtempSync(join(tmpdir(), "evervale-"));
  writeFileSync(join(dir, "town.json"), JSON.stringify({ Ember: checkpoint("Ember"), Briar: checkpoint("Briar") }));
  const town = startTown(0, dir);
  t.after(() => { town.stop(); rmSync(dir, { recursive: true }); });
  await once(town.server, "listening");
  const [a, b] = await Promise.all(["Ember", "Briar"].map(async name => {
    const socket = connect(town, name);
    await waitFor(socket, p => p.type === "welcome");
    return socket;
  }));
  const choose = (socket, difficulty, reject = false) => request(socket, { type: "difficulty", difficulty },
    p => reject ? p.type === "error" : p.encounter?.difficulty === difficulty);
  assert.equal((await choose(a, "Hard")).encounter.arena.modifiers.length, 1);
  const rooms = await choose(b, "Hard");
  assert.notEqual(rooms.players[0].arena, rooms.players[1].arena);
  await request(a, { type: "party", action: "invite", target: "Briar" }, p => p.type === "party");
  await request(b, { type: "party", action: "accept", target: "Ember" }, p => p.type === "party");
  assert.match((await choose(b, "Normal", true)).text, /leader/);
  const joined = waitFor(b, p => p.encounter?.difficulty === "Nightmare");
  const preview = await choose(a, "Nightmare");
  const { players, encounter } = await joined;
  assert.equal(encounter.arena.modifiers.length, 2);
  assert.deepEqual(encounter.arena.modifiers, preview.encounter.arena.modifiers);
  assert.equal(players[0].arena, players[1].arena);
  await request(a, { type: "move", dx: 0, dy: -1 }, p => p.encounter?.phase === "chase");
  const denied = (socket, action) => request(socket, { type: "party", action, target: "Ember" }, p => p.type === "error");
  assert.match((await denied(a, "leave")).text, /south exit/);
  assert.match((await request(a, { type: "origin", origin: "Elf" }, p => p.type === "error")).text, /outside combat/);
  await request(a, { type: "party", action: "promote", target: "Briar" }, p => p.type === "party");
  assert.match((await denied(b, "remove")).text, /living teammate/);
  await request(b, { type: "party", action: "promote", target: "Ember" }, p => p.type === "party");
  await request(a, { type: "move", dx: -1, dy: 0 },
    p => p.players?.some(player => player.name === "Ember" && player.x < -55));
  assert.match((await request(a, { type: "exitDungeon" }, p => p.type === "error")).text, /south exit/);
  await request(b, { type: "move", dx: 0, dy: -1 },
    p => p.players?.some(player => player.name === "Briar" && inClearing(player)));
  const exited = await request(b, { type: "exitDungeon" },
    p => p.players?.some(player => player.name === "Briar" && !inClearing(player)));
  const briar = exited.players.find(player => player.name === "Briar");
  assert.equal(briar.y, checkpoint("Briar").y);
  assert.equal(briar.dy, 0);
  assert.equal(briar.leader, "Ember");
  assert.equal(exited.encounter.difficulty, "Nightmare");
  assert.ok(exited.players.some(player => player.name === "Ember" && inClearing(player)));
  assert.match((await request(b, { type: "exitDungeon" }, p => p.type === "error")).text, /south exit/);
  const hidden = waitFor(b, p => p.players?.length === 1);
  const disbanded = waitFor(a, p => p.players?.some(player => player.name === "Ember" && !player.leader));
  await request(b, { type: "party", action: "leave" }, p => p.encounter?.difficulty === "Normal");
  assert.equal((await disbanded).encounter.difficulty, "Nightmare");
  assert.equal((await hidden).encounter.phase, "idle");
  assert.equal(town.encounter.state.phase, "idle");
  assert.match((await choose(a, "Normal", true)).text, /trail/);
  const boundary = await request(a, { type: "move", dx: 0, dy: 1 },
    p => p.players?.find(a => a.name === "Ember")?.y === -292);
  assert.equal(inClearing(boundary.players.find(a => a.name === "Ember")), true);
});

test("private practice enforces party leadership, confirms real mechanics and never awards progress", { timeout: 15000 }, async t => {
  const dir = mkdtempSync(join(tmpdir(), "evervale-"));
  writeFileSync(join(dir, "town.json"), JSON.stringify({ Ember: checkpoint("Ember"), Briar: checkpoint("Briar") }));
  const town = startTown(0, dir);
  t.after(() => { town.stop(); rmSync(dir, { recursive: true }); });
  await once(town.server, "listening");
  const [a, b] = await Promise.all(["Ember", "Briar"].map(async name => {
    const socket = connect(town, name);
    await waitFor(socket, p => p.type === "welcome");
    return socket;
  }));
  const rejected = await request(a, { type: "practice", lesson: "share" }, p => p.type === "error");
  assert.match(rejected.text, /party member/);
  await request(a, { type: "practice", lesson: "roots" }, p => p.encounter?.practice?.lesson === "roots");
  const publicView = await request(b, { type: "move", dx: 1, dy: 0 }, p => p.players?.find(a => a.name === "Briar")?.x > 25);
  assert.equal(publicView.encounter.practice, null);
  b.send(JSON.stringify({ type: "move", dx: 0, dy: 0 }));
  const returned = await request(a, { type: "practice", lesson: null }, p => p.encounter?.practice === null);
  assert.ok(returned.players.find(p => p.name === "Briar").x > 25, "ending private practice must not respawn public characters");
  await request(a, { type: "party", action: "invite", target: "Briar" }, p => p.type === "party");
  await request(b, { type: "party", action: "accept", target: "Ember" }, p => p.type === "party");
  assert.match((await request(b, { type: "practice", lesson: "share" }, p => p.type === "error")).text, /leader/);
  const partner = waitFor(b, p => p.encounter?.practice?.lesson === "share");
  await request(a, { type: "practice", lesson: "share" }, p => p.encounter?.practice?.lesson === "share");
  const joined = await partner;
  assert.equal(joined.players[0].arena, joined.players[1].arena);
  const passed = [a, b].map(s => waitFor(s, p => p.encounter?.practice?.passed));
  const feedback = waitFor(a, p => p.type === "combat" && p.cues.some(c => c.text === "Damage shared: 2 players"));
  for (const socket of [a, b]) {
    await request(socket, { type: "move", dx: 0, dy: -1 }, p => p.players?.find(p => p.name === (socket === a ? "Ember" : "Briar"))?.y < -320);
    socket.send(JSON.stringify({ type: "move", dx: 0, dy: 0 }));
  }
  await Promise.all(passed);
  await feedback;
  assert.equal(town.encounter.state.phase, "idle");
  assert.match((await request(b, { type: "practice", repeat: true }, p => p.type === "error")).text, /leader/);
  const restarted = await request(a, { type: "practice", repeat: true }, p => p.encounter?.practice && !p.encounter.practice.passed);
  assert.ok(restarted.players.every(p => p.hp === p.stats.maxHP && !inClearing(p)));
  const exitPartner = waitFor(b, p => p.encounter?.practice === null);
  await request(a, { type: "practice", lesson: null }, p => p.encounter?.practice === null);
  await exitPartner;
  const { profile } = await request(a, { type: "weapon", weapon: "magic" }, p => p.type === "progress");
  assert.equal(profile.xp + profile.gold + profile.essence + profile.bag.length, 0);
  assert.equal(profile.halo || profile.crown, false);
  assert.match((await request(a, { type: "practice", lesson: "fake" }, p => p.type === "error")).text, /Choose/);
});

test("a wipe publishes stable defeat states and checkpoint return requires an explicit request", { timeout: 5000 }, async t => {
  const dir = mkdtempSync(join(tmpdir(), "evervale-"));
  writeFileSync(join(dir, "town.json"), JSON.stringify({
    Ember: { map: "forest", x: 0, y: -360 }, Briar: { map: "forest", x: 10, y: -360 }
  }));
  const town = startTown(0, dir);
  t.after(() => { town.stop(); rmSync(dir, { recursive: true }); });
  await once(town.server, "listening");
  const sockets = await Promise.all(["Ember", "Briar"].map(async name => {
    const socket = connect(town, name);
    await waitFor(socket, p => p.type === "welcome");
    return socket;
  }));
  const failed = sockets.map(s => waitFor(s, p => p.players?.length === 2 && p.players.every(a => a.defeated)));
  const tick = town.encounter.tick.bind(town.encounter);
  town.encounter.tick = players => {
    town.encounter.tick = tick;
    for (const p of players) p.hp = 1;
    Object.assign(town.encounter.state, { phase: "swing", attack: "strike", remaining: 1,
      targets: players.map(p => ({ x: p.x, y: p.y })) });
    return tick(players);
  };
  const [a, b] = await Promise.all(failed);
  assert.deepEqual(a.players, b.players);
  assert.equal(a.encounter.phase, "idle");
  const stillDead = await request(sockets[0], { type: "move", dx: 0, dy: -1 },
    p => p.players?.every(a => a.defeated));
  assert.ok(stillDead.players.every(p => p.hp === 0 && p.y === -360));
  const recovered = await request(sockets[0], { type: "checkpoint" },
    p => p.players?.find(a => a.name === "Ember")?.hp > 0);
  assert.deepEqual(recovered.players.find(a => a.name === "Ember").y, checkpoint("Ember").y);
  assert.ok(recovered.players.find(a => a.name === "Briar").defeated);
});

test("temporary disconnect preserves a party seat and position; expiry and normal close free it", { timeout: 8000 }, async t => {
  const dir = mkdtempSync(join(tmpdir(), "evervale-"));
  const town = startTown(0, dir);
  t.after(() => { town.stop(); rmSync(dir, { recursive: true }); });
  await once(town.server, "listening");
  async function lobby() {
    const socket = connect(town);
    await waitFor(socket, p => p.type === "roster");
    return socket;
  }
  const a = await lobby();
  const joinFox = { type: "join", name: "Ember", reconnect: true };
  const { resume } = await request(a, joinFox, p => p.type === "welcome");
  const b = await lobby();
  await request(b, { type: "join", name: "Briar" }, p => p.type === "welcome");
  await request(a, { type: "party", action: "invite", target: "Briar" }, p => p.type === "party");
  await request(b, { type: "party", action: "accept", target: "Ember" }, p => p.type === "party");
  await request(a, { type: "move", dx: 1, dy: 0 }, p => p.players?.[0].x > 5);
  const offline = () => waitFor(b, p => p.players?.some(f => f.disconnected));
  const lost = offline();
  a.terminate();
  const held = (await lost).players[0];
  assert.equal(held.dx, 0);
  const restored = await lobby();
  assert.match((await act(restored, joinFox)).text, /in use/);
  const state = waitFor(restored, p => p.type === "state");
  const welcome = await act(restored, { type: "resume", resume });
  assert.equal(welcome.name, "Ember");
  assert.notEqual(welcome.resume, resume);
  const me = (await state).players.find(p => p.name === "Ember");
  assert.equal(me.x, held.x);
  assert.equal(me.leader, "Ember");
  assert.equal(me.disconnected, false);
  const secondLoss = offline();
  restored.terminate();
  await secondLoss;
  const free = waitFor(b, p => p.players?.length === 1 && !p.players[0].leader);
  const later = Date.now() + 21000;
  t.mock.method(Date, "now", () => later);
  await free;
  const fresh = await lobby();
  assert.match((await act(fresh, { type: "resume", resume: welcome.resume })).text, /expired/);
  assert.equal((await act(fresh, joinFox)).name, "Ember");
  const left = waitFor(b, p => p.players?.length === 1);
  fresh.close(1000);
  await left;
});

test("account reconnect restores the same fox without another login but does not survive a restart", { timeout: 10000 }, async t => {
  const dir = mkdtempSync(join(tmpdir(), "evervale-"));
  let town = startTown(0, dir, "accounts");
  t.after(() => { town.stop(); rmSync(dir, { recursive: true }); });
  await once(town.server, "listening");
  const socket = connect(town);
  await waitFor(socket, p => p.type === "account");
  const { resume } = await act(socket, { type: "register", username: "Dawn", password: "abc45",
    cloak: "Gold", weapon: "magic", reconnect: true });
  const observer = connect(town);
  await waitFor(observer, p => p.type === "account");
  await act(observer, { type: "register", username: "Dusk", password: "abc45", cloak: "Night", weapon: "daggers" });
  const lost = waitFor(observer, p => p.players?.some(f => f.disconnected));
  socket.terminate();
  await lost;
  const returning = connect(town);
  await waitFor(returning, p => p.type === "account");
  const welcome = await act(returning, { type: "resume", resume });
  assert.equal(welcome.name, "Dawn");
  const switched = await request(returning, { type: "weapon", weapon: "daggers" }, p => p.profile?.weapon === "daggers");
  assert.equal(switched.profile.cloak, "Gold");
  const closed = once(town.server, "close");
  town.stop();
  await closed;
  town = startTown(0, dir, "accounts");
  await once(town.server, "listening");
  const fresh = connect(town);
  await waitFor(fresh, p => p.type === "account");
  assert.match((await act(fresh, { type: "resume", resume: welcome.resume })).text, /expired/);
});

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
  const register = { ...login, type: "register", cloak: "Ocean", weapon: "magic", name: "Briar", origin: "Animal Folk", species: "Bear" };
  assert.equal((await act(first, { type: "join", name: "Ember" })).type, "error");
  const progress = waitFor(first, p => p.type === "progress");
  const state = waitFor(first, p => p.type === "state");
  assert.deepEqual(await act(first, register), { type: "welcome", name: "Scout" });
  assert.deepEqual((await progress).profile, newProfile("Scout", "Ocean", "magic", "Animal Folk", "Bear"));
  assert.equal((await state).players[0].map, "town");
  assert.equal((await act(second, register)).type, "error");
  assert.match((await act(second, login)).text, /already in use/);
  const other = { ...register, cloak: "Frost", weapon: "daggers", username: "scout" };
  assert.match((await act(second, other)).text, /nickname is taken/);
  const together = waitFor(first, p => p.players?.length === 2);
  assert.deepEqual(await act(second, { ...other, username: "Ranger" }), { type: "welcome", name: "Ranger" });
  assert.deepEqual((await together).players.map(p => [p.name, p.cloak, p.weapon]), [["Scout", "Ocean", "magic"], ["Ranger", "Frost", "daggers"]]);
  for (const invalid of [{ origin: "Bear" }, { origin: "Animal Folk", species: "Cat" }]) {
    assert.match((await request(first, { type: "origin", ...invalid }, p => p.type === "error")).text, /origin/);
  }
  for (const origin of ["Human", "Elf", "Animal Folk", "Dwarf"]) {
    const expected = origin === "Animal Folk" ? "Bear" : origin;
    const changed = waitFor(second, p => p.players?.some(player => player.name === "Scout" && player.appearance === expected));
    await request(first, { type: "origin", origin }, p => p.profile?.origin === origin);
    await changed;
  }
  for (const weapon of ["bow", "sword"]) {
    await request(first, { type: "weapon", weapon }, p => p.profile?.weapon === weapon);
  }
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
  assert.deepEqual((await saved).profile, newProfile("Scout", "Ocean", "sword", "Dwarf", "Bear"));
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
  const report = waitFor(team[0], p => p.type === "victory");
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
  const victory = await report;
  assert.ok(victory.ticks > 0 && victory.scores.length === 2);
  assert.match(victory.rewards, /120 gold/);
  const id = a.roll.item.id;
  const won = waitFor(team[0], p => p.profile?.bag.some(item => item.id === id));
  const dice = team.map(socket => waitFor(socket, p => p.type === "loot"));
  team[0].send(JSON.stringify({ type: "vote", choice: "Need", id }));
  team[1].send(JSON.stringify({ type: "vote", choice: "Greed", id }));
  assert.equal((await won).profile.bag.at(-1).id, id);
  const [firstResult, secondResult] = await Promise.all(dice);
  assert.deepEqual(firstResult, secondResult);
  assert.equal(firstResult.result.winner, "Ember");
  assert.equal(firstResult.result.priority, "Need");
  assert.equal(firstResult.result.rounds.length, 1);
  assert.ok(firstResult.result.rounds[0].value >= 1 && firstResult.result.rounds[0].value <= 100);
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
