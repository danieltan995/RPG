# Evervale | Game design record

Evervale is an original, top-down pixel-art RPG for PC browsers. The long-term goal is a persistent public world where friends can roam independently, then meet to adventure, trade or build a home. A master farmer need not be a master fighter. **Give players reasons to play together, but never force them to.**

This document records the direction from brainstorming sessions 1–14, **not a list of shipped features**. See [the roadmap](ROADMAP.md) for the first build. Specific names, balance numbers, fees and timings not chosen by the player are tuning proposals.

## 1. The world and its players

- The starting hub is Evervale Town in a classic fantasy setting of forests, mines, castles, farms, ports and dungeons. The eventual world runs even when a particular friend is offline.
- Parallel pursuits: challenge monsters and bosses for rare loot, build and work a homestead, and collect and raise creatures. Merchants, bounty hunters, leaders and explorers are careers too. No permanent class or profession lock.
- A typical evening: harvest after logging in, sell produce, join a friend at a boss, trade materials with a crafter and return to decorate the house.

## 2. Art direction and identity

- Detailed pixel scenery with readable two-head-tall characters, expressive ears/tails and idle animation. Cozy amber windows and flowers in town contrast with deep green forests and luminous ruins. Eight-way overhead movement.
- Current playtest: choose Animal Folk, Human, Elf or Dwarf at creation or in Bag → Stats outside combat. Only Animal Folk choose a species at creation. The saved species returns when switching back. Origin changes are cosmetic and preserve progression.
- Long-term plan: add dragon folk and forest spirits, give each origin a distinct combat ability on cooldown, and move origin changes to a rare quest. Never restrict jobs or weapons by origin.
- Signature adventurer: red fox with tall black-tipped ears, white-tipped tail, moss cape, cream tunic and leather boots. Animal folk share Keen Senses: see attack areas before the usual warning. Encounters remain readable without it.
- Separate cosmetic wardrobe from gear stats; show the active weapon. Customize hair, colors, facial details and origin-specific features.

## 3. Combat and mastery

- WASD, mouse aim, click to attack. Light attacks allow movement; heavy ones require commitment. Universal dodge charges, equipment-specific blocking/parrying. Free basic attacks, cooldown skills, no mana or stamina bars.
- Prepare two equipment builds outside battle, four selected active skills per set from a mastery library. Swap on a short cooldown; preserve HP proportion, cooldowns and dodge charges. Example: twin daggers for mobility, bow for ranged pressure.
- Adventures award mastery points spendable on any weapon. Unlock moves and set-wide passives rather than per-skill evolution branches.
- Learnable boss patterns, visible warnings and a stance meter. Coordinated stance damage interrupts big moves. Allow solo breaks too. Shielding, healing and rescue abilities matter; let players decline forced allied movement.

## 4. Equipment, loot and risk

The v0.2.9 playtest rewards cooperation without requiring a particular party composition. Same-style and mixed-style pairs can both trigger combos and synchronized ultimates. Public Normal welcomes solo players and multiple parties; Hard and Nightmare isolate each party or solo attempt. Each encounter has its own shared roll. Contributors also receive personal currency and a separate equipment chance, including players who protect, heal or free others without landing the final hit. See [combat and rewards](./README.md#xp-and-guardian-loot) for current tuning.

Combat teaching uses confirmed defensive outcomes, personal hazard highlights and a visible stagger countdown rather than adding mandatory skills or roles. Root avoidance or release creates a short stance-breaking opportunity. Optional private lessons reuse the live attack rules for solo defence and party cooperation, but never grant progression rewards or defeat players.

### Balance and combat code

| To change | Start here |
|---|---|
| Weapon kits, counters, personal charge, Spirit Link, movement and recovery | [Player balance](./src/balance/player.ts) |
| Difficulty, party scaling, Rage, attack timing and damage | [Guardian balance](./src/balance/guardian.ts) |
| Mutation radii, effects, timings and incompatible pairs | [Arena balance](./src/balance/arena.ts) |
| Level curve, currencies, rarity probabilities, salvage and roll duration | [Progression balance](./src/balance/progression.ts) |
| Fighter creation, cooldowns, respawn and sliding | [Fighter lifecycle](./src/fighter.ts) |
| Personal charge and sync rules | [Abilities](./src/abilities.ts) |
| Hazard simulation and mutation selection | [Arena](./src/arena.ts) |
| Boss phases, hit resolution, support credit and lesson flow | [Encounter](./src/encounter.ts) |
| Hazard, counter and ultimate visuals | [Arena art](./src/arenaArt.ts) |
| Skill icons, help, charge meters and cooldown display | [Combat HUD](./src/combatHud.ts) |
| Origins, Animal Folk species, portraits and weapon poses | [Styles](./src/world.ts), [player art](./src/art.ts), [Stats selector](./src/bag.ts) |

Combat durations use 30 simulation ticks per second; loot roll expiry uses milliseconds. The server owns all hit, hazard and payout decisions. After tuning, run `npm test`. The encounter tests cover 72 Normal group simulations (2–10, party/public, two attack cadences, with/without ultimates). Preserve the 75–100s target and both Rage patterns. If adding a browser module, include it in the server's static asset allowlist.

- Common, Rare, Epic and Legendary. Roll both bonus types and values. A legendary signature changes play, e.g. a bow that summons an echoing spectral fox. Rare drops stay random without pity counters.
- Shared Need / Greed / Pass. Trust participants to decide, not their active gear. Highest roll in the highest participating category wins. One shared world-boss equipment pool for all meaningful contributors, including support. Visible rolls. Personal boss eggs are a separate exception.
- Trade until first equipped, then bind. Crafted gear is reliable up through high-quality Epic, below the best boss drops. Allow upgrades and repairs without transferring bound gear.
- High enhancements can lose a level on failure, with safe milestones; never destroy an item. Proposed cap +15, checkpoints +5/+10. Swap gems, add one enchantment and reroll one selected bonus slot while locking the others. Gradual wear through use; repair is a blacksmith service.

## 5. Progression

- Combat level 100 over months of regular play. Independent job levels. Scale stronger characters down automatically in low-level regions while preserving skills and playstyle. Dangerous destinations have no hard level gates.
- One saved build per weapon type. Each gets the same manual stat budget, four abilities and its own branching offense, defense, mobility and teamwork talents. Only active bonuses apply. STR, AGI, INT, VIT, DEX and LUK; Luck affects combat only, never market or drop rolls.
- Bank reset items from weekly quests to rewrite a build. Swapping existing builds costs nothing. Endgame: master more weapons and challenge harder boss patterns for rare rewards rather than endless stats.

## 6. Defeat and recovery

- Stay where downed while a connected party member is fighting. Hold **T** nearby for **2 seconds** to revive a teammate; movement, damage or release interrupts. Normal/Hard allow unlimited rescues; Nightmare allows one successful rescue per character per attempt. Restore 35% HP and 3 seconds of protection. No self-revival or companion rescue. Solo defeats and party wipes show a failure dialog; players explicitly return to the checkpoint through a fade instead of instantly teleporting. Successful rescuers earn public encounter credit alongside damage dealers.
- Future checkpoint costs (not in v0.2.0): spent supplies stay spent, a little extra durability wear and lose **2% of XP earned within the current level**, not 2% of the whole requirement. Never lose a level, inventory, gear, gold, mastery or profession progress. At level 100 no XP loss. Increase wear only in the hardest tiers.
- A dungeon wipe resets the boss to full health, not the dungeon; retry from outside the room. Public bosses keep fighting; run back from the shrine and rejoin immediately. Briefly retain disconnected combatants in-world with normal consequences and allow reconnection.

## 7. Work and discovery

- Gathering, production and knowledge professions include fishing, mining, herbalism, farming, husbandry, carpentry, smithing, cooking, alchemy, tailoring, jewelry, enchanting and taming. Practice levels the job; challenging work rewards more. Talent branches, earned tools, outfits and titles.
- Shared finite resource nodes, first come first served. Simple gathering with optional timing bonus, no penalty for skipping it.
- Experiment at a station. Invalid combinations preserve ingredients and yield a clue. Personally make each combination to record it, even when a friend shared it. Qualified known recipes always succeed. Instant batches, randomized rolls, better quality odds with skill.
- Every recipe works in town. Upgraded home stations can save materials. On the public order board customers deposit ingredients and a fee for an exact recipe and minimum rank. Show odds and disclose that workshop savings belong to the crafter. Deliver the first valid result and pay automatically. Permanent maker signature, verified order history, service ratings distinct from random quality.

## 8. Homes and farms

- Begin at the inn with private storage and a small garden. Buy a personal plot through the town gate. Visit by address. Connect premade rooms and decorate freely. One owner grants lasting build, farm and storage rights. Per-chest view/deposit/withdraw controls.
- Guests can shop offline, water crops for a small bonus and use designated public stations with their own supplies. No implicit household storage, harvest or building rights.
- Crops grow in real time, including offline, and wait when ripe. Hours for common crops, one or two days for valuable ones. Water and rain accelerate growth. All crops year-round; preferred seasons improve yield. Soil, fertilizer and care influence quality.
- Choose two parents at a breeding bench to inherit plant traits and discover mutations. Orchards, bees, ponds, festival orders and livestock. Animals stay healthy when neglected; feed for products and give attention for quality.
- Proposed automation boundary: sprinklers, stored feed and designated collection bins, but players choose and replant the next crop. No endless unattended production and sale loop.

## 9. Companions and travel

- Almost all wildlife is tameable. Feed shy creatures, challenge fierce ones and solve magical puzzles. Contributors each get an independent chance. Every eligible boss participant separately rolls for a rare miniature boss egg.
- Bring one optional helper from town. Select an automatic behavior such as Protect or Support. Temporary recovery on defeat. Levels unlock species skills; preserve the original tiny appearance after evolution.
- Breed for colors, patterns and personality, not superior base stats. Eggs trade; hatched and tamed companions do not. At home: roaming, play, habitats, occasional gifts and light chores within automation limits.
- Suitable grown companions double as mounts. Outside combat choose a ride separately; restore the adventure companion on dismount. Cruising plus sprint cooldown, two-player mounts by invitation, swimming, downhill gliding and cosmetic tack.

## 10. Economy

- One integer wallet: 100 copper = 1 silver, 100 silver = 1 gold. Savings vault with named goals separate from active spending. Start nearly penniless; repeatable jobs with borrowed supplies prevent dead ends. Varied daily requests refresh without banking. Ordinary NPC sale prices stay modest.
- Target a first homestead after 15–25 hours net of expenses. Example: 10 gold at 40–67 silver saved hourly. Treat this as a playtest hypothesis, not a fixed price.
- Global instant market, fixed listings, buy orders with buyer-selected partial fills, timed auctions with late-bid extensions. Suggested prices from comparable completed sales plus history. Propose 5% successful exchange fee vs 1% at home. Private swaps face-to-face, gifts by mail. Reserve commitments, settle once and keep a history.
- Buy and resell, source bulk NPC supply contracts, run optional NPC caravans or hire shopkeepers for departments. Missed contract: keep goods, no payout or extra loss. Currency sinks include upgrades, estate expansion, guild projects, conveniences and rotating luxury shops. Player transfers alone do not remove money.

## 11. Community

- Online status and privacy, whispers, local bubbles, emotes, friends, partner bonds and shared milestones. Travel normally with party map markers; no teleport to friends.
- Up to four per party via direct invite, with private chat and leader management. Future: leader-approved public board. Sync to the least advanced eligible quest stage; progress for eligible players, modest helper rewards, no loss of completed story.
- One player guild per character, 20 members, alliances. Hall, workshops, farm, pond, sanctuary, contracts, expeditions, multi-party raids, competitions and public works. Project-only donated gold. Rank-controlled chests with audit history.

## 12. Competition

- Peaceful world except mutually accepted duels, arenas and clearly marked optional frontier zones. Friendly duels end at 1 HP with restoration, no loss or ranking. Frontier capture points are temporary, seasonal and subject to ordinary wilderness defeat penalties; no item drops.
- Ranked duels, team arenas, guild objectives and cooperative dungeon time trials. Equalize power in PvP and ranked events. Exclusive winner effects only in ordinary PvE, never in ranked trials or PvP.

## 13. Exploration and shared time

- Large connected regions with short transitions at passes, ports and gates. Roads open regardless of level. Modest fares between discovered shrines. Evervale Town leads first to Whisperwood, its old mill and sleeping Forest Guardian. Future routes include Crystal Mines, Frostpeak Pass, Port Azure, islands and ruins.
- Shared 90-minute day/night cycle, 14 real days per season, 56 per year. Festivals and weather, conditional spawns, treasure maps, riddles, remote villages and spontaneous public encounters.
- Community restoration stays built on the server; seasonal upkeep offers fresh work. Preserve earlier scenes for newcomers without undoing public changes.

## 14. The Whispering Bell

An explorer traces the unfinished letter of a missing mentor, Rowan. The mills once carried messages between villages and forest spirits through the Whispering Current. A bell without a rope rings again. Something needs help.

The innkeeper Maribel points toward a tree drinking from two streams. An indignant Mossprout, a former miller and a suspicious squirrel in a blue hat complicate the trail. Beneath the watermill the Guardian is protecting something. Restore the signal to hear Rowan again.

Keep it warm, funny and hopeful. The central mystery is optional. Regions have independent stories. Offer combat, craft or exploration solutions where appropriate. Share encounters, then choose personal endings without splitting the world. NPC routines and weather/festival dialogue add life without compulsory relationship chores. Guidance level remains open.
