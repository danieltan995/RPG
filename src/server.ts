import { createServer, type IncomingMessage } from "node:http";
import { existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { WebSocketServer, WebSocket } from "ws";
import { openAccounts } from "./accounts.ts";
import { appearanceFor, atDungeonExit, canRevive, difficulties, heroes, spawn, gates, checkpoint, inClearing, isOrigin, isWeapon, playerLimit, practiceLessons, reconnectSeconds, sameParty, tickRate, walkable, type Difficulty, type Hero, type Position, type PracticeLesson, type Update } from "./world.ts";
import { Encounter, fighter, respawn, type Fighter } from "./encounter.ts";
import { Parties } from "./party.ts";
import { choices, craft, newProfile, readProgress, reward, rolls, salvageValue, setCounts, settle, stats, type LegacyNames, type Progress } from "./rewards.ts";

const assets = new Map<string, readonly [string, string]>([
  ["/", ["public/index.html", "text/html"]],
  ["/style.css", ["public/style.css", "text/css"]],
  ...["client", "world", "art", "rewards", "bag", "social", "arenaArt", "combatHud", "balance/player", "balance/guardian",
    "balance/progression", "balance/arena"].map(name => [`/${name}.js`, [`dist/${name}.js`, "text/javascript"]] as const)
] as const);

function load(file: string, legacy?: LegacyNames): Record<Hero, Position> {
  if (!existsSync(file)) return legacy ? Object.create(null) : structuredClone(spawn);
  const data = JSON.parse(readFileSync(file, "utf8"));
  const saved = legacy && data.version === 2 ? data.positions : data;
  const positions: Record<Hero, Position> = Object.create(null);
  for (const name of legacy && data.version === 2 ? Object.keys(saved) : heroes) {
    const pos = saved[name];
    // Before the split, the trail started immediately beyond town's northern limit.
    if (pos && pos.map === undefined) pos.map = pos.y < gates.town.y ? "forest" : "town";
    if (!pos || !walkable(pos)) throw new Error(`Invalid ${name} position in ${file}`);
    if (legacy && data.version !== 2) {
      const original = heroes.find(hero => hero === name);
      if (original && legacy[original]) positions[legacy[original]] = pos;
    } else positions[name] = pos;
  }
  return positions;
}

function send(socket: WebSocket, message: Update) {
  socket.send(JSON.stringify(message));
}

type TownMode = "local" | "accounts" | { origin: string; host: string };

export function startTown(port: number, root: string, mode: TownMode = "local") {
  const hosted = typeof mode === "object" ? mode : undefined;
  if (hosted && (!hosted.origin.startsWith("https://") || new URL(hosted.origin).origin !== hosted.origin)) {
    throw new Error("EVERVALE_ORIGIN must be an exact HTTPS origin without a path or trailing slash.");
  }
  const folder = mode === "local" ? root : join(root, "accounts");
  mkdirSync(folder, { recursive: true });
  if (hosted) {
    // Verify the mounted volume supports the same atomic replacement used by saves.
    const probe = join(folder, `.write-check-${randomUUID()}`);
    writeFileSync(probe + ".tmp", "", { flag: "wx" });
    renameSync(probe + ".tmp", probe);
    unlinkSync(probe);
  }
  const accounts = mode === "local" ? undefined : openAccounts(folder);
  const file = join(folder, "town.json");
  const positions = load(file, accounts?.legacy);
  const progressFile = join(folder, "progress.json");
  const progress: Progress = existsSync(progressFile) ? readProgress(readFileSync(progressFile, "utf8"), accounts?.legacy)
    : { profiles: accounts ? Object.create(null) : { Ember: newProfile("Ember"), Briar: newProfile("Briar") }, roll: null };
  const players = new Map<WebSocket, Fighter>();
  const world = new Map<Hero, Fighter>();
  const waiting = new Map<string, { actor: Fighter; expires: number }>();
  const pendingPongs = new Set<WebSocket>();
  const parties = new Parties(world, (name, message) => {
    for (const [socket, p] of players) if (p.name === name) send(socket, message);
  });
  const encounter = new Encounter();
  const arenas = new Map([[0, encounter]]);
  let nextArena = 1;
  function refresh(p: Fighter) {
    const profile = progress.profiles[p.name]!;
    p.stats = stats(profile);
    p.appearance = appearanceFor(profile.origin, profile.species);
    p.sets = setCounts(profile);
    p.halo = profile.halo;
    p.crown = profile.crown;
    p.level = profile.level;
    p.hp = p.stats.maxHP;
  }
  function chooseArena(p: Fighter, difficulty: Difficulty, practice: PracticeLesson | null = null) {
    if (p.leader && p.name !== p.leader) return "Only the party leader can choose difficulty.";
    const team = [...world.values()].filter(a => a === p || sameParty(p, a));
    if (team.some(a => a.disconnected || a.map !== "forest" || inClearing(a))) return "Gather everyone on the safe forest trail first.";
    if (practice && (practice === "share" || practice === "combo") && team.length < 2) return "Invite a party member for this teamwork lesson.";
    if (!practice && !arenas.get(p.arena)?.state.practice && arenas.get(p.arena)?.state.difficulty === difficulty && team.every(a => a.arena === p.arena)) return;
    const room = difficulty === "Normal" && !practice ? 0 : nextArena++;
    if (room) arenas.set(room, new Encounter(difficulty, practice));
    for (const a of team) {
      a.arena = room;
      a.dx = a.dy = 0;
      respawn(a);
    }
  }
  function leavePractice(p: Fighter) {
    if (p.leader && p.name !== p.leader) return "Only the party leader can end or repeat the lesson.";
    const room = p.arena;
    for (const a of world.values()) if (a.arena === room) {
      respawn(a);
      a.arena = 0;
    }
  }
  let saveFailed = false;
  const server = createServer((request, response) => {
    const path = request.url ?? "";
    if (request.method === "GET" && (path === "/healthz" || path === "/readyz")) {
      response.writeHead(path === "/readyz" && saveFailed ? 503 : 200, { "Cache-Control": "no-store" }).end();
      return;
    }
    const asset = assets.get(path);
    if (!asset || request.method !== "GET") {
      response.writeHead(404).end();
      return;
    }
    const [name, mime] = asset;
    response.writeHead(200, { "Content-Type": `${mime}; charset=utf-8`, "Cache-Control": "no-store" });
    response.end(readFileSync(name));
  });
  const sockets = new WebSocketServer({ server, maxPayload: 2048,
    verifyClient: ({ origin, req }: { origin: string; req: IncomingMessage }) =>
      origin === (hosted?.origin ?? `http://127.0.0.1:${req.socket.localPort}`) });
  function broadcast(message: Update) {
    const payload = JSON.stringify(message);
    for (const socket of players.keys()) socket.send(payload);
  }
  function publish() {
    const actors = [...world.values()];
    for (const [id, fight] of arenas) {
      const visible = actors.filter(a => a.arena === id || !inClearing(a));
      const payload = JSON.stringify({ type: "state", players: visible, online: players.size, encounter: fight.state } satisfies Update);
      for (const [socket, actor] of players) if (actor.arena === id) socket.send(payload);
    }
  }
  function publishRoster() {
    if (accounts) return;
    const characters = heroes.map(name => {
      const { level, weapon, origin, species } = progress.profiles[name]!;
      return { name, level, weapon, appearance: appearanceFor(origin, species), inUse: world.has(name) };
    });
    for (const socket of sockets.clients) {
      if (!players.has(socket)) send(socket, { type: "roster", characters });
    }
  }
  let dirty = false;
  let progressDirty = false;
  function save() {
    try {
      if (progressDirty) {
        writeFileSync(progressFile + ".tmp", JSON.stringify(accounts ? { ...progress, version: 2 } : progress));
        renameSync(progressFile + ".tmp", progressFile);
        progressDirty = false;
      }
      if (dirty) {
        writeFileSync(file + ".tmp", JSON.stringify(accounts ? { version: 2, positions } : positions));
        renameSync(file + ".tmp", file);
        dirty = false;
      }
      saveFailed = false;
    } catch (error) {
      saveFailed = true;
      console.error("Cannot save Evervale:", error);
      broadcast({ type: "error", text: "Save failed. Check the server console." });
    }
  }
  function sendProgress(socket: WebSocket, name: Hero, notice = "") {
    const roll = rolls(progress).find(r => r.eligible.includes(name)) ?? null;
    send(socket, { type: "progress", profile: progress.profiles[name]!, roll, notice });
  }
  function updateProgress(notices: Partial<Record<Hero, string>> = {}) {
    progressDirty = true;
    save();
    for (const [socket, player] of players) {
      sendProgress(socket, player.name, Object.hasOwn(notices, player.name) ? notices[player.name] : "");
    }
  }
  function finishRoll() {
    let changed = false;
    for (const roll of rolls(progress)) {
      const result = settle(progress, Date.now(), undefined, roll);
      if (!result) continue;
      updateProgress(Object.fromEntries(roll.eligible.map(name => [name, result.summary])));
      for (const [socket, p] of players) if (roll.eligible.includes(p.name)) send(socket, { type: "loot", result });
      changed = true;
    }
    return changed;
  }

  sockets.on("connection", socket => {
    socket.on("error", error => console.error("Village connection:", error.message));
    socket.on("pong", () => pendingPongs.delete(socket));
    if (accounts) send(socket, { type: "account" });
    else publishRoster();
    let signingIn = false;
    let resume: string | undefined;
    function welcome(actor: Fighter, retry: boolean) {
      const { name } = actor;
      if (!actor.disconnected) refresh(actor);
      actor.disconnected = false;
      players.set(socket, actor);
      world.set(name, actor);
      resume = retry ? randomUUID() : undefined;
      send(socket, { type: "welcome", name, ...(resume ? { resume } : {}) });
      sendProgress(socket, name);
      publish();
      publishRoster();
    }

    socket.on("message", async data => {
      let message;
      try {
        message = JSON.parse(data.toString());
      } catch {
        socket.close(1007, "Invalid message.");
        return;
      }
      const actor = players.get(socket);
      if (!actor) {
        if (signingIn) {
          send(socket, { type: "error", text: "Sign-in already in progress." });
          return;
        }
        if (message?.type === "resume") {
          const held = waiting.get(message.resume);
          if (!held || held.expires <= Date.now()) {
            send(socket, { type: "error", text: "Reconnect expired. Please sign in again." });
            return;
          }
          waiting.delete(message.resume);
          welcome(held.actor, true);
          return;
        }
        let name: Hero | undefined;
        if (accounts) {
          signingIn = true;
          try {
            const result = await accounts.authenticate(message);
            if (socket.readyState !== WebSocket.OPEN) return;
            if ("error" in result) {
              send(socket, { type: "error", text: result.error });
              return;
            }
            name = result.name;
            if (world.size >= playerLimit) {
              send(socket, { type: "full", registered: message.type === "register" });
              return;
            }
            progress.profiles[name] ??= newProfile(name, result.cloak, result.weapon, result.origin, result.species);
            if (!positions[name]) {
              const slot = Object.keys(positions).length % playerLimit;
              positions[name] = { map: "town", x: (slot % 5 - 2) * 58, y: 22 + Math.floor(slot / 5) * 32 };
              dirty = true;
            }
          } catch (error) {
            console.error("Evervale account operation failed:", error);
            send(socket, { type: "error", text: "Account service unavailable. Check the server console." });
            return;
          } finally {
            signingIn = false;
          }
        } else {
          name = heroes.find(hero => message?.type === "join" && hero === message.name);
        }
        if (!name || world.has(name)) {
          send(socket, { type: "error", text: name ? `${name} is already in use.` : "Choose an available character." });
          return;
        }
        const profile = progress.profiles[name]!;
        welcome(fighter({ ...positions[name]!, name, dx: 0, dy: 0 }, stats(profile), profile.weapon, profile.cloak, profile.level),
          message.reconnect === true);
        return;
      }
      const { name } = actor;
      const profile = progress.profiles[name]!;
      const fight = arenas.get(actor.arena)!;
      if (message?.type === "practice") {
        let error: string | undefined;
        if (message.repeat === true && fight.state.practice) {
          if (actor.leader && actor.name !== actor.leader) error = "Only the party leader can repeat the lesson.";
          else {
            arenas.set(actor.arena, new Encounter("Normal", fight.state.practice.lesson));
            for (const a of world.values()) if (a.arena === actor.arena) respawn(a);
          }
        } else if (message.lesson === null && fight.state.practice) error = leavePractice(actor);
        else if (practiceLessons.includes(message.lesson)) error = chooseArena(actor, "Normal", message.lesson);
        else error = "Choose a practice lesson at Mossprout.";
        if (error) send(socket, { type: "error", text: error });
        else publish();
      } else if (message?.type === "difficulty" && difficulties.includes(message.difficulty)) {
        const error = chooseArena(actor, message.difficulty);
        if (error) send(socket, { type: "error", text: error });
        else publish();
      } else if (message?.type === "party") {
        const privateFight = !!actor.arena && !fight.state.practice && fight.state.phase !== "rest";
        const error = parties.act(actor, message.action, message.target, privateFight);
        if (error) send(socket, { type: "error", text: error });
        else publish();
      } else if (message?.type === "revive") {
        if (message.target === null) {
          actor.reviving = null;
        } else {
          const target = world.get(message.target);
          if (!target || !canRevive(actor, target) || actor.dx || actor.dy || actor.dodge) {
            send(socket, { type: "error", text: "Stand still next to a downed party member." });
            return;
          }
          actor.reviving = { target: target.name, ticks: 0 };
        }
        publish();
      } else if (message?.type === "exitDungeon") {
        if (!actor.hp || !atDungeonExit(actor) || fight.state.practice) {
          send(socket, { type: "error", text: "Stand by the south exit and press T to leave the dungeon." });
          return;
        }
        respawn(actor);
        publish();
      } else if (message?.type === "checkpoint" && !actor.hp) {
        respawn(actor);
        publish();
      } else if (message?.type === "move" && [-1, 0, 1].includes(message.dx) && [-1, 0, 1].includes(message.dy)) {
        if (!actor.hp) return;
        actor.dx = message.dx;
        actor.dy = message.dy;
        if (actor.dx || actor.dy) actor.reviving = null;
        publish();
      } else if (message?.type === "cast" && ["bolt", "burst", "dodge", "defend", "sustain", "ultimate", "link"].includes(message.skill)
          && Number.isFinite(message.x) && Number.isFinite(message.y)) {
        fight.cast(actor, message.skill, message);
      } else if (message?.type === "vote" && choices.includes(message.choice)) {
        const roll = rolls(progress).find(r => r.item.id === message.id);
        if (!roll || !roll.eligible.includes(name) || roll.item.id !== message.id || Object.hasOwn(roll.votes, name) || Date.now() >= roll.expires) {
          send(socket, { type: "error", text: "That roll is closed or you already voted." });
          return;
        }
        roll.votes[name] = message.choice;
        if (!finishRoll()) updateProgress();
      } else if (message?.type === "equip" || message?.type === "unequip" || message?.type === "weapon" || message?.type === "origin" ||
          message?.type === "enhance" || message?.type === "salvage") {
        if (inClearing(actor) && fight.state.phase !== "rest") {
          send(socket, { type: "error", text: "Equip outside combat." });
          return;
        }
        if (message.type === "origin") {
          if (!isOrigin(message.origin) || "species" in message) {
            send(socket, { type: "error", text: "Choose an origin. Animal species is selected only at character creation." });
            return;
          }
          profile.origin = message.origin;
          actor.appearance = appearanceFor(profile.origin, profile.species);
          updateProgress();
          publishRoster();
        } else if (message.type === "weapon") {
          if (!isWeapon(message.weapon)) {
            send(socket, { type: "error", text: "Unknown weapon." });
            return;
          }
          actor.weapon = profile.weapon = message.weapon;
          actor.casting = null;
          updateProgress();
          publishRoster();
        } else {
          const item = profile.bag.find(i => i.id === message.id);
          if (!item) {
            send(socket, { type: "error", text: "Item not found in your bag." });
            return;
          }
          let notice: string;
          if (message.type === "enhance" || message.type === "salvage") {
            const error = craft(profile, item, message.type);
            if (error) {
              send(socket, { type: "error", text: error });
              return;
            }
            notice = message.type === "enhance" ? `${item.name} +${item.rank}` : `Salvaged ${item.name} · +${salvageValue[item.rarity]} essence`;
          } else {
            const remove = message.type === "unequip";
            if (remove && profile.equipped[item.slot] !== item.id) {
              send(socket, { type: "error", text: "That item is not equipped." });
              return;
            }
            if (remove) delete profile.equipped[item.slot];
            else profile.equipped[item.slot] = item.id;
            notice = `${remove ? "Unequipped" : "Equipped"} ${item.name}`;
          }
          refresh(actor);
          updateProgress({ [name]: notice });
        }
        publish();
      } else if (message?.type === "chat" && typeof message.text === "string"
          && message.text.trim() && message.text.length <= 160) {
        const text = message.text.trim();
        if (message.channel === "party") {
          if (!actor.leader) {
            send(socket, { type: "error", text: "Join a party to use party chat." });
            return;
          }
          for (const [recipient, other] of players) {
            if (sameParty(actor, other)) send(recipient, { type: "chat", name, text, channel: "party" });
          }
        } else if (message.channel === undefined || message.channel === "village") {
          broadcast({ type: "chat", name, text });
        } else send(socket, { type: "error", text: "Unknown chat channel." });
      } else {
        send(socket, { type: "error", text: "Invalid action or message. Chat must be 1-160 characters." });
      }
    });
    socket.on("close", code => {
      pendingPongs.delete(socket);
      const actor = players.get(socket);
      if (!actor) return;
      players.delete(socket);
      if (resume && (code === 1006 || code === 1012 || code === 1013)) {
        actor.dx = actor.dy = 0;
        actor.reviving = null;
        actor.disconnected = true;
        for (const other of world.values()) {
          if (other.reviving?.target === actor.name) other.reviving = null;
        }
        parties.disconnect(actor.name);
        waiting.set(resume, { actor, expires: Date.now() + reconnectSeconds * 1000 });
      } else {
        parties.leave(actor);
        world.delete(actor.name);
      }
      save();
      publish();
      publishRoster();
    });
  });

  function tick() {
    if (progress.roll) finishRoll();
    let changed = false;
    for (const [id, fight] of arenas) {
      const team = [...world.values()].filter(p => p.arena === id);
      if (id && !team.length) {
        arenas.delete(id);
        continue;
      }
      const alive = fight.state.hp > 0;
      if (!fight.tick(team)) continue;
      changed = true;
      if (fight.hits.length) {
        for (const [socket, p] of players) if (p.arena === id && inClearing(p)) send(socket, { type: "damage", hits: fight.hits });
      }
      if (fight.cues.length) {
        for (const [socket, p] of players) if (p.arena === id && inClearing(p)) send(socket, { type: "combat", cues: fight.cues });
      }
      if (!fight.state.practice && alive && fight.state.hp === 0) {
        const difficulty = fight.state.difficulty;
        const notices = reward(progress, fight.contributors, Date.now(), difficulty);
        for (const name of fight.contributors) {
          const p = world.get(name);
          if (!p) continue;
          const hp = p.hp;
          refresh(p);
          if (p.arena !== id && inClearing(p)) p.hp = hp;
        }
        updateProgress(notices);
        publishRoster();
        const scores = [...fight.scores.values()].sort((a, b) => b.damage - a.damage);
        for (const [socket, p] of players) {
          if (p.arena === id && (inClearing(p) || fight.contributors.has(p.name))) {
            send(socket, { type: "victory", difficulty, scores, ticks: fight.elapsed, rewards: notices[p.name] ?? "No contribution this time." });
          }
        }
      }
    }
    if (!changed) return;
    for (const actor of world.values()) {
      // Never reload an unattended character into an active boss fight.
      const { x, y, map } = inClearing(actor) ? checkpoint(actor.name) : actor;
      const saved = positions[actor.name]!;
      if (saved.x !== x || saved.y !== y || saved.map !== map) {
        positions[actor.name] = { x, y, map };
        dirty = true;
      }
    }
    publish();
  }
  // Schedule against elapsed time: rounded OS timers can turn 90 intervals into over four seconds.
  const interval = 1000 / tickRate;
  let nextTick = performance.now() + interval;
  let clock = setTimeout(runTick, interval);
  function runTick() {
    tick();
    const now = performance.now();
    nextTick = Math.max(nextTick + interval, now);
    clock = setTimeout(runTick, nextTick - now);
  }
  const saveTimer = setInterval(() => {
    save();
    const now = Date.now();
    parties.expire(now);
    for (const [key, { actor, expires }] of waiting) {
      if (expires > now) continue;
      waiting.delete(key);
      parties.leave(actor);
      world.delete(actor.name);
      publish();
      publishRoster();
    }
  }, 1000);
  const heartbeat = setInterval(() => {
    for (const socket of sockets.clients) {
      if (pendingPongs.has(socket)) socket.terminate();
      else if (socket.readyState === WebSocket.OPEN) {
        pendingPongs.add(socket);
        socket.ping();
      }
    }
  }, 5000);
  server.on("close", () => {
    clearTimeout(clock);
    clearInterval(saveTimer);
    clearInterval(heartbeat);
    save();
  });
  server.listen(port, hosted?.host ?? "127.0.0.1");
  return { server, encounter, stop() {
    save();
    for (const socket of sockets.clients) socket.close(1001, "Town server stopped.");
    sockets.close();
    server.close();
  } };
}

if (import.meta.main) {
  const flag = process.argv[2];
  if (flag !== undefined && flag !== "--accounts" && flag !== "--hosted") {
    throw new Error("Usage: node dist/server.js [--accounts | --hosted]");
  }
  const hosted = flag === "--hosted";
  const port = hosted ? Number(process.env.PORT ?? 8080) : flag === "--accounts" ? 4174 : 4173;
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid PORT.");
  const mode = hosted
    ? { origin: process.env.EVERVALE_ORIGIN ?? "", host: process.env.EVERVALE_HOST ?? "0.0.0.0" }
    : flag === "--accounts" ? "accounts" : "local";
  const root = mode === "local" ? undefined : process.env.EVERVALE_DATA_DIR;
  if (hosted && !root) throw new Error("Hosted mode requires EVERVALE_DATA_DIR.");
  const town = startTown(port, root ?? ".evervale", mode);
  const address = typeof mode === "object" ? mode.origin : `http://127.0.0.1:${port}`;
  town.server.on("listening", () => console.log(`Evervale is ready: ${address}`));
  process.once("SIGINT", town.stop);
  process.once("SIGTERM", town.stop);
}
