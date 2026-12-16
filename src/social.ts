import type { Fighter } from "./encounter.ts";
import { canRevive, clearing, distance, gates, inClearing, maribel, mossprout, partyLimit,
  reviveTicks, sameParty, tickRate, walkable, type Point, type Region } from "./world.ts";

const chart = document.querySelector<HTMLCanvasElement>("#minimap")!;
const pen = chart.getContext("2d")!;
const terrain = new Map<Region, ImageData>();

function minimap(me: Fighter, allies: Fighter[], guardian: Point) {
  const woods = me.map === "forest";
  const north = woods ? clearing.north : gates.town.y;
  const south = woods ? gates.forest.y : 264;
  const scale = Math.min((chart.width - 12) / (woods ? 2 * clearing.width : 824), (chart.height - 12) / (south - north));
  const cx = chart.width / 2, cy = (chart.height - (north + south) * scale) / 2;
  const background = terrain.get(me.map);
  if (background) pen.putImageData(background, 0, 0);
  else {
    pen.fillStyle = "#112824";
    pen.fillRect(0, 0, chart.width, chart.height);
    pen.fillStyle = "#436c51";
    for (let x = 0; x < chart.width; x++) {
      for (let y = 0; y < chart.height; y++) {
        const point = { map: me.map, x: (x - cx) / scale, y: (y - cy) / scale };
        if (walkable(point, { x: 0, y: 0 })) pen.fillRect(x, y, 1, 1);
      }
    }
    terrain.set(me.map, pen.getImageData(0, 0, chart.width, chart.height));
  }
  function dot(p: Point, color: string, size = 5) {
    const x = Math.round(cx + p.x * scale) - (size >> 1), y = Math.round(cy + p.y * scale) - (size >> 1);
    pen.fillStyle = "#091e21";
    pen.fillRect(x - 1, y - 1, size + 2, size + 2);
    pen.fillStyle = color;
    pen.fillRect(x, y, size, size);
  }
  dot(gates[me.map], "#ffcb60", 7);
  dot(woods ? mossprout : maribel, "#ffa1da");
  if (woods) {
    dot({ x: 0, y: clearing.entrance }, "#ffcb60");
    dot(guardian, "#ff574a", 7);
  }
  for (const ally of allies) {
    if (ally.map === me.map) dot(ally, ally.disconnected ? "#999" : ally.hp ? "#65faff" : "#ff9045", 7);
  }
  dot(me, "#ffffff");
}

export function setupSocial(send: (message: object) => void, stop: () => void) {
  const dialog = document.querySelector<HTMLDialogElement>("#party")!;
  const list = document.getElementById("partyList")!;
  const leave = document.getElementById("leave")!;
  const hud = document.getElementById("allies")!;
  const invite = document.getElementById("invitation")!;
  const channel = document.querySelector<HTMLSelectElement>("#channel")!;
  const prompt = document.getElementById("rescue")!;
  const progress = prompt.querySelector("progress")!;
  progress.max = reviveTicks;
  const checkpoint = document.getElementById("checkpoint")!;
  let me: Fighter;
  let players: Fighter[] = [];
  let selected: string | undefined;
  let invitedBy: string | null = null;
  let listKey = "", hudKey = "";

  function act(action: string, target?: string) {
    send({ type: "party", action, target });
    dialog.close();
  }
  function invitation(from: string | null) {
    invitedBy = from;
    invite.hidden = !from;
    invite.querySelector("span")!.textContent = from ? `${from} invited you to a party` : "";
  }
  for (const action of ["accept", "decline"]) {
    document.getElementById(action)!.onclick = () => {
      if (invitedBy) act(action, invitedBy);
    };
  }
  leave.onclick = () => act("leave");
  checkpoint.onclick = () => send({ type: "checkpoint" });
  document.getElementById("closeParty")!.onclick = () => dialog.close();
  document.getElementById("partyButton")!.onclick = () => open();
  channel.onfocus = stop;
  channel.onchange = () => channel.blur();

  function renderList() {
    const key = JSON.stringify(players.map(p => [p.name, p.leader, p.level, p.map, p.disconnected]));
    if (key === listKey) return;
    listKey = key;
    const members = players.filter(p => sameParty(p, me));
    document.getElementById("partyTitle")!.textContent = me.leader ? `Party · ${members.length}/${partyLimit}` : "Invite a friend";
    leave.hidden = !me.leader;
    list.replaceChildren();
    const others = players.filter(p => p !== me).sort((a, b) => Number(b.name === selected) - Number(a.name === selected));
    if (!others.length) list.textContent = "No other adventurers online yet.";
    for (const other of others) {
      const row = document.createElement("div");
      const name = document.createElement("span");
      const ally = sameParty(me, other);
      const status = other.disconnected ? "Reconnecting" : other.leader === other.name ? "Leader" :
        ally ? "Member" : other.leader ? "In a party" : other.map === "town" ? "Town" : "Forest";
      name.textContent = `${other.name} · Lv. ${other.level} · ${status}`;
      row.append(name);
      function button(label: string, action: string) {
        const btn = document.createElement("button");
        btn.textContent = label;
        btn.onclick = () => act(action, other.name);
        row.append(btn);
      }
      if (ally && me.name === me.leader) {
        if (!other.disconnected) button("Promote", "promote");
        button("Remove", "remove");
      } else if (!other.disconnected && !other.leader && (!me.leader || me.leader === me.name) && members.length < partyLimit) {
        button("Invite", "invite");
      }
      if (other.name === selected) row.className = "selected";
      list.append(row);
    }
  }
  function open(name?: string) {
    if (!me) return;
    stop();
    selected = name;
    listKey = "";
    renderList();
    dialog.showModal();
  }
  function nearest() {
    return players.filter(p => canRevive(me, p)).sort((a, b) => distance(me, a) - distance(me, b))[0];
  }
  function update(own: Fighter, actors: Fighter[], guardian: Point) {
    me = own;
    players = actors;
    if (dialog.open) renderList();
    channel.options[1]!.disabled = !me.leader;
    if (!me.leader && channel.value === "party") {
      document.querySelector<HTMLInputElement>("#chat input")!.value = "";
      channel.value = "village";
    }
    const allies = actors.filter(p => p !== me && sameParty(p, me));
    minimap(me, allies, guardian);
    const lines = allies.map(p => {
      const place = p.disconnected ? "Reconnecting" : !p.hp ? "Downed" : inClearing(p) ? "Clearing" :
        p.map === "forest" ? "Trail" : "Town";
      return [`${p.name === p.leader ? "★ " : ""}${p.name} · Lv. ${p.level}`, `${place} · ${p.hp}/${p.stats.maxHP} HP`];
    });
    const key = JSON.stringify(lines);
    if (key !== hudKey) {
      hudKey = key;
      hud.hidden = !allies.length;
      hud.replaceChildren();
      lines.forEach(([title, detail], i) => {
        const name = document.createElement("b");
        name.textContent = title!;
        const info = document.createElement("div");
        info.textContent = detail!;
        const p = allies[i]!;
        info.style.setProperty("--hp", `${100 * p.hp / p.stats.maxHP}%`);
        hud.append(name, info);
      });
    }
    const helper = allies.find(p => p.reviving?.target === me.name);
    const rescue = me.reviving ?? helper?.reviving;
    const target = nearest();
    const text = helper ? `${helper.name} is reviving you` : !me.hp ? "Downed · Wait for help or" :
      rescue ? `Reviving ${rescue.target} · Keep holding T` : target ? `Hold T · Revive ${target.name} (${reviveTicks / tickRate}s)` :
      me.protection ? `Protected · ${Math.ceil(me.protection / tickRate)}s` : "";
    prompt.hidden = !text || me.defeated;
    prompt.querySelector("span")!.textContent = text;
    progress.hidden = !rescue;
    progress.value = rescue?.ticks ?? 0;
    checkpoint.hidden = !!me.hp || !!helper;
  }
  return { open, dialog, channel, invitation, update, nearest };
}
