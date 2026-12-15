import { choices, describe, enhanced, enhanceCost, levelCap, levelHP, nextLevel, rankLimit, salvageValue,
  setCounts, sets, skillDamage, slots, stats, type Item, type Profile, type Roll } from "./rewards.ts";
import { heroSprite, itemIcon } from "./art.ts";
import { attackBonus, weapons, type Hero } from "./world.ts";

const inventory = document.querySelector<HTMLDialogElement>("#inventory")!;
const bag = document.querySelector<HTMLButtonElement>("#bag")!;
const reward = document.getElementById("reward")!;
const rollPanel = document.getElementById("roll")!;
const items = document.getElementById("items")!;
const details = document.getElementById("details")!;
const prevPage = document.querySelector<HTMLButtonElement>("#prevPage")!;
const nextPage = document.querySelector<HTMLButtonElement>("#nextPage")!;
const pageSize = 16;
const tabs = Array.from(inventory.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
const weaponButtons = inventory.querySelectorAll<HTMLButtonElement>("#weapons button");

function showTab(active: HTMLButtonElement) {
  for (const tab of tabs) {
    const selected = tab === active;
    tab.setAttribute("aria-selected", String(selected));
    tab.tabIndex = selected ? 0 : -1;
    document.getElementById(tab.getAttribute("aria-controls")!)!.hidden = !selected;
  }
}

function itemRow(item: Item) {
  const row = document.createElement("div");
  row.className = `item ${item.rarity} ${item.slot}`;
  const caption = document.createElement("div");
  caption.textContent = item.name;
  const detail = document.createElement("small");
  detail.textContent = `${item.rarity} · ${describe(item)}`;
  caption.append(detail);
  row.append(itemIcon(item), caption);
  return row;
}

function showEquipment(profile: Profile, gearButton: (item: Item) => HTMLButtonElement) {
  for (const button of weaponButtons) button.setAttribute("aria-pressed", String(button.id === profile.weapon));
  document.getElementById("weaponHint")!.textContent = profile.weapon === "daggers"
    ? "Close range · Q: Flurry · E: Shadow Step behind the Guardian and empower your next attack"
    : "Long range · Q: Burst · E: Arcane Barrier halves nearby damage for 4s";
  const loadout = document.getElementById("loadout")!;
  const model = document.getElementById("model")!;
  model.classList.toggle("daggers", profile.weapon === "daggers");
  model.replaceChildren(heroSprite(profile.cloak, profile.weapon, profile.equipped));
  loadout.replaceChildren(model);
  for (const slot of slots) {
    const holder = document.createElement("div");
    holder.className = "slot";
    const title = document.createElement("div");
    title.className = "subtitle";
    title.textContent = slot === "charm" ? "Neck · Charm" : slot;
    holder.append(title);
    loadout.append(holder);
    const item = profile.bag.find(i => i.slot === slot && i.id === profile.equipped[slot]);
    if (!item) {
      holder.append("Empty");
      continue;
    }
    title.append(gearButton(item));
    holder.append(itemRow(item));
    if (slot !== "charm" && slot !== "focus") continue;
    const icon = itemIcon(item);
    icon.className = slot;
    model.append(icon);
  }
}

function showStats(profile: Profile) {
  const { maxHP, power, stance } = stats(profile);
  const baseHP = levelHP(profile.level);
  const { bolt, burst, hits } = weapons[profile.weapon];
  const counts = setCounts(profile);
  const stanceBonus = attackBonus(profile.weapon, stance);
  function row(label: string, base: number, bonus: number) {
    const tr = document.createElement("tr");
    const name = document.createElement("th");
    name.scope = "row";
    name.textContent = label;
    tr.append(name);
    tr.insertCell().textContent = String(base);
    tr.insertCell().textContent = bonus ? `+${bonus}` : "0";
    tr.insertCell().textContent = String(base + bonus);
    return tr;
  }
  inventory.querySelector("#stats tbody")!.replaceChildren(
    row("Max HP", baseHP, maxHP - baseHP),
    row(`${bolt.name} damage`, bolt.damage, skillDamage(profile.weapon, "bolt", power, counts) - bolt.damage),
    row(`${burst.name} damage`, burst.damage * hits, (skillDamage(profile.weapon, "burst", power, counts) - burst.damage) * hits),
    row(`${bolt.name} stance damage`, bolt.stance, stanceBonus),
    row(`${burst.name} stance damage`, burst.stance * hits, stanceBonus * hits)
  );
  document.getElementById("statsHint")!.textContent = profile.weapon === "daggers"
    ? "Flurry totals all 3 hits. Each strike gains half your gear power and stance bonuses, rounded up."
    : "Base includes your level bonus. Stagger doubles spell damage.";
  const effects = {
    Guardian: ["+30 HP", "10% damage reduction", "2s shield on perfect dodge"],
    Whisperwood: ["+10% Q damage", "15% shorter Q cooldown", "Burst explodes for +50% damage"],
    Shadowleaf: ["+5% speed", "10% critical chance", "Perfect dodge empowers 3 attacks"]
  };
  document.getElementById("setBonuses")!.replaceChildren(...sets.map(set => {
    const line = document.createElement("div");
    line.append(`${set} (${counts[set]})`);
    effects[set].forEach((effect, i) => {
      const required = (i + 1) * 2;
      const note = document.createElement(counts[set] >= required ? "b" : "span");
      note.textContent = ` · ${required}: ${effect}`;
      line.append(note);
    });
    return line;
  }));
}

export function setupBag(send: (message: object) => void, stop: () => void) {
  let combat = false;
  let hideReward = 0, countdown = 0;
  let page = 0;
  let selected: string | undefined;
  let current: Profile;
  for (const button of weaponButtons) {
    button.onclick = () => {
      if (button.id !== current.weapon) send({ type: "weapon", weapon: button.id });
    };
  }
  tabs.forEach((tab, index) => {
    tab.onclick = () => showTab(tab);
    tab.onkeydown = event => {
      const step = event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0;
      if (!step) return;
      event.preventDefault();
      const next = tabs[(index + step + tabs.length) % tabs.length]!;
      showTab(next);
      next.focus();
    };
  });
  bag.onclick = () => {
    stop();
    showTab(tabs[0]!);
    inventory.showModal();
    tabs[0]!.focus();
  };
  document.getElementById("closeBag")!.onclick = () => inventory.close();
  inventory.onclose = () => bag.blur();
  prevPage.onclick = () => showPage(page - 1);
  nextPage.onclick = () => showPage(page + 1);

  function gearButton(item: Item) {
    const worn = current.equipped[item.slot] === item.id;
    const button = document.createElement("button");
    button.textContent = worn ? "Unequip" : "Equip";
    button.setAttribute("aria-label", `${button.textContent} ${item.name}`);
    button.disabled = combat;
    button.onclick = () => send({ type: worn ? "unequip" : "equip", id: item.id });
    return button;
  }

  function select(item: Item, button: HTMLButtonElement) {
    selected = item.id;
    items.querySelector('[aria-pressed="true"]')?.setAttribute("aria-pressed", "false");
    button.setAttribute("aria-pressed", "true");
    const row = itemRow(item);
    row.append(gearButton(item));
    const forge = document.createElement("div");
    forge.id = "forge";
    const enhance = document.createElement("button");
    enhance.textContent = item.rank >= rankLimit ? "Max +5" : `Enhance +${item.rank + 1} · ${enhanceCost(item)} essence`;
    enhance.disabled = combat || item.rank >= rankLimit || current.essence < enhanceCost(item);
    enhance.onclick = () => send({ type: "enhance", id: item.id });
    const salvage = document.createElement("button");
    salvage.textContent = `Salvage · +${salvageValue[item.rarity]} essence`;
    salvage.disabled = combat || current.equipped[item.slot] === item.id;
    salvage.onclick = () => {
      if (confirm(`Permanently dismantle ${item.rarity} ${item.name} +${item.rank} for ${salvageValue[item.rarity]} essence?`)) {
        send({ type: "salvage", id: item.id });
      }
    };
    forge.append(enhance, salvage);
    details.replaceChildren(row, forge);
  }

  function showPage(index: number) {
    page = index;
    const { bag, equipped } = current;
    const pages = Math.ceil(bag.length / pageSize);
    document.getElementById("pages")!.hidden = pages <= 1;
    document.getElementById("pageNumber")!.textContent = `${page + 1} / ${pages}`;
    prevPage.disabled = page === 0;
    nextPage.disabled = page + 1 >= pages;
    const end = bag.length - page * pageSize;
    const visible = bag.slice(Math.max(0, end - pageSize), end).reverse();
    items.replaceChildren();
    if (!visible.length) {
      details.textContent = "Help defeat the Forest Guardian to find your first reward.";
      return;
    }
    const active = visible.find(item => item.id === selected) ?? visible[0];
    for (const item of visible) {
      const button = document.createElement("button");
      const worn = equipped[item.slot] === item.id;
      button.className = `tile ${item.rarity}${worn ? " worn" : ""}`;
      button.title = `${item.name} · ${item.rarity} · ${describe(item)}${worn ? " · Equipped" : ""}`;
      button.setAttribute("aria-label", button.title);
      button.setAttribute("aria-pressed", "false");
      const bonus = document.createElement("span");
      bonus.textContent = `+${enhanced(item, item.power || item.health || item.stance)}`;
      button.append(itemIcon(item), bonus);
      button.onclick = () => select(item, button);
      items.append(button);
      if (item === active) select(item, button);
    }
  }

  function showRoll(roll: Roll | null, hero: Hero) {
    window.clearInterval(countdown);
    if (roll && rollPanel.hidden) inventory.close();
    rollPanel.hidden = !roll;
    if (!roll) return;
    document.getElementById("drop")!.replaceChildren(itemRow(roll.item));
    const vote = Object.hasOwn(roll.votes, hero) ? roll.votes[hero] : undefined;
    const buttons = choices.map(choice => {
      const button = document.createElement("button");
      button.textContent = choice;
      button.disabled = !!vote;
      button.classList.toggle("chosen", choice === vote);
      button.onclick = () => {
        buttons.forEach(b => b.disabled = true);
        send({ type: "vote", choice, id: roll.item.id });
      };
      return button;
    });
    document.getElementById("votes")!.replaceChildren(...buttons);
    document.getElementById("rollHint")!.textContent = vote ? `You chose ${vote}. ${Object.keys(roll.votes).length}/${roll.eligible.length} voted.`
      : "Need beats Greed. If everyone passes, a random contributor wins.";
    const refresh = () => {
      const seconds = Math.max(0, Math.ceil((roll.expires - Date.now()) / 1000));
      document.getElementById("time")!.textContent = `${seconds}s`;
    };
    refresh();
    countdown = window.setInterval(refresh, 250);
  }

  function update(hero: Hero, profile: Profile, roll: Roll | null, notice: string) {
    const { level, xp } = profile;
    const max = nextLevel(level);
    bag.disabled = false;
    document.getElementById("level")!.textContent = `Lv. ${level}`;
    document.getElementById("bagTitle")!.textContent = `${hero} · Level ${level}`;
    document.getElementById("wallet")!.textContent = `${profile.gold} gold · ${profile.essence} Guardian Essence${profile.halo ? " · Firefly Halo" : ""}${profile.crown ? " · Eclipse Crown" : ""}`;
    for (const fill of document.querySelectorAll<HTMLElement>(".experience span")) {
      fill.style.width = level === levelCap ? "100%" : `${100 * xp / max}%`;
      fill.nextElementSibling!.textContent = level === levelCap ? "Max level" : `${xp} / ${max} XP`;
    }
    showStats(profile);
    document.getElementById("bagCount")!.textContent = `Guardian finds · ${profile.bag.length}`;
    if (profile.bag.length !== current?.bag.length) {
      selected = undefined;
      page = 0;
    }
    current = profile;
    showEquipment(profile, gearButton);
    showPage(page);
    showRoll(roll, hero);
    if (notice) {
      reward.hidden = false;
      reward.textContent = notice;
      window.clearTimeout(hideReward);
      hideReward = window.setTimeout(() => reward.hidden = true, 4800);
    }
  }
  return {
    update, inventory, bag,
    setCombat(active: boolean) {
      if (active === combat) return;
      combat = active;
      if (active) inventory.close();
      for (const button of weaponButtons) button.disabled = active;
      if (current) {
        showEquipment(current, gearButton);
        showPage(page);
      }
      document.getElementById("equipHint")!.textContent = active ? "Leave combat to change gear." : "";
    }
  };
}
