# Evervale · Town Square and Whisperwood

Play with up to ten players in one world using [account mode](#private-account-mode-on-windows), or try the original two-fox picker with separate saves. Explore the square, chat and find Maribel's first clue. Stand next to Maribel under the gold **!** to speak to her.

## The Adventure Party · v0.2.0

- Press **P** or click another fox (**Shift+click** in combat) to invite a player. Invitations last 30 seconds. Choose **Accept** or **Decline**. A party holds four including the leader, who can invite, promote or remove members. Anyone can leave. Leadership passes automatically; a lone remaining member goes solo.
- The party panel shows teammates' level, location, health and connection status. The minimap shows you in white, nearby party members in cyan, downed allies in orange, NPCs in pink, entrances in gold and the Guardian in red. Teammates on the other map appear only in the panel.
- Select **Party** in chat for private messages. **Village** still reaches everyone online. Party messages are marked `[Party]` and never appear in speech bubbles.
- On a network drop, keep the tab open. The game automatically tries to rejoin for 20 seconds, retaining your world and party slots. Your fox stays in the world and can still take damage. Closing or refreshing the tab, signing out, expiry or a server restart ends the session. Parties are temporary.

## Try the Forest Guardian

Go around the fountain and follow the central road north. Walk between the marked gateposts to fade into Whisperwood. After arrival, press north again to meet Mossprout or enter the clearing beyond the pillars. Return via the **Evervale** gate south of Mossprout. The town and trail are safe.

- Ember starts with **Magic**. Aim at the moving heart and hold left click for blue, one-handed bolts. Press **Q** for a golden, two-handed stance-breaking burst.
- Briar starts with **Twin daggers**. Step inside the dashed ring, aim at the heart and hold left click for alternating left and right stabs. **Q** starts a three-hit flurry. Stay close: each hit checks your position and original aim, and dodging cancels remaining hits.
- Both styles have a three-second Q cooldown. Emptying the stance bar stuns the Guardian and doubles damage for three seconds. Floating numbers show actual HP lost: white for normal hits, gold **CRIT** for stagger hits and red for damage taken. There is no extra random damage multiplier.
- The Guardian runs as fast as a fox. It pursues whoever in the clearing dealt the most damage in the last five seconds, preferring the nearest fox on a tie. Watch the boss panel for its target. At close range it commits to a **Quick Slam** (0.5-second arm swing, 34 damage). Sidestep as the arm swings, then use the one-second cooldown to counterattack.
- **Phase 1:** even during a long chase it can stop to charge a **Giant Root Slam** (orange circles, 2.4 seconds, 60 damage). Charged slams never occur back-to-back. Breaking stance cancels either attack.
- **RAGE at 40% HP:** the Guardian turns red and charges a shockwave for 1.4 seconds. Stand in a green lane north, south, east or west of the Guardian, or dodge through the expanding red ring. It deals 40 damage at most once per player. The Guardian then chases and uses **Double Slam**: two 34-damage swings with separate half-second warnings. Move again when the second target locks. Running out of reach can cut the combo short. A stance break interrupts Rage attacks without ending Rage.
- Move clear of all orange circles before the outline fills or press **Space** near impact to dodge in your movement direction (toward the cursor if standing still). You have two charges; one returns every four seconds.
- The fight is public across all parties and solo players. At zero HP, stay down while a connected party member is still fighting or choose **Return to trail**. Solo defeats and party wipes return you to Mossprout at full HP. Walk north to rejoin. Leave through the south gap to retreat. If nobody is left standing, the unfinished fight resets.
- **Rescue:** stand beside a downed teammate and hold **T** for two seconds. Releasing T, moving, taking damage or losing focus interrupts the rescue. A revived fox gets 35% of maximum HP (rounded up) and three seconds of protection.
- Solo fights stay short at 240 HP. Groups of 2–10 face 3,600 HP per player, with 40 stance per player initially and 160 per player after the first stagger. The largest group size stays locked through knockouts and retreats. New arrivals preserve damage dealt in phase 1 or the remaining HP percentage in Rage.
- Group fights target **75–100 seconds** with active attackers. During Rage, the Guardian takes 10% more damage for every four seconds of fight time beyond the first minute, capped at +100%. The HP bar shows the bonus. Gear, missed attacks and time spent reviving can change the duration.
- On victory the Guardian rests for 15 seconds. Head south for safety or stay for a rematch.

## XP and Guardian loot

- Damage dealers and successful rescuers each get 50 combat XP until level 100, even if knocked out before the last hit. Joining a party alone grants no XP or loot eligibility. Two wins reach level 2. Each level adds 5 maximum HP; the next level costs 25 more XP. An abandoned attempt resets contribution.
- Each win drops one item. A single contributor receives it automatically. Multiple contributors have 12 seconds to choose **Need**, **Greed** or **Pass**. Need beats Greed. Those with the highest priority roll 1–100 and tied leaders reroll. Timeout counts as Pass. If everyone passes, a random contributor wins.
- Each item has fixed bonuses by rarity: Common, Rare, Epic and Legendary grant 1×, 2×, 3× and 4× its base bonus. For example, Wispheart Focus grants +2/+4/+6/+8 attack power. Existing gear and pending drops are raised to these minimums without reducing stronger bonuses.
- The XP bar beside **Bag** shows progress toward the next level, including in combat. Press **I** or click **Bag** to open your character panel. Click a tab or use the left and right arrows while a tab is focused.
- **Bag:** Select an icon to inspect or equip it. The newest drops appear first, 16 per page. An **E** marks equipped gear. Swap when safe or while the Guardian rests. Replaced gear stays in your bag.
- **Equipment:** Choose Magic or Twin daggers outside combat. Each fox remembers its choice. Both can use the same eight Guardian gear slots: focus, charm, head, chest, gloves, boots, ring and cape. The focus boosts both styles; switching does not remove gear. Use **Unequip** on a worn item here or in the Bag when outside combat or during Guardian rest. The item stays in the Bag and its bonus is removed.
- **Stats:** Compare base values (including level bonuses), equipped gear and totals for maximum HP, damage and stance damage. Fast dagger hits receive half of each combined power and stance bonus rounded up. Flurry totals assume all three hits land.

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
| Left click / hold | Bolt or Slash in the clearing |
| Q / Space | Burst or Flurry / dodge |
| I | Open or close the bag |
| Escape | Leave chat or dismiss the note |

The local picker shows each character's level and live availability. Refresh to choose again. Only one tab can play each fox at a time. If both are in use, the picker updates when one is released. Anyone on this PC can select a free fox; this does not verify who is playing.

Saves belong to the character, not the tab. The server saves map and coordinates in `.evervale\town.json`, using the safe trail checkpoint for the arena. Older coordinate-only saves load automatically. Levels, XP, gear and pending rolls persist in `.evervale\progress.json`. Chat, dialogue and combat state are temporary.

Stop a terminal-run server with Ctrl+C. Run `npm start` again to rebuild and relaunch. If port 4173 is already in use, check whether your game is already running before starting another instance. Run `npm test` to compile and exercise the shared town with isolated temporary saves.

## Private account mode on Windows

This is a **separate world on the same PC**. Account mode stores its own positions, progress and account records under `.evervale\accounts\`. The original two-character picker and saves on port 4173 stay independent.

1. After `npm ci`, run `npm run start:accounts` from the project folder. Skip this if account mode is already running.
2. Open **http://127.0.0.1:4174/** and select **Create account**. No invitation is required.
3. Choose a unique nickname (3–24 characters; letters, numbers, spaces, underscores and hyphens), a 5–15 character password, a cloak color and a starting weapon. Use a unique password near the maximum length. Your nickname is your case-insensitive sign-in name and appears above your fox and in chat.
4. Each new fox starts at Level 1. Ten players can be online at a time; there is no fixed registration limit. If the world is full, registration still saves your account. Sign in once a player leaves.
5. **Sign out** or close the tab to free your spot. Refreshing requires signing in again. Only one session per account is allowed. Existing users sign in with their old username (now their nickname) and original password, even if longer than 15 characters. Passwords are stored as salted scrypt hashes. There is no password recovery yet.

**Both development modes are local only.** Do not forward either port. Accounts do not provide encrypted transport. For the separate hosted mode, follow the [OpenShift handoff](OPENSHIFT.md) with your platform team. See the [technical roadmap](ROADMAP.md) for private hosting prerequisites and the [design record](DESIGN.md) for the full game concept.
