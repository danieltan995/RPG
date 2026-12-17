import type { EncounterState, Fighter } from "./encounter.ts";
import { counterTicks, distance, dodgeTicks, inClearing, meleeRange, meter, rechargeTicks, sameParty,
  specialCooldown, spiritLink, tickRate, weapons, type Weapon } from "./world.ts";

// Each rune is a 12-pixel sprite: shadow, midtone and highlight.
const runes = {
  arrow: ["#80f9b9", "........****/.........*##/........*#*./.......*#*../......*#*.../.....*#*..../....*#*...../...*#*....../.**#*......./.***......../***........."],
  pierce: ["#c8fe67", "......*...##/......#..##./....*.#.*#../.....*#*#.../...**###**../....*#**..../...*#.#.*.../..*#..#...../.*#...*...../#*.........."],
  focus: ["#a4ec80", "....****..../..**.##.**../.*...##...*./.*........*./*....**....*/###.*##*.###/###.*##*.###/*....**....*/.*........*./.*...##...*./..**.##.**../....****...."],
  verdant: ["#9cfa8e", ".........**#/......***##*/....**#*##**/...****##***/..**#*##***./..***##*#**./..**##****../..*##****.../..##***...../.*#........./.*.........."],
  rain: ["#9affbb", "..#...#...#./..#...#...#./..#...#...#./..#...#...#./.*#*..#..*#*/.*#*..#..*#*/..*...#...*./.....*#*..../.....*#*..../......*....."],
  sword: ["#bcdfff", ".....##...../....*##*..../....*##*..../....*##*..../....*##*..../....*##*..../....*##*..../..*..##..*../..**####**../.....**...../.....##....."],
  bash: ["#ffa94d", "....*..*..../.*...**...*./..*......*../...######.../..#******#../..#**##**#../..#**##**#../...#****#.../....#**#..../.....##....."],
  rally: ["#ffe783", ".*........../.#########../.#*******#../.#***#***#../.#**###**#../.#***#***#../.#*******#../.#########../.#........../.#........../.#.........."],
  lion: ["#ffd15c", ".*...**...*./.**.####.**./.*##****##*./.*#**##**#*./**#**##**#**/*#*######*#*/**#**##**#**/.*#**##**#*./..*#*##*#*../...*####*.../.....**....."],
  bolt: ["#62dbff", ".......xx.../......x*#x../.....x*##*x./....x*####x./..xx*####*x./....x*##*x../...x.xx*x.../..x...xx..../.....x....../...xx......./.xx........."],
  slash: ["#94efff", ".........x*#/........x*##/.......x*##x/......x*##x./.....x*##x../..#..*##x.../..*#*##x..../...*#*x...../..xx*#*...../.x*x..*...../#*x........."],
  burst: ["#ffbf45", ".....*....../..*..#..*.../...*x#x*..../...x*#*x..../..x*###*x.../*###***###*./..x*###*x.../...x*#*x..../...*x#x*..../..*..#..*.../.....*......"],
  flurry: ["#ffc360", "........#..#/....#..#*.#*/...#*.#*.#*x/..#*.#*.#*x./.#*.#*.#*x../.*.#*.#*x.../..#*.#*x..../.#*.#*x...../.*.#*x....../..#*x......./..*x........"],
  barrier: ["#6fc4ff", ".....##...../...##**##.../.##******##./.#**x##x**#./.#*xx##xx*#./.#*xx##xx*#./.x#*x##x*#x./..#**##**#../..x#*##*#x../...x####x.../.....##....."],
  step: ["#ce9bff", "........*.../.......*#*../..x.....*.../...*...##.../...#*...##../..x*#*...##./...#*...##../..*....##.../......##..../...x.##...../....**......"],
  bloom: ["#81ed90", "....x**x..../.x*x*##*x*x./.*#**##**#*./.x**####**x./..x*####*x../.x**####**x./.*#**##**#*./.x*x*##*x*x./....x**x..../..**.xx.**../...x****x..."],
  siphon: ["#ff8498", "........#.../.......##.../......#*x.../.....#*x..../..*..*x..*../.*#**xx**#*./.*########*./.x*######*x./..x*####*x../...x****x.../....xxxx...."],
  stars: ["#ffdc68", ".....#....../..*..#...*../....*#*...../...**#**..../.**#####**../...**#**..../....*#*...#./..*..#...*#*/.*...#....#./...x....*.../..x....*...."],
  shadows: ["#c2a0ff", "....*..*..../.*..****..*./.**######**./.**x*##*x**./..*######*../.*x*xxxx*x*./.*xx#xx#xx*./..*xxxxxx*../...**xx**.../..*######*../.xx******xx."],
  dodge: ["#65f6df", "..*....*..../..#*...#*.../...#*...#*../....#*...#*./.xx..#*...#*/....#*...#*./...#*...#*../..#*...#*.../..*....*..../.x....x....."],
  link: ["#73f7bc", ".......***../......*###*./.....*#xx#*./....*#xx.#*./....*x.#*#*./..***.x##*../.*##x.***.../*#*#.x*...../*#.xx#*...../*#xx#*....../.*###*....../..***......."]
} as const;
const bar = document.getElementById("skills")!;
const time = (ticks: number) => `${Math.ceil(ticks * 10 / tickRate) / 10}s`;

function slot(id: string, key: string) {
  const tile = document.createElement("div");
  tile.className = "skill";
  tile.id = id;
  tile.tabIndex = 0;
  tile.setAttribute("role", "group");
  const badge = document.createElement("kbd");
  badge.textContent = key;
  const icon = document.createElement("canvas");
  icon.width = icon.height = 12;
  icon.setAttribute("aria-hidden", "true");
  const name = document.createElement("b");
  const state = document.createElement("span");
  const track = document.createElement("i");
  const tip = document.createElement("small");
  tip.id = `${id}Help`;
  tip.setAttribute("role", "tooltip");
  tile.setAttribute("aria-describedby", tip.id);
  tile.append(badge, icon, name, state, track, tip);
  bar.append(tile);
  return {
    tile,
    describe(label: string, rune: keyof typeof runes, help: string) {
      name.textContent = label;
      tile.setAttribute("aria-label", `${key}: ${label}`);
      tip.textContent = help;
      const [color, pixels] = runes[rune];
      const ctx = icon.getContext("2d")!;
      ctx.clearRect(0, 0, 12, 12);
      pixels.split("/").forEach((row, y) => {
        for (const [x, pixel] of [...row].entries()) {
          if (pixel === ".") continue;
          ctx.fillStyle = pixel === "#" ? "#fff9d8" : color;
          ctx.globalAlpha = pixel === "x" ? .48 : 1;
          ctx.fillRect(x, y, 1, 1);
        }
      });
    },
    show(text: string, fraction: number, mode: "ready" | "wait" | "charge" | "active" | "locked") {
      if (state.textContent !== text) state.textContent = text;
      if (tile.dataset.mode !== mode) tile.dataset.mode = mode;
      track.style.setProperty("--fill", `${Math.max(0, Math.min(100, fraction * 100))}%`);
    }
  };
}
const basic = slot("basic", "Click"), burst = slot("burst", "1"), defense = slot("defend", "2");
const sustain = slot("sustain", "3"), ultimate = slot("ultimate", "4"), dodge = slot("evade", "Space");
const link = slot("spirit", "R");
const slots = [basic, burst, defense, sustain, ultimate, dodge, link];
let previous: Weapon | undefined;
let previousCooldown = 0;

function describe(weapon: Weapon, cooldown: number) {
  const kit = weapons[weapon];
  const icons = {
    magic: ["bolt", "burst", "barrier", "bloom", "stars"],
    daggers: ["slash", "flurry", "step", "siphon", "shadows"],
    bow: ["arrow", "pierce", "focus", "verdant", "rain"],
    sword: ["sword", "bash", "barrier", "rally", "lion"]
  } as const;
  const [attackIcon, burstIcon, defenseIcon, healIcon, ultimateIcon] = icons[weapon];
  const special = {
    magic: "Fire a heavy spell to break stance.", daggers: "Stay close and aim for three quick hits.",
    bow: "Piercing Arrow cuts through an ally's roots and continues flying.", sword: "Shield Bash deals heavy stance damage up close."
  }[weapon];
  const guard = {
    magic: `Arcane Barrier halves nearby damage for ${time(weapons.magic.defense.duration)}.`,
    daggers: "Shadow Step moves behind the Guardian and boosts your next hit by 50%.",
    bow: "Focus restores one dodge charge and boosts your next hit by 50%.",
    sword: `Guard draws the Guardian's chase and halves damage to you and nearby allies for ${time(weapons.sword.defense.duration)}.`
  }[weapon];
  basic.describe(kit.bolt.name, attackIcon,
    `Hold left click and aim at the heart. After a Perfect Dodge, attack within ${time(counterTicks)} for ${kit.counter.name}.`);
  burst.describe({ magic: "Burst", daggers: "Flurry", bow: "Pierce", sword: "Bash" }[weapon], burstIcon,
    `${special} ${time(cooldown)} cooldown. Also Q.`);
  defense.describe({ magic: "Barrier", daggers: "Step", bow: "Focus", sword: "Guard" }[weapon], defenseIcon,
    `${guard} ${time(kit.defense.cooldown)} cooldown. Also E.`);
  sustain.describe({ magic: "Bloom", daggers: "Siphon", bow: "Verdant", sword: "Rally" }[weapon], healIcon,
    `${kit.sustain.name}: ${"radius" in kit.sustain ? `heal yourself and nearby allies for ${kit.sustain.heal} HP` : `hit the Guardian to recover ${kit.sustain.heal} HP`}. ${time(kit.sustain.cooldown)} cooldown.`);
  ultimate.describe({ magic: "Downpour", daggers: "Shadows", bow: "Rain", sword: "Lionheart" }[weapon], ultimateIcon,
    `${kit.ultimate.name}: deal damage or help allies to charge. At 100%, unleash ${kit.ultimate.hits} hits. Cast within ${time(meter.syncTicks)} of a teammate to sync.`);
  dodge.describe("Dodge", "dodge", `Move or aim to dodge for ${time(dodgeTicks)}. Two charges, one returns every ${time(rechargeTicks)}. Dodge just before impact to counter.`);
  link.describe("Spirit Link", "link", `Combos, rescues and Perfect Dodges build shared Spirit. At 100%, use with a living teammate in the clearing to boost party damage, speed up skills 1 and 2 and heal nearby teammates for ${time(spiritLink.duration)}.`);
}

export function updateSkills(me: Fighter, fight: EncounterState, actors: Fighter[]) {
  const kit = weapons[me.weapon], cooldown = specialCooldown(me.sets.Whisperwood);
  if (previous !== me.weapon || previousCooldown !== cooldown) {
    describe(me.weapon, cooldown);
    previous = me.weapon;
    previousCooldown = cooldown;
  }
  link.tile.hidden = !me.leader;
  defense.tile.classList.toggle("shielded", !!me.barrier);
  dodge.tile.dataset.charges = String(me.charges);
  const paused = !me.hp ? "Down" : me.reviving ? "Rescue" : fight.phase === "rest" || fight.practice?.passed ? "Rest" : "";
  if (paused) {
    for (const item of slots) item.show(paused, 0, "locked");
    return;
  }
  const range = distance(me, fight.guardian);
  const far = kit.melee && range > meleeRange && !me.root;
  const blocked = me.dodge ? "Dodge" : me.root ? "Rooted" : "";
  function timed(item: typeof basic, ticks: number, total: number, reason = "", boost = 0) {
    // Each boosted tick clears one extra tick of cooldown until Link expires.
    const remaining = ticks - Math.min(boost, Math.floor(ticks / 2));
    if (ticks) item.show(time(remaining), 1 - ticks / total, "wait");
    else if (reason) item.show(reason, 1, "locked");
    else item.show("Ready", 1, "ready");
  }
  if (me.counter && !me.root) basic.show(range > kit.counter.range ? "Closer" : `Hit ${time(me.counter)}`, me.counter / counterTicks, "active");
  else if (me.ultimate && !me.root) basic.show("Casting", 0, "locked");
  else if (me.root) basic.show("Cut roots", 1, "active");
  else basic.show(me.dodge ? "Dodge" : far ? "Closer" : "Hold", 1 - me.bolt / kit.interval, far || me.dodge ? "locked" : "ready");
  timed(burst, me.burst, cooldown, me.dodge ? "Dodge" : far ? "Closer" : "", me.link);
  timed(defense, me.defense, kit.defense.cooldown, blocked, me.link);
  timed(sustain, me.sustain, kit.sustain.cooldown, blocked || (far && "damage" in kit.sustain ? "Closer" : ""));
  const energy = me.energy / meter.full;
  if (fight.practice) ultimate.show("Off", 0, "locked");
  else if (me.ultimate) ultimate.show("Casting", 1 - me.ultimate.age / (kit.ultimate.hits * kit.ultimate.interval), "active");
  else if (energy < 1) ultimate.show(`${Math.floor(energy * 100)}%`, energy, "charge");
  else timed(ultimate, 0, 1, blocked || (range > kit.ultimate.range ? "Closer" : ""));
  if (me.dodge) dodge.show("Safe", me.dodge / dodgeTicks, "active");
  else if (me.root) dodge.show("Rooted", 0, "locked");
  else dodge.show(me.recharge ? `+1 ${time(me.recharge)}` : "2 / 2", 1 - me.recharge / rechargeTicks, me.charges ? "ready" : "wait");
  if (me.leader) {
    if (me.link) link.show(`On ${time(me.link)}`, me.link / spiritLink.duration, "active");
    else if (me.spirit < 100) link.show(`${me.spirit}%`, me.spirit / 100, "charge");
    else {
      const ally = actors.some(a => a !== me && a.hp && a.arena === me.arena && inClearing(a) && sameParty(me, a));
      timed(link, 0, 1, me.dodge ? "Dodge" : ally ? "" : "Need ally");
    }
  }
}
