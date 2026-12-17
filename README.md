# Evervale · Town Square and Whisperwood

Play with up to ten players in one world using [account mode](#private-account-mode-on-windows), or try the original two-fox picker with separate saves. Explore the square, chat and find Maribel's first clue. Stand next to Maribel under the gold **!** to speak to her.

## The Adventure Party · v0.2.0

- Press **P** or click another fox (**Shift+click** in combat) to invite a player. Invitations last 30 seconds. Choose **Accept** or **Decline**. A party holds four including the leader, who can invite, promote or remove members. Anyone can leave. Leadership passes automatically; a lone remaining member goes solo.
- The party panel shows teammates' level, location, health and connection status. The minimap shows you in white, nearby party members in cyan, downed allies in orange, NPCs in pink, entrances in gold and the Guardian in red. Teammates on the other map appear only in the panel.
- Select **Party** in chat for private messages. **Village** still reaches everyone online. Party messages are marked `[Party]` and never appear in speech bubbles.
- On a network drop, keep the tab open. The game automatically tries to rejoin for 20 seconds, retaining your world and party slots. Your fox stays in the world and can still take damage. Closing or refreshing the tab, signing out, expiry or a server restart ends the session. Parties are temporary.

## Try the Forest Guardian

Go around the fountain and follow the central road north. Walk between the marked gateposts to fade into Whisperwood. After arrival, press north again to meet Mossprout or enter the clearing beyond the pillars. Return via the **Evervale** gate south of Mossprout. The town and trail are safe.

- Ember starts with **Magic**. Aim at the moving heart and hold left click for blue, one-handed bolts. Press **1** (Q) for a golden, two-handed stance-breaking burst.
- Briar starts with **Twin daggers**. Step inside the dashed ring, aim at the heart and hold left click for alternating left and right stabs. **1** (Q) starts a three-hit flurry. Stay close: each hit checks your position and original aim, and dodging cancels remaining hits.
- Both styles have a three-second base Q cooldown. Emptying the stance bar stuns the Guardian and doubles damage for three seconds. Floating numbers show actual HP lost: white for normal hits, gold **CRIT** for stagger hits and red for damage taken.
- The Guardian runs as fast as a fox. It pursues whoever in the clearing dealt the most damage in the last five seconds, preferring the nearest fox on a tie. Watch the boss panel for its target. At close range it commits to a **Quick Slam** (0.5-second arm swing, 34 damage). Sidestep as the arm swings, then use the one-second cooldown to counterattack.
- **Phase 1:** even during a long chase it can stop to charge a **Giant Root Slam** (orange circles, 2.4 seconds, 60 damage). Charged slams never occur back-to-back. Breaking stance cancels either attack.
- **RAGE at 40% HP:** the Guardian turns red and charges a shockwave for 1.4 seconds. Stand in a green lane north, south, east or west of the Guardian, or dodge through the expanding red ring. It deals 40 damage at most once per player. The Guardian then chases and uses **Double Slam**: two 34-damage swings with separate half-second warnings. Move again when the second target locks. Running out of reach can cut the combo short. A stance break interrupts Rage attacks without ending Rage.
- Move clear of attack circles before their outlines fill or press **Space** near impact to dodge in your movement direction (toward the cursor if standing still). Dodging protects you for 0.4 seconds, with a bright outline, afterimages and a **DODGING** indicator. You have two charges; one returns every four seconds, shown on the recharge bar.
- The 500 by 348 clearing has a one-way barrier. Walk in at any time. To leave, approach the **south exit** at the bottom center, press **T**, then press **T** again or click **Exit Dungeon** to return to Mossprout. **Esc** or **Stay** cancels. Combat continues while you decide. You keep your party and difficulty, and teammates can keep fighting. Downed players can return to the trail or wait for a rescue; practice uses **End practice**.
- Normal is public across all parties and solo players. At zero HP, stay down while a connected party member is still fighting or choose **Return to trail**. Solo defeats, party wipes and exhausted Nightmare rescues show a defeat dialog instead of instantly teleporting. Select **Respawn at Mossprout** to return at full HP through a fade, then enter again when ready. Other living groups keep fighting; if nobody is left standing, the unfinished encounter resets.
- **Rescue:** stand beside a downed teammate and hold **T** for two seconds. Releasing T, moving, taking damage or losing focus interrupts the rescue. A revived fox gets 35% of maximum HP (rounded up) and three seconds of protection.
- Normal solo fights stay short at 240 HP. Groups of 2–10 face 4,000 HP per player, with 40 stance per player initially and 160 per player after the first stagger. The largest group size stays locked through knockouts and checkpoint returns. New arrivals preserve damage dealt in phase 1 or the remaining HP percentage in Rage.
- Normal group fights target **75–100 seconds** with active attackers. During Rage, damage taken by the boss increases by 10% per full second after 70 seconds, capped at +200%. Private groups get +10% every four seconds after 60 seconds, capped at +100%. Gear, missed attacks and rescues change the duration.
- On victory the Guardian rests for 15 seconds. Head south for safety or stay for a rematch.

## Cooperative combat · v0.2.9 development build

- **Bow:** Hold left click for arrows. **1** Piercing Arrow leaves a straight gold streak, cuts through an ally's roots and keeps flying. **2** Focus restores one dodge and empowers your next attack by 50% (15s cooldown). **3** Verdant Shot sends a leaf-wrapped orb that restores up to 10 HP on a Guardian hit (14s cooldown). Green light returns to you only when you actually recover HP. Counter with Falcon Shot and unleash **4** Arrow Rain (eight hits, 390 units).
- **Sword & Shield:** Cleave in melee and use **1** Shield Bash to break stance with a blue shield thrust. **2** Guard draws the Guardian's chase and halves damage inside the gold shield ring for three seconds (16s cooldown). It won't redirect an attack already in progress. **3** Rally raises your sword and sends out a pulse of green crosses, healing you and nearby allies for up to 12 HP (18s cooldown). Counter with Royal Riposte and unleash **4** Lionheart (four hits, 120 units).
- **Party combos:** After a friend's Burst or Piercing Arrow, land **1** within five seconds for Twin Nova (ranged) or Arcane Detonation (melee). After three melee hits, follow with a basic attack for Shatter (ranged, extra stance damage) or Cross Cut (melee, extra damage). Watch the boss panel for prompts. You cannot trigger your own setup.
- **2 (E):** Magic's Arcane Barrier halves damage for nearby players for four seconds. Shadow Step moves dagger users behind the Guardian and boosts the next attack by 50%. Dodge just before impact for movement speed and faster Q/E recovery.
- **3:** Magic's Healing Bloom restores up to 15 HP to you and living allies within 65 units (20s cooldown). Only actual ally healing earns support credit. Twin daggers' Siphon Strike deals 12 base damage and 6 stance damage and restores up to 12 HP only on a damaging Guardian hit (12s cooldown, even on a miss). Neither skill revives downed allies or can be used while rooted.
- **Perfect Dodge counter:** For 1.5 seconds after a confirmed Perfect Dodge, your next in-range basic attack automatically becomes Spirit Beam (Magic, 330 units), Shadow Riposte (daggers, 145 units), Falcon Shot (Bow, 390 units) or Royal Riposte (Sword & Shield, 110 units). Holding left click works.
- **Reading the skill bar:** Hover or Tab to a skill for its effect and shortcuts. Seconds count down to readiness; percentages build toward your personal ultimate (4) or party Spirit Link (R). Each filled diamond is one available dodge. `+1` shows when the next dodge returns.
- **4 · Personal ultimate:** Damage, Perfect Dodges, blocks, healing allies, freeing or rescuing them, combos and stance breaks charge your own meter independently of Spirit Link. At 100%, cast Celestial Downpour (45 base damage, 330 units), Thousand Shadows (48, 150 units), Arrow Rain (48, 390 units) or Lionheart (44, 120 units). All track the Guardian once cast. Ordinary attacks pause for the 1.33-second sequence; dodges, counters and cutting roots remain available. A knockout or leaving battle clears charge. No ultimates in lessons.
- **Sync:** Cast within two seconds of a living party member to add a bonus to the second cast's first hit (25% of the full sequence, rounded). Matching pairs trigger Celestial Supernova (Magic), Shadow Tempest (daggers), Emerald Storm (Bow) or Royal Legion (Sword & Shield). Mixed pairs trigger Astral Execution. Each cast can pair once. Solo ultimates require no partner.
- **Root Prison:** A fixed amber circle warns for one second before roots emerge. Move clear or dodge the impact to avoid being trapped. If caught, basic attacks and Q cut your own roots; teammates can attack them too. **Purple circle:** gather around the marked fox within 2.5 seconds to split the hit (90 total on Normal).
- **R:** Combos, Perfect Dodges, rescues, stance breaks and freeing teammates build shared Spirit. At 100%, activate Spirit Link with a living teammate in the clearing. For eight seconds the party deals 25% more damage, recovers Q/E twice as fast and heals up to 5 HP per second near the caster.
- **Difficulty:** Gather everyone on the safe forest trail. Press **T** near Mossprout as leader or solo. Normal is public. Hard (recommended Lv. 5) and Nightmare (Lv. 10) create private solo or party fights without level gates. Nightmare allows one successful rescue per fox per attempt. At 20% HP, Eclipse rotates the safe lanes diagonally.

### Guardian mutations

Normal and practice have none. Hard draws one; Nightmare draws two distinct compatible modifiers. Check the trail banner or Mossprout's dialogue before entering. Party members share the same selection. A fresh encounter rolls again.

| Modifier | How to respond |
|---|---|
| Blazing | Leave burning ground after a slam. |
| Frozen | Anticipate sliding when you stop or turn on ice. |
| Stormbound | Move off the lightning mark before impact. |
| Overgrown | Sidestep vines or attack to cut free. |
| Spectral | Avoid the delayed echo at the last impact point. |
| Moonlit | Follow the moving green circle or dodge the pulse. |

## Combat clarity and practice (develop)

- **Confirmed defence:** `DODGED!` appears only when a resolved attack was avoided during a dodge, not merely when Space is pressed. Perfect-dodge benefits now require that confirmation too; interrupting the attack does not grant them. `BLOCKED N` reports HP damage actually prevented by a barrier. Shared hits report the number of players inside, and root helpers receive a visible thank-you.
- **Personal danger:** Your fox has a persistent cyan ground ring. An arrow points toward the Guardian when it targets you, and a personal banner and brighter outline distinguish warnings that threaten you. Green shockwave lanes and already-passed waves do not trigger the personal warning.
- **Coordinate stance breaks:** A low-stance prompt encourages coordinated Q usage. Breaking stance adds an impact ring and a live three-second countdown; the existing double-damage window is unchanged. There is no screen shake. Reduced-motion mode keeps the break ring static.
- **Earn a counterattack:** Avoiding Root Prison or cutting it free exposes the Guardian for two seconds: attacks deal +50% stance damage, rounded to the nearest whole point. A successful root avoidance adds 5 Spirit; sharing damage with at least two players adds 5 once per participating party. Existing helper credit remains.
- **Reduce clutter:** Open **Bag → Combat display** to reduce other players' attack effects or hide their damage numbers. These options apply to the current tab and never hide players, barriers, rescue indicators or boss telegraphs.
- **Private lessons:** Talk to Mossprout on the safe trail. Choose **Dodge a punch** or **Escape roots** solo or with your party. **Share damage** and **Trigger a combo** require at least two party members. The leader chooses for the whole party; everyone then enters the private clearing. All 16 weapon pairings can complete the combo lesson.
- Practice repeats the selected mechanic, restores health and cooldowns between attempts, and cannot defeat players or kill the practice Guardian. Completing the actual mechanic pauses the lesson. The leader can **Repeat lesson** (return everyone to the trail to prepare) or **End practice** (return to public Normal) at any time. Practice grants no XP, loot, gold, essence or cosmetics and does not change public or other private fights.

## XP and Guardian loot

- Damage the boss, rescue a teammate, help break another player's prison, prevent damage to an ally or heal them with Spirit Link. Party membership alone earns nothing. An abandoned attempt resets contribution. **V** reviews the latest results and teamwork honors. Personal rewards are saved automatically.
- Normal gives each contributor 120 gold, 5 Guardian Essence and 50 XP. Hard doubles these and drops Rare or better; Nightmare triples them and drops Epic or better. XP stops at level 100. Each level adds 5 maximum HP; the next level costs 25 more XP.
- Each contributor has a 25% personal gear chance and a 2%/4%/6% Firefly Halo chance by difficulty. Your first Nightmare win as a contributor also unlocks the Eclipse Crown.
- Each win also drops one shared item. A single contributor receives it automatically. Multiple contributors have 12 seconds to choose **Need**, **Greed** or **Pass**. Need beats Greed. Those with the highest priority roll 1–100 and tied leaders reroll. Timeout counts as Pass. If everyone passes, a random contributor wins.
- Shared results show an animated d100, the winner, everyone's choice and the actual server rolls, including tied rerolls. Results stay until closed; simultaneous results queue rather than overwrite each other. Reduced-motion mode skips the animation. The animation never changes an awarded item or roll.
- Each item has fixed bonuses by rarity: Common, Rare, Epic and Legendary grant 1×, 2×, 3× and 4× its base bonus. For example, Wispheart Focus grants +2/+4/+6/+8 attack power. Existing gear and pending drops are raised to these minimums without reducing stronger bonuses.
- The XP bar beside **Bag** shows progress toward the next level, including in combat. Press **I** or click **Bag** to open your character panel. Click a tab or use the left and right arrows while a tab is focused.
- **Bag:** Select an icon to inspect or equip it. The newest drops appear first, 16 per page. An **E** marks equipped gear. Swap when safe or while the Guardian rests. Replaced gear stays in your bag.
- **Stats → Character origin:** Switch between Animal Folk, Human, Elf and Dwarf outside combat. Other players see the change. Your name, progress, gear and stats stay the same. Returning to Animal Folk restores your creation species. Characters created as another origin use Fox for Animal Folk. Older saves keep their existing animal, or Fox if none was selected.
- **Equipment:** Choose Magic, Twin daggers, Bow or Sword & Shield outside combat. Each character remembers its choice. All use the same eight Guardian gear slots: focus, charm, head, chest, gloves, boots, ring and cape. Switching does not remove gear. Use **Unequip** on a worn item here or in the Bag when outside combat or during Guardian rest. The item stays in the Bag and its bonus is removed.
- **Stats:** Compare base values (including level bonuses), equipped gear and totals for maximum HP, damage and stance damage. Fast dagger hits receive half of each combined power and stance bonus rounded up. Flurry totals assume all three hits land.

- **Enhance** in the Bag for +5% of the original bonus per rank, up to +5. Ranks cost 5/10/15/20/25 essence. **Salvage** permanently removes unequipped gear for 1/3/8/20 essence by rarity. Older gear keeps its bonuses and gains a matching set.

| Equipped set | 2 pieces | 4 pieces | 6 pieces |
| --- | --- | --- | --- |
| Guardian | +30 HP | 10% less damage taken | Two-second shield on Perfect Dodge |
| Whisperwood | +10% Q damage | 15% shorter Q cooldown | Magic Burst echoes for half damage |
| Shadowleaf | +5% speed | 10% chance to empower an attack | Perfect Dodge empowers three attacks |

## Start on Windows

From this project folder with Node.js 22.18+ and npm:

```powershell
npm ci
npm start
```

`npm ci` is only needed to install dependencies. Open **http://127.0.0.1:4173/** on this PC and pick Ember (green cloak) or Briar (purple cloak). Click **Open second tab** and choose the other fox. Put the tabs in separate windows side by side to watch the other character move. Click the window you want to control. No login, hosting or subscription is required.

| Control | Action |
| --- | --- |
| WASD or arrows | Walk, including diagonally |
| Enter | Focus chat; press again to send to the selected channel |
| P | Open or close party management |
| Hold T beside a downed ally | Revive in two seconds |
| T near Maribel or Mossprout | Talk or close dialogue |
| Left click (hold) | Bolt, Slash, Arrow or Cleave in the clearing |
| 1 or Q | Burst, Flurry, Piercing Arrow or Shield Bash |
| 2 or E | Arcane Barrier, Shadow Step, Focus or Guard |
| 3 | Healing Bloom, Siphon Strike, Verdant Shot or Rally |
| 4 | Celestial Downpour, Thousand Shadows, Arrow Rain or Lionheart at full personal charge |
| R | Spirit Link |
| Space | Dodge |
| I | Open or close the bag |
| Escape | Leave chat or dismiss the note |

The local picker shows each character's level and live availability. Refresh to choose again. Only one tab can play each fox at a time. If both are in use, the picker updates when one is released. Anyone on this PC can select a free fox; this does not verify who is playing.

Saves belong to the character, not the tab. The server saves map and coordinates in `.evervale\town.json`, using the safe trail checkpoint for the arena. Older coordinate-only saves load automatically. Levels, XP, gear and pending rolls persist in `.evervale\progress.json`. Chat, dialogue and combat state are temporary.

Stop a terminal-run server with Ctrl+C. Run `npm start` again to rebuild and relaunch. If port 4173 is already in use, check whether your game is already running before starting another instance. Run `npm test` to compile and exercise the shared town with isolated temporary saves.

## Private account mode on Windows

This is a **separate world on the same PC**. Account mode stores its own positions, progress and account records under `.evervale\accounts\`. The original two-character picker and saves on port 4173 stay independent.

1. After `npm ci`, run `npm run start:accounts` from the project folder. Skip this if account mode is already running.
2. Open **http://127.0.0.1:4174/** and select **Create account**. No invitation is required.
3. Choose a unique nickname (3–24 characters; letters, numbers, spaces, underscores and hyphens), a 5–15 character password, an origin, a cloak color and a starting weapon. **Animal Folk** also choose Fox, Cat, Rabbit or Bear here, only at creation. Use a unique password near the maximum length. Your nickname is your case-insensitive sign-in name and appears above your character and in chat.
4. Each new fox starts at Level 1. Ten players can be online at a time; there is no fixed registration limit. If the world is full, registration still saves your account. Sign in once a player leaves.
5. **Sign out** or close the tab to free your spot. Refreshing requires signing in again. Only one session per account is allowed. Existing users sign in with their old username (now their nickname) and original password, even if longer than 15 characters. Passwords are stored as salted scrypt hashes. There is no password recovery yet.

**Both development modes are local only.** Do not forward either port. Accounts do not provide encrypted transport. For the separate hosted mode, follow the [OpenShift handoff](OPENSHIFT.md) with your platform team. See the [technical roadmap](ROADMAP.md) for private hosting prerequisites and the [design record](DESIGN.md) for the full game concept.
