import { aura, bolts, creatures, ground, heroSprite, objects, person, portrait } from "./art.ts";
import { abilityEffect, drawArena, hazardHint, modifierHint, rally, skillImpact } from "./arenaArt.ts";
import { meter as ultimateMeter } from "./balance/player.ts";
import { updateSkills } from "./combatHud.ts";
import { animalSpecies, appearanceFor, atDungeonExit, clearing, cloaks, distance, dungeonExit, gates, heroes, inClearing,
  isCloak, isOrigin, isSpecies, isWeapon, maribel, meleeRange, mossprout, origins, playerLimit, reconnectSeconds,
  sameParty, starterCloak, talkRange, threatened, tickRate, weapons, type CombatCue, type Damage, type Hero, type Point, type SkillImpact, type Update } from "./world.ts";
import type { EncounterState, Fighter, Score, Skill } from "./encounter.ts";
import { setupBag } from "./bag.ts";
import { setupSocial } from "./social.ts";

const canvas = document.querySelector<HTMLCanvasElement>("#village")!;
const ctx = canvas.getContext("2d")!;
const input = document.querySelector<HTMLInputElement>("#chat input")!;
const sendButton = document.querySelector<HTMLButtonElement>("#chat button")!;
const invite = document.querySelector<HTMLAnchorElement>("#invite")!;
const prompt = document.querySelector<HTMLElement>("#prompt")!;
const story = document.querySelector<HTMLDialogElement>("#story")!;
const lesson = document.querySelector<HTMLDialogElement>("#lesson")!;
const arenaHint = document.getElementById("arenaHint")!;
const modes = lesson.querySelectorAll<HTMLButtonElement>("[data-mode]");
const results = document.getElementById("results")!;
const defeat = document.querySelector<HTMLDialogElement>("#defeat")!;
const respawnButton = document.querySelector<HTMLButtonElement>("#respawn")!;
const exitDungeon = document.querySelector<HTMLDialogElement>("#exitDungeon")!;
const exitHint = document.getElementById("exitHint")!;
const confirmExit = document.querySelector<HTMLButtonElement>("#confirmExit")!;
const dangerCue = document.getElementById("dangerCue")!;
const staggerCue = document.getElementById("staggerCue")!;
const practicePanel = document.getElementById("practicePanel")!;
const practiceChoices = lesson.querySelectorAll<HTMLButtonElement>("[data-lesson]");
const simpleEffects = document.querySelector<HTMLInputElement>("#simpleEffects")!;
const ownNumbers = document.querySelector<HTMLInputElement>("#ownNumbers")!;
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const comboCue = document.getElementById("comboCue")!;
const boss = document.querySelector<HTMLElement>("#boss")!;
const bossName = boss.querySelector("strong")!;
const health = document.querySelector<HTMLElement>("#health")!;
const phase = document.querySelector<HTMLElement>("#phase")!;
const trail = document.querySelector<HTMLElement>("#trail")!;
const locationPanel = document.querySelector<HTMLElement>("#location")!;
const notice = document.querySelector<HTMLDialogElement>("#notice")!;
const online = document.querySelector("#online")!;
const messages = document.querySelector("#messages")!;
const labels = document.querySelector("#labels")!;
const keys = new Set<string>();
const held = (code: string, arrow: string) => Number(keys.has(code) || keys.has(arrow));
const movement = ["KeyW", "KeyS", "KeyA", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"];
type View = Point & {
  target: Fighter; face: Point; tag: HTMLElement; bubble: HTMLElement;
  stabs: EncounterState["slashes"];
};
const players = new Map<Hero, View>();
let self: Hero;
let stopped = false;
let encounter: EncounterState;
let left = 0, top = 0;
let firing = false, nextBolt = 0;
const skillKeys = new Map<string, Skill>([
  ["Digit1", "burst"], ["KeyQ", "burst"], ["Digit2", "defend"], ["KeyE", "defend"],
  ["Digit3", "sustain"], ["Digit4", "ultimate"], ["KeyR", "link"], ["Space", "dodge"]
]);
let arenaView = false;
let pointer: Point | undefined;

function tag(text: string, style = "") {
  const el = document.createElement("div");
  el.className = `label ${style}`;
  el.textContent = text;
  labels.append(el);
  return el;
}
const innkeeper = tag("Maribel");
const sprout = tag("Mossprout");
const gate = tag("", "gate");
const fade = document.getElementById("fade")!;
let traveling = false;
let pending: Fighter[] | undefined;
portrait(document.querySelector<HTMLCanvasElement>("#fox")!);
let socket: WebSocket;
let resume: string | undefined;
let deadline = 0, retryTimer = 0;
let leaving = false, holdingT = false;
function send(message: object) {
  if (!stopped && socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
}
const gear = setupBag(send, stop);
const social = setupSocial(send, stop);
const picker = document.querySelector<HTMLDialogElement>("#picker")!;
const characters = document.getElementById("characters")!;
const availability = document.getElementById("availability")!;
const pickerTitle = document.getElementById("pickerTitle")!;
const account = document.querySelector<HTMLFormElement>("#account")!;
const username = document.querySelector<HTMLInputElement>("#username")!;
const password = document.querySelector<HTMLInputElement>("#password")!;
const customize = document.getElementById("customize")!;
const originChoice = document.querySelector<HTMLSelectElement>("#origin")!;
const speciesChoice = document.querySelector<HTMLSelectElement>("#species")!;
for (const origin of origins) originChoice.add(new Option(origin, origin));
for (const species of animalSpecies) speciesChoice.add(new Option(species, species));
const cloak = document.querySelector<HTMLSelectElement>("#cloak")!;
const starter = document.querySelector<HTMLSelectElement>("#starter")!;
for (const color of Object.keys(cloaks)) cloak.add(new Option(color, color));
function preview() {
  if (!isCloak(cloak.value)) throw new Error("Unknown cloak color.");
  if (!isWeapon(starter.value)) throw new Error("Unknown weapon.");
  const origin = originChoice.value, species = speciesChoice.value;
  if (!isOrigin(origin) || !isSpecies(species)) throw new Error("Invalid character origin or species.");
  document.getElementById("speciesChoice")!.hidden = origin !== "Animal Folk";
  const sprite = heroSprite(cloak.value, starter.value, {}, appearanceFor(origin, species));
  document.getElementById("preview")!.replaceChildren(sprite);
}
originChoice.onchange = speciesChoice.onchange = cloak.onchange = starter.onchange = preview;
const switchAccount = document.getElementById("switchAccount")!;
const signOut = document.getElementById("signOut")!;
function showAccount(register: boolean) {
  account.hidden = false;
  account.reset();
  pickerTitle.textContent = register ? "Create your account" : "Welcome back";
  customize.hidden = !register;
  if (register) preview();
  document.getElementById("requirements")!.hidden = !register;
  password.autocomplete = register ? "new-password" : "current-password";
  account.querySelector("button")!.textContent = register ? "Create account and play" : "Sign in";
  switchAccount.textContent = register ? "Already registered? Sign in" : "Create account";
  availability.textContent = register ? "Your nickname will appear above your character and in chat." : "Sign in to play your character.";
  username.focus();
}
switchAccount.onclick = () => showAccount(!!customize.hidden);
account.onsubmit = event => {
  event.preventDefault();
  if (account.inert || socket.readyState !== WebSocket.OPEN) return;
  const register = !customize.hidden;
  const length = Array.from(password.value).length;
  if (register && (length < 5 || length > 15)) {
    availability.textContent = "Use a password of 5–15 characters.";
    password.focus();
    return;
  }
  account.inert = true;
  availability.textContent = register ? "Creating account…" : "Signing in…";
  const action = register ? {
    type: "register", cloak: cloak.value, weapon: starter.value, origin: originChoice.value,
    ...(originChoice.value === "Animal Folk" ? { species: speciesChoice.value } : {})
  } : { type: "login" };
  send({ ...action, username: username.value, password: password.value, reconnect: true });
  password.value = "";
};
signOut.onclick = () => location.reload();
const cards = new Map(heroes.map(name => {
  const button = document.createElement("button");
  button.disabled = true;
  const title = document.createElement("strong");
  title.textContent = name;
  const status = document.createElement("span");
  button.append(title, status);
  button.onclick = () => {
    characters.inert = true;
    send({ type: "join", name, reconnect: true });
  };
  characters.append(button);
  return [name, { button, status }];
}));
picker.oncancel = event => event.preventDefault();
picker.showModal();

function chat(name: string, text: string, party = false) {
  const line = document.createElement("div");
  const sender = document.createElement("b");
  sender.textContent = `${party ? "[Party] " : ""}${name}: `;
  if (party) line.className = "private";
  line.append(sender, text);
  messages.append(line);
  if (messages.childElementCount > 50) messages.firstElementChild?.remove();
  messages.scrollTop = messages.scrollHeight;
}
function meter(id: string, title: string, value: number, max: number) {
  const fill = document.getElementById(id)!;
  fill.style.width = `${value / max * 100}%`;
  fill.nextElementSibling!.textContent = `${title} ${value} / ${max}`;
}
function victory(message: Extract<Update, { type: "victory" }>) {
  const seconds = message.ticks / tickRate;
  document.getElementById("clearTime")!.textContent =
    `${message.difficulty} · ${Math.floor(seconds / 60)}:${(seconds % 60).toFixed(2).padStart(5, "0")}`;
  const support = (s: Score) => s.saved + s.healing + 25 * s.freed;
  const tbody = results.querySelector("tbody")!;
  tbody.replaceChildren();
  for (const s of message.scores) {
    const row = tbody.insertRow();
    for (const value of [s.name, s.damage, s.rescues, s.combos, support(s)]) row.insertCell().textContent = String(value);
    row.title = `Blocked ${s.saved} · Healed ${s.healing} · Freed ${s.freed} · Dodges ${s.dodges} · Breaks ${s.breaks}`;
  }
  const awards: string[] = [];
  function award(title: string, points: (score: Score) => number) {
    const best = Math.max(...message.scores.map(points));
    if (best > 0) awards.push(`${title} · ${message.scores.filter(s => points(s) === best).map(s => s.name).join(", ")}`);
  }
  award("Teamwork MVP", s => support(s) + 35 * s.rescues + 10 * s.combos);
  award("Perfect Dodger", s => s.dodges);
  award("Stance Breaker", s => s.breaks);
  document.getElementById("honors")!.textContent = awards.join("\n");
  document.getElementById("earnings")!.textContent = message.rewards;
  document.getElementById("reward")!.hidden = true;
  results.hidden = false;
}
document.getElementById("closeResults")!.onclick = () => results.hidden = true;
defeat.oncancel = event => event.preventDefault();
respawnButton.onclick = () => {
  respawnButton.disabled = true;
  send({ type: "checkpoint" });
};
document.getElementById("stayDungeon")!.onclick = () => exitDungeon.close();
confirmExit.onclick = () => {
  confirmExit.disabled = true;
  send({ type: "exitDungeon" });
};

function showEncounter(me: Fighter, actors: Fighter[]) {
  const arena = inClearing(me);
  const practice = encounter.practice;
  const nearExit = !!me.hp && !practice && atDungeonExit(me);
  if (!nearExit && exitDungeon.open) exitDungeon.close();
  practicePanel.hidden = !practice;
  if (practice) {
    const instructions = {
      dodge: "Wait for the punch circle to nearly fill, then press Space. A confirmed DODGED completes the lesson.",
      roots: "Move out of the amber circle, dodge the roots, or attack your roots if caught.",
      share: "Gather at least two party members inside the purple circle before it fills.",
      combo: "After a friend's ranged special, use 1. Or follow three melee hits with a left click. Any weapon pairing works."
    };
    document.getElementById("practiceTitle")!.textContent = `Practice: ${practice.lesson}${practice.passed ? " · Complete!" : ""}`;
    document.getElementById("practiceHint")!.textContent = practice.passed ? "Well done! Repeat the lesson or end practice to return to the trail." :
      !arena ? "Enter the clearing together when ready. " + instructions[practice.lesson] : instructions[practice.lesson];
    for (const id of ["repeatPractice", "leavePractice"]) {
      document.querySelector<HTMLButtonElement>(`#${id}`)!.disabled = !!me.leader && me.leader !== me.name;
    }
  }
  for (const button of practiceChoices) button.disabled = !!me.leader && me.leader !== me.name;
  const danger = arena && me.hp > 0 && !practice?.passed && threatened(encounter, me);
  const targeted = arena && me.hp > 0 && encounter.prey === me.name && ["chase", "swing", "snare"].includes(encounter.phase);
  const hazard = arena && me.hp ? hazardHint(encounter, me) : "";
  dangerCue.hidden = !danger && !targeted && !hazard;
  dangerCue.textContent = danger ? "DANGER ON YOU · Move or dodge!" : hazard || "GUARDIAN TARGETING YOU";
  const staggered = arena && encounter.phase === "stagger";
  const almostBroken = arena && encounter.stance > 0 && encounter.stance <= encounter.maxStance * .2;
  staggerCue.hidden = !staggered && !almostBroken && !(arena && encounter.opening);
  staggerCue.textContent = staggered ? `STANCE BROKEN · ${(encounter.remaining / tickRate).toFixed(1)}s · Use 1 together!` :
    almostBroken ? "Stance almost broken · Coordinate skill 1!" :
    `ROOTS EXPOSED · ${(encounter.opening / tickRate).toFixed(1)}s · +50% stance damage`;
  if (me.defeated) {
    if (!defeat.open) {
      stop();
      gear.inventory.close();
      social.dialog.close();
      story.close();
      lesson.close();
      results.hidden = true;
      respawnButton.disabled = false;
      defeat.showModal();
    }
    document.getElementById("defeatTitle")!.textContent = encounter.phase === "idle" ? "Attempt failed" : "You were defeated";
    document.getElementById("defeatHint")!.textContent = encounter.phase === "idle"
      ? "No adventurers remain standing. Regroup on the safe trail, then enter when you are ready."
      : "Your rescue is unavailable. Other adventurers can continue fighting while you return to the safe trail.";
  } else defeat.close();
  const woods = me.map === "forest";
  gear.setCombat(arena && encounter.phase !== "rest");
  innkeeper.hidden = woods;
  sprout.hidden = !woods || arena;
  gate.hidden = arena && (!!practice || !me.hp);
  gate.classList.toggle("nearExit", nearExit);
  if (arena) gate.textContent = nearExit ? "[T] Exit Dungeon" : "← Dungeon exit";
  boss.hidden = health.hidden = document.getElementById("skills")!.hidden = !arena;
  locationPanel.hidden = document.getElementById("controls")!.hidden = document.getElementById("task")!.hidden = arena;
  canvas.classList.toggle("fighting", arena);
  if (arenaView !== arena) {
    arenaView = arena;
    resize();
  }
  document.getElementById("sky")!.classList.toggle("wounded", !!me.hurt);
  if (!arena) {
    locationPanel.querySelector(".title")!.textContent = woods ? "Whisperwood" : "Evervale";
    const modifiers = encounter.arena.modifiers;
    locationPanel.querySelector(".subtitle")!.textContent = woods ? `Trail · ${practice ? "Practice" : encounter.difficulty}${modifiers.length ? " · " + modifiers.join(" + ") : ""}` : "Town Square";
    document.getElementById("modifiers")!.textContent = modifierHint(modifiers);
    for (const mode of modes) {
      mode.disabled = !!me.leader && me.leader !== me.name;
      mode.setAttribute("aria-pressed", String(mode.dataset.mode === encounter.difficulty));
    }
    document.getElementById("clue")!.hidden = woods;
    gate.textContent = woods ? "↓ Evervale" : "↑ Whisperwood";
    trail.textContent = woods ? modifierHint(modifiers) || "↑ Mossprout & Guardian · ↓ Town" : "↑ Whisperwood · North of the fountain";
    if (!woods && Math.abs(me.x) > 21 && me.y < -175) trail.textContent = `${me.x > 0 ? "←" : "→"} Follow the treeline to the trail`;
    return;
  }
  health.textContent = `HP ${me.hp}/${me.stats.maxHP}${me.rescueSpent ? " · No rescue" : ""}`;
  health.style.setProperty("--hp", `${100 * me.hp / me.stats.maxHP}%`);
  health.classList.toggle("low", me.hp <= me.stats.maxHP * .3);
  const size = encounter.groupSize;
  const group = size > 1 ? ` · ${size === 2 ? "Duo" : `${size} players`}` : "";
  const mode = practice ? "Practice Guardian · No rewards" : encounter.difficulty === "Normal" ? "Forest Guardian" : `${encounter.difficulty} Guardian`;
  bossName.textContent = `${mode}${encounter.eclipse ? " · ECLIPSE" : encounter.rage ? " · RAGE" : ""}${group}`;
  boss.classList.toggle("rage", encounter.rage);
  meter("life", encounter.vulnerability ? `+${encounter.vulnerability}% DMG · HP` : "HP", encounter.hp, encounter.maxHP);
  meter("stance", "Stance", encounter.stance, encounter.maxStance);
  const seconds = (ticks: number) => `${Math.ceil(ticks / tickRate)}s`;
  const melee = weapons[me.weapon].melee;
  const outOfReach = melee && distance(me, encounter.guardian) > meleeRange;
  const hint = outOfReach ? "Move inside the dashed ring!" : "Aim for the glowing heart";
  const slam = encounter.attack === "slam";
  const status = {
    idle: "Awakening…",
    snare: encounter.prey === self ? "Roots under you! Move or press Space!" : `Root Prison targeting ${encounter.prey} · Move clear!`,
    prison: `Break ${encounter.prey}'s roots! · ${seconds(encounter.remaining)}`,
    share: `Gather on ${encounter.prey} · ${seconds(encounter.remaining)}`,
    chase: encounter.prey === self ? "Chasing you!" : `Chasing ${encounter.prey}`,
    swing: encounter.combo ? `Double slam ${encounter.combo}/2 · Sidestep!` : "Quick slam · Sidestep!",
    windup: `Shockwave · ${seconds(encounter.remaining)} · Find a green lane!`,
    wave: "Shockwave · Stay in green or dodge!",
    warning: `Giant root slam · ${seconds(encounter.remaining)} · Move or stagger!`,
    impact: encounter.combo === 1 ? "Move again!" : encounter.combo ? "Double slam!" : slam ? "Giant root slam!" : "Quick slam!",
    recover: hint, stagger: outOfReach ? hint : "Staggered · Double damage!",
    rest: `Victory! T at south exit or fight again in ${seconds(encounter.remaining)}`
  };
  const text = practice?.passed ? "Lesson complete · Repeat or end practice" :
    practice && encounter.phase === "recover" && practice.lesson !== "combo"
      ? `Next practice attempt in ${seconds(encounter.remaining)} · Get ready`
      : status[encounter.phase];
  if (phase.textContent !== text) phase.textContent = text;
  phase.classList.toggle("danger", ["warning", "swing", "snare", "windup", "share"].includes(encounter.phase));
  phase.classList.toggle("charged", slam && encounter.phase === "warning");
  updateSkills(me, encounter, actors);
}

async function changeMap() {
  traveling = true;
  stop();
  fade.hidden = false;
  await fade.animate([{ opacity: 0 }, { opacity: 1 }], 260).finished;
  // Apply the newest snapshot only under a fully opaque curtain.
  setState(pending!);
  pending = undefined;
  await fade.animate([{ opacity: 1 }, { opacity: 0 }], 320).finished;
  fade.hidden = true;
  traveling = false;
}
function receive(actors: Fighter[]) {
  const current = players.get(self)?.target;
  if (pending) pending = actors;
  else if (current && actors.some(p => p.name === self &&
      (p.map !== current.map || (p.arena !== current.arena && distance(p, current) > 15) ||
      (encounter.practice && inClearing(current) && !inClearing(p) && distance(p, current) > 15) ||
      (!current.hp && p.hp > 0 && !inClearing(p))))) {
    defeat.close();
    pending = actors;
    void changeMap();
  } else setState(actors);
}
function setState(actors: Fighter[]) {
  const me = actors.find(p => p.name === self)!;
  const map = me.map;
  social.update(me, actors, encounter.guardian);
  for (const [name, view] of players) {
    if (!actors.some(p => p.name === name)) {
      view.tag.remove();
      view.bubble.remove();
      clearTimeout(timers.get(name));
      timers.delete(name);
      players.delete(name);
    }
  }
  for (const actor of actors) {
    const previous = players.get(actor.name);
    if (previous) {
      if (actor.name === self && !actor.hp && previous.target.hp) stop();
      if (actor.name === self && previous.target.reviving && !actor.reviving) holdingT = false;
      if (previous.target.map !== actor.map || (actor.name === self && traveling) ||
          (inClearing(previous.target) && !inClearing(actor))) {
        previous.x = actor.x;
        previous.y = actor.y;
      }
      if (actor.name === self && inClearing(previous.target) && !inClearing(actor)) {
        firing = false;
        if (distance(previous.target, actor) > 15) {
          stop();
          chat("Mossprout", "You're safe! Head north to try again.");
        }
      }
      previous.target = actor;
    } else {
      const bubble = tag("", "bubble");
      bubble.hidden = true;
      players.set(actor.name, {
        x: actor.x, y: actor.y, target: actor, face: { x: 0, y: 1 }, stabs: [],
        tag: tag(actor.name, actor.name === self ? "me" : ""), bubble
      });
    }
    const view = players.get(actor.name)!;
    const suffix = actor.disconnected ? " · Offline" : !actor.hp ? " · Downed" : actor.root ? ` · Roots ${actor.root}` :
      actor.feedback ? ` · ${actor.feedback.text}` : actor.protection || actor.shield ? " · Shield" : actor.empowered ? " · Empowered" : "";
    view.tag.textContent = actor.name + suffix;
    view.tag.classList.toggle("ally", actor !== me && sameParty(actor, me));
    view.tag.classList.toggle("down", !actor.hp);
    view.tag.hidden = actor.map !== map;
    if (view.tag.hidden) view.bubble.hidden = true;
    view.stabs = encounter.slashes.filter(s => s.owner === actor.name && s.age > 0).sort((a, b) => a.age - b.age);
    if (actor.name === self) showEncounter(actor, actors);
  }
  const partners = actors.filter(a => a !== me && sameParty(me, a) && a.hp && !a.disconnected);
  const marked = partners.find(a => a.mark), exposed = partners.find(a => a.exposed === 3);
  const sync = partners.find(a => a.sync && a.syncLeader === me.leader);
  const cue = me.energy >= ultimateMeter.full && sync && !encounter.practice
    ? `4 · Sync with ${sync.name} · ${(sync.sync / tickRate).toFixed(1)}s`
    : encounter.event?.text ?? (!me.comboDelay && marked ? `1 · Trigger ${marked.name}'s Mark` :
    !me.comboDelay && exposed ? `Click · Trigger ${exposed.name}'s Exposed` : "");
  comboCue.hidden = !cue;
  comboCue.textContent = cue;
}
const timers = new Map<Hero, number>();
const numbers: (Point & { element: HTMLElement; start: number })[] = [];
const impacts: { hit: Damage; effect: SkillImpact; start: number }[] = [];
let lane = 0;
function damage(hits: Damage[]) {
  const local = players.get(self);
  if (!local || !inClearing(local.target)) return;
  for (const hit of hits) {
    if (hit.effect && (!simpleEffects.checked || hit.source === self)) {
      impacts.push({ hit, effect: hit.effect, start: performance.now() });
    }
    if (ownNumbers.checked && hit.source !== self) continue;
    const text = hit.incoming ? `−${hit.amount}` : `${hit.critical ? "CRIT " : ""}${hit.amount}`;
    const element = tag(text, `damage ${hit.incoming ? "taken" : hit.critical ? "critical" : ""}`);
    if (hit.source !== self) element.classList.add("other");
    const offset = hit.incoming ? 0 : lane++ % 5 - 2;
    numbers.push({ x: hit.x + 27 * offset, y: hit.y - (hit.incoming ? 5 : 32 + 10 * (lane % 2)),
      element, start: performance.now() });
  }
}
function combat(cues: CombatCue[]) {
  const local = players.get(self);
  if (!local || !inClearing(local.target)) return;
  for (const cue of cues) {
    if (cue.name !== self && cue.kind === "defence") continue;
    const element = tag(cue.text, `damage combat-cue ${cue.kind}`);
    numbers.push({ x: cue.x, y: cue.y - 36 - 12 * (lane++ % 3), element, start: performance.now() });
  }
}
function onMessage(event: MessageEvent) {
  const message: Update = JSON.parse(event.data);
  if (stopped && message.type !== "welcome") {
    if (message.type === "error") socket.close();
    return;
  }
  switch (message.type) {
    case "account":
      picker.querySelector(".subtitle")!.textContent = "Evervale · Private playtest";
      showAccount(false);
      break;
    case "full": {
      account.inert = false;
      const nickname = username.value;
      showAccount(false);
      username.value = nickname;
      password.focus();
      availability.textContent = `${message.registered ? "Account created. " : ""}All ${playerLimit} spots are full. Sign in when a spot opens.`;
      break;
    }
    case "roster":
      picker.querySelector(".subtitle")!.textContent = "Evervale · Local playtest";
      pickerTitle.textContent = "Choose your adventurer";
      characters.hidden = document.getElementById("localHint")!.hidden = false;
      for (const { name, level, weapon, appearance, inUse } of message.characters) {
        const { button, status } = cards.get(name)!;
        button.querySelector("canvas")?.remove();
        button.prepend(heroSprite(starterCloak(name), weapon, {}, appearance));
        button.disabled = inUse;
        status.textContent = `${weapons[weapon].name}\nLv. ${level} · ${inUse ? "In use" : "Available"}`;
      }
      availability.textContent = message.characters.every(c => c.inUse)
        ? "Both are playing. Waiting for a free character…" : "Select a character to continue their adventure.";
      break;
    case "welcome":
      resume = message.resume;
      deadline = 0;
      stopped = false;
      notice.close();
      self = message.name;
      signOut.hidden = account.hidden;
      account.reset();
      picker.close();
      document.querySelector("#name")!.textContent = self;
      document.title = `${self} · Evervale`;
      input.disabled = sendButton.disabled = false;
      break;
    case "state":
      if (encounter && encounter.phase === "rest" && message.encounter.phase !== "rest") results.hidden = true;
      encounter = message.encounter;
      online.textContent = `${message.online} / ${account.hidden ? heroes.length : playerLimit} online`;
      invite.hidden = !account.hidden || message.online >= 2;
      receive(message.players);
      break;
    case "victory":
      victory(message);
      break;
    case "progress":
      document.getElementById("portrait")!.style.background = cloaks[message.profile.cloak].dark;
      portrait(document.querySelector<HTMLCanvasElement>("#fox")!, appearanceFor(message.profile.origin, message.profile.species));
      gear.update(self, message.profile, message.roll, message.notice);
      if (message.notice) chat("Rewards", message.notice);
      break;
    case "loot":
      gear.showResult(message.result);
      break;
    case "chat": {
      chat(message.name, message.text, message.channel === "party");
      if (message.channel === "party") break;
      const view = players.get(message.name);
      if (!view || view.tag.hidden) break;
      view.bubble.textContent = message.text;
      view.bubble.hidden = false;
      clearTimeout(timers.get(message.name));
      timers.set(message.name, window.setTimeout(() => view.bubble.hidden = true, 5500));
      break;
    }
    case "party":
      if (message.invitation !== undefined) social.invitation(message.invitation);
      chat("Party", message.text);
      break;
    case "damage":
      damage(message.hits);
      break;
    case "combat":
      combat(message.cues);
      break;
    case "error":
      if (picker.open) {
        characters.inert = false;
        account.inert = false;
        availability.textContent = message.text;
        if (!account.hidden) password.focus();
      } else if (exitDungeon.open) {
        exitHint.textContent = message.text;
        confirmExit.disabled = false;
      } else if (lesson.open) arenaHint.textContent = message.text;
      else if (gear.inventory.open) document.getElementById("equipHint")!.textContent = message.text;
      else chat("Town", message.text);
      break;
  }
}
function connect() {
  socket = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/`);
  socket.onopen = () => {
    if (resume) socket.send(JSON.stringify({ type: "resume", resume }));
  };
  socket.onmessage = onMessage;
  socket.onclose = offline;
}
function offline(event: CloseEvent) {
  if (leaving) return;
  stopped = true;
  stop();
  online.textContent = "Offline";
  input.disabled = sendButton.disabled = true;
  invite.hidden = true;
  signOut.hidden = true;
  picker.close();
  story.close();
  lesson.close();
  exitDungeon.close();
  gear.inventory.close();
  social.dialog.close();
  defeat.close();
  social.invitation(null);
  const info = notice.querySelector("p")!;
  if (!notice.open) notice.showModal();
  if (event.code === 1001 && !deadline) resume = undefined;
  if (resume && !deadline) deadline = Date.now() + reconnectSeconds * 1000;
  if (resume && Date.now() < deadline) {
    info.textContent = "Connection lost. Rejoining your adventure…";
    retryTimer = window.setTimeout(connect, 1000);
  } else {
    info.textContent = resume ? "Could not rejoin. Reconnect to sign in again." :
      event.reason || "Lost the village connection. Check that the server is running.";
  }
}
connect();
notice.oncancel = e => e.preventDefault();
notice.querySelector("button")!.onclick = () => location.reload();
function move() {
  if (socket.readyState !== WebSocket.OPEN || !self) return;
  const dx = held("KeyD", "ArrowRight") - held("KeyA", "ArrowLeft");
  const dy = held("KeyS", "ArrowDown") - held("KeyW", "ArrowUp");
  send({ type: "move", dx, dy });
}
function release() {
  if (holdingT) send({ type: "revive", target: null });
  holdingT = false;
}
function stop() {
  firing = false;
  release();
  if (!keys.size) return;
  keys.clear();
  move();
}
function nearby() {
  const me = players.get(self);
  if (!me || inClearing(me.target)) return;
  if (me.target.map === "town" && distance(me.target, maribel) <= talkRange) return story;
  if (me.target.map === "forest" && distance(me.target, mossprout) <= talkRange) return lesson;
}
function cast(skill: Skill) {
  const me = players.get(self);
  if (!me || !me.target.hp || holdingT || !inClearing(me.target) || stopped || encounter.phase === "rest") return;
  const x = pointer ? pointer.x * canvas.width / innerWidth - left - me.x : 0;
  const y = pointer ? pointer.y * canvas.height / innerHeight - top - me.y + 16 : -1;
  send({ type: "cast", skill, x, y: x === 0 && y === 0 ? -1 : y });
}
canvas.onpointermove = e => pointer = { x: e.clientX, y: e.clientY };
canvas.onpointerdown = e => {
  const me = players.get(self);
  if (!me || e.button !== 0 || stopped || traveling) return;
  input.blur();
  pointer = { x: e.clientX, y: e.clientY };
  const fighting = inClearing(me.target) && encounter.phase !== "rest";
  if (!fighting || e.shiftKey) {
    const x = e.clientX * canvas.width / innerWidth - left, y = e.clientY * canvas.height / innerHeight - top;
    const other = Array.from(players.values()).find(p => p !== me && p.target.map === me.target.map &&
      Math.abs(p.x - x) <= 14 && Math.abs(p.y - 15 - y) <= 18);
    if (other) social.open(other.target.name);
    return;
  }
  if (!me.target.hp || holdingT) return;
  firing = true;
  cast("bolt");
  nextBolt = performance.now() + 100;
};
window.addEventListener("pointerup", () => firing = false);
window.addEventListener("pointercancel", () => firing = false);
document.querySelector<HTMLFormElement>("#chat form")!.onsubmit = event => {
  event.preventDefault();
  const text = input.value.trim();
  if (text && socket.readyState === WebSocket.OPEN) {
    send({ type: "chat", text, channel: social.channel.value });
  }
  input.value = "";
  input.blur();
};
input.onfocus = stop;
story.querySelector("button")!.onclick = () => story.close();
document.getElementById("closeLesson")!.onclick = () => lesson.close();
for (const mode of modes) mode.onclick = () => {
  arenaHint.textContent = "";
  send({ type: "difficulty", difficulty: mode.dataset.mode });
};
for (const button of practiceChoices) button.onclick = () => {
  arenaHint.textContent = "";
  send({ type: "practice", lesson: button.dataset.lesson });
};
document.getElementById("leavePractice")!.onclick = () => {
  stop();
  send({ type: "practice", lesson: null });
};
document.getElementById("repeatPractice")!.onclick = () => {
  stop();
  send({ type: "practice", repeat: true });
};
window.addEventListener("keydown", event => {
  if (event.altKey || event.ctrlKey || event.metaKey || event.isComposing || stopped) return;
  if (event.target === input || event.target === social.channel) {
    if (event.key === "Escape") input.blur();
    return;
  }
  if (event.repeat || !self || traveling || defeat.open) return;
  if (exitDungeon.open) {
    if (event.code === "KeyT") confirmExit.click();
    if (event.code === "Escape") {
      event.preventDefault();
      exitDungeon.close();
    }
    return;
  }
  if (social.dialog.open) {
    if (event.code === "KeyP") social.dialog.close();
    return;
  }
  if (gear.inventory.open) {
    if (event.code === "KeyI") gear.inventory.close();
    return;
  }
  if (story.open || lesson.open) {
    if (event.code === "KeyT") (story.open ? story : lesson).close();
    return;
  }
  const skill = skillKeys.get(event.code);
  if (event.code === "KeyV" && results.querySelector("tbody")!.childElementCount) {
    results.hidden = !results.hidden;
  } else if (event.code === "Escape") {
    results.hidden = true;
  } else if (event.code === "KeyP") {
    social.open();
  } else if (event.code === "KeyI") {
    gear.bag.click();
  } else if (event.key === "Enter" && !(event.target instanceof HTMLAnchorElement || event.target instanceof HTMLButtonElement)) {
    event.preventDefault();
    input.focus();
  } else if (movement.includes(event.code)) {
    event.preventDefault();
    release();
    keys.add(event.code);
    move();
  } else if (skill) {
    event.preventDefault();
    cast(skill);
  } else if (event.code === "KeyT") {
    const target = social.nearest();
    if (target && !keys.size) {
      firing = false;
      holdingT = true;
      send({ type: "revive", target: target.name });
      return;
    }
    const me = players.get(self)?.target;
    if (me?.hp && !encounter.practice && atDungeonExit(me)) {
      stop();
      confirmExit.disabled = false;
      exitHint.textContent = "Combat continues while you decide.";
      exitDungeon.showModal();
      return;
    }
    const dialog = nearby();
    if (!dialog) return;
    stop();
    arenaHint.textContent = "";
    dialog.showModal();
    if (dialog === story) document.querySelector("#clue")!.textContent = "Rowan’s clue: the tree that drinks from two streams";
  }
});
window.addEventListener("keyup", e => {
  if (e.code === "KeyT") release();
  if (keys.delete(e.code)) move();
});
window.addEventListener("blur", stop);
window.addEventListener("pagehide", () => {
  leaving = true;
  clearTimeout(retryTimer);
  socket.close(1000);
});
window.addEventListener("pageshow", event => { if (event.persisted) location.reload(); });

let arenaTop = 0;
function resize() {
  // Reserve screen pixels for the HUD and world units for the Guardian's upper body.
  const header = innerHeight <= 560 ? 116 : 142;
  const compact = innerWidth <= 830;
  const skillSpace = innerWidth <= 510 ? 140 : compact ? 119 : 85;
  const footer = skillSpace + (compact && !practicePanel.hidden ? practicePanel.offsetHeight + 6 : 0);
  const zoom = arenaView ? Math.min(innerWidth / (2 * clearing.width + 70),
    Math.max(100, innerHeight - header - footer) / (clearing.entrance - clearing.north + 80)) :
    Math.max(innerWidth / 740, innerHeight / 460, Math.min(innerWidth / 572, innerHeight / 332), 1);
  canvas.width = Math.round(innerWidth / zoom);
  canvas.height = Math.round(innerHeight / zoom);
  arenaTop = (header - footer) / (2 * zoom) - (clearing.north + clearing.entrance) / 2 + 22;
  ctx.imageSmoothingEnabled = false;
}
window.addEventListener("resize", resize);
resize();
let last = performance.now();
function frame(now: number) {
  requestAnimationFrame(frame);
  if (stopped) return;
  const blend = 1 - Math.exp(-(now - last) / 30);
  last = now;
  for (const p of players.values()) {
    const target = p.target;
    p.x += (target.x - p.x) * blend;
    p.y += (target.y - p.y) * blend;
    if (target.dx || target.dy) p.face = { x: target.dx, y: target.dy };
  }
  const local = players.get(self);
  const focus = local ?? { x: 0, y: 22 };
  if (firing && local && !local.target.bolt && !local.target.dodge &&
      (!local.target.ultimate || local.target.root || local.target.counter) && now >= nextBolt) {
    cast("bolt");
    nextBolt = now + 100;
  }
  const map = local?.target.map ?? "town";
  const approach = map === "forest" ? Math.min(1, Math.max(0, (focus.y + 228) / (clearing.entrance + 228))) : 0;
  left = Math.round(canvas.width / 2 - focus.x * (1 - approach));
  const clearingTop = arenaView ? arenaTop : -(clearing.north + clearing.entrance) / 2 - 12;
  top = Math.round(canvas.height / 2 + (18 - focus.y) * (1 - approach) + clearingTop * approach);
  function label(element: HTMLElement, p: Point, lift: number) {
    element.style.left = `${(left + p.x) * 100 / canvas.width}%`;
    element.style.top = `${(top + p.y - lift) * 100 / canvas.height}%`;
  }
  ctx.setTransform(1, 0, 0, 1, left, top);
  ground(ctx, now, map);
  if (map === "forest" && arenaView && encounter.phase !== "rest") drawArena(ctx, encounter);
  const obscuring = map === "forest" && Array.from(players.values()).some(p =>
    p.target.map === map && p.y < encounter.guardian.y && p.y > encounter.guardian.y - 80 &&
    Math.abs(p.x - encounter.guardian.x) < 52);
  const draw = map === "town" ? objects(ctx, focus, now)
    : creatures(ctx, encounter, now, !!local && weapons[local.target.weapon].melee && inClearing(local.target), obscuring, local?.target, reducedMotion.matches);
  if (arenaView) label(gate, dungeonExit, 0);
  else label(gate, gates[map], map === "town" ? 43 : -36);
  label(sprout, mossprout, distance(focus, mossprout) < 38 ? 58 : 35);
  if (map === "town") draw.push({ y: maribel.y, paint: () => person(ctx, maribel.x, maribel.y, "Maribel", now, false, { x: 0, y: 1 }) });
  label(innkeeper, maribel, 54);
  for (const [name, p] of players) {
    if (p.target.map !== map) continue;
    if (name === self && inClearing(p.target)) {
      ctx.save();
      ctx.strokeStyle = "#071d28";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, 15, 7, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = "#affff5";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }
    const simplify = simpleEffects.checked && name !== self;
    if (!simplify && p.target.weapon === "sword" && p.target.casting?.bloom) {
      rally(ctx, p, p.target.casting.age, reducedMotion.matches);
    }
    if ((p.target.ultimate || p.target.riposte) && !simplify) abilityEffect(ctx, p, p.target, encounter.guardian, reducedMotion.matches);
    if (p.target.barrier || p.target.shadow || p.target.perfect || p.target.dodge) aura(ctx, p, p.target, now, p.face);
    if (local?.target.link && p !== local && p.target.link && sameParty(local.target, p.target)) {
      ctx.save();
      ctx.strokeStyle = "#8bffdf";
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 3]);
      ctx.lineDashOffset = -now / 80;
      ctx.beginPath();
      ctx.moveTo(local.x, local.y - 14);
      ctx.lineTo(p.x, p.y - 14);
      ctx.stroke();
      ctx.restore();
    }
    draw.push({ y: p.y, paint: () => {
      ctx.save();
      if (p.target.dodge || p.target.disconnected) ctx.globalAlpha = .5;
      if (!p.target.hp) {
        ctx.translate(p.x - 14, p.y - 10);
        ctx.rotate(Math.PI / 2);
        ctx.translate(-p.x, -p.y);
      } else if (p.target.protection || p.target.shield) {
        ctx.strokeStyle = "#83fffb";
        ctx.beginPath();
        ctx.ellipse(p.x, p.y - 15, 18, 23, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      person(ctx, p.x, p.y, p.target.cloak, now, !!(p.target.dx || p.target.dy) && !p.target.root, p.face, p.target.weapon, p.target.appearance,
        simplify ? [] : p.stabs, simplify ? null : p.target.casting, p.target,
        !simplify && !reducedMotion.matches ? p.target.ultimate?.age ?? p.target.riposte : 0, reducedMotion.matches);
      ctx.restore();
    } });
    const lift = !p.target.hp ? 20 : weapons[p.target.weapon].melee && inClearing(p.target) ? 52 : 38;
    const below = arenaView && p.y >= encounter.guardian.y && p.y - encounter.guardian.y < lift + 70 &&
      Math.abs(p.x - encounter.guardian.x) < 100;
    p.tag.classList.toggle("below", below);
    label(p.tag, p, below ? -12 : lift);
    if (!p.bubble.hidden) label(p.bubble, p, lift + 3 + 28 * canvas.height / innerHeight);
  }
  draw.sort((a, b) => a.y - b.y);
  for (const part of draw) part.paint();
  if (map === "forest") bolts(ctx, encounter, simpleEffects.checked ? self : undefined, reducedMotion.matches);
  for (let i = impacts.length - 1; i >= 0; i--) {
    const { hit, effect, start } = impacts[i]!;
    const caster = players.get(hit.source);
    const age = Math.max(0, now - start) / (effect.kind === "verdant" ? 540 : 320);
    if (age >= 1 || !arenaView || !caster || !inClearing(caster.target)) impacts.splice(i, 1);
    else skillImpact(ctx, hit, effect, caster, age, reducedMotion.matches);
  }
  for (let i = numbers.length - 1; i >= 0; i--) {
    const n = numbers[i]!, age = (now - n.start) / (n.element.classList.contains("combat-cue") ? 1400 : 850);
    if (age >= 1 || map !== "forest") {
      n.element.remove();
      numbers.splice(i, 1);
    } else {
      label(n.element, n, age * 28);
      n.element.style.opacity = String(Math.min(1, (1 - age) * 3));
    }
  }
  const dialog = nearby();
  prompt.hidden = !dialog || story.open || lesson.open;
  if (!prompt.hidden) prompt.querySelector("span")!.textContent = dialog === story ? "Talk to Maribel" : "Talk to Mossprout";
}
requestAnimationFrame(frame);
