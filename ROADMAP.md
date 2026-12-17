# Evervale | Session 15: technology and delivery

See [design record](DESIGN.md) for the intended game. This is a staged plan; the local playtest is not a hosted MMORPG.

## First playable: one town, two tabs

- Serve compiled TypeScript and original pixel artwork from one local Node HTTP process. Browser Canvas renders the world; HTML handles chat, prompts and dialogue. No external art, tracking, paid services or asset downloads at runtime.
- Use WebSockets for shared play. Clients send input, not positions or rewards. The server runs collision and movement on a fixed tick, publishes snapshots and owns the two seats. Each client renders only its current map, switching under a fade at marked exits.
- Loopback only, no accounts. Each tab picks an available fox (Ember or Briar) from a live character picker. The server reserves that fox until departure or reconnect timeout. These are not verified identities. Persist location, progression, gear and pending rolls locally, never chat. No internet access needed to play after setup.
- Acceptance: two tabs see distinct cloaks, can walk independently in eight directions, see the same movement and speech, stop when typing, collide with scenery, talk to Maribel and resume saved positions after a clean restart. A third tab cannot take an occupied seat.

**Account mode:** [Open registration](README.md#private-account-mode-on-windows) runs independently of the two-character picker. Each account chooses a unique public nickname, origin, cloak and starting weapon. Animal Folk choose their species at creation. The server allows one session per account and ten simultaneous players. Keep hosted access restricted to approved players.

## Build in playable slices

**v0.1.0 · Combat playtest:** the town gate leads to a separate Whisperwood map. Players can choose magic or twin daggers outside combat. The Guardian scales HP and stance with the group, chases recent damage leaders, swings at close range and can interrupt a chase to charge a giant slam. Mossprout, dodging, stagger, knockout recovery and rematches are playable. Contributors earn personal XP and share one drop. All eight equipment slots support removal and increasing rarity bonuses.

### v0.2.0 · The Adventure Party

- Four-player parties in the ten-player world: click a fox or use **P** to invite, accept, decline, promote, remove or leave. Party-only chat, live teammate HP/level/location and a regional minimap with allies, NPCs, entrances and the Guardian.
- Hold **T** nearby for 60 ticks (2 seconds) to rescue a teammate. Restore 35% HP with 90 ticks of protection. Interrupt on movement, release or damage. Solo defeats and party wipes return to the checkpoint.
- Keep the Guardian public. Damage dealers and successful rescuers share one loot roll and earn individual XP. Show floating damage and mark stagger's existing double damage as critical.
- Rejoin automatically after short network drops (20-second reservation). For the hosted playtest, verify mixed parties and solo players on separate devices.

### Guardian balance playtest (develop)

- Target 75–100 seconds for active mixed groups of 2–10 on Normal. Keep solo HP at 240, tune multiplayer HP to 4,000 per player with combos and expose the core progressively during prolonged group Rage fights.
- At 40% HP, replace Quick Slam and Giant Root Slam with Double Slam and an expanding shockwave. Show the new phase, each swing's target, safe lanes and the damage bonus. Preserve stance interrupts, revives and public rewards.

### Cooperative combat and rewards (develop)

- **v0.2.1:** Party combos, Arcane Barrier, Shadow Step, Perfect Dodge and distinct exploration/combat cursors.
- **v0.2.2:** Personal currency and gear chances alongside shared rolls, results and teamwork honors.
- **v0.2.3:** Root Prison, shared damage, support credit and Spirit Link.
- **v0.2.4:** Guardian, Whisperwood and Shadowleaf sets, enhancement and salvage.
- **v0.2.5:** Public Normal and private Hard/Nightmare, Eclipse, limited Nightmare rescues and the Eclipse Crown.

### Group playtest feedback fixes (develop)

- Expand the clearing to 500 by 348 world units and fit the battle camera; block accidental exits while allowing late entry.
- Make every punch telegraph visible, extend visible dodge protection to 0.4 seconds and give Root Prison a dodgeable one-second warning.
- Show animated, server-authoritative loot rolls and persistent winner details.
- Replace instant wipe teleports with a defeat dialog and an explicit, faded return to Mossprout.

### Combat teaching pass (develop)

- Confirm defensive outcomes with real dodge, mitigation, sharing and rescue feedback.
- Highlight the local character, personal danger and the Guardian's direction; offer optional attack-effect and damage-number reduction.
- Encourage coordinated stance breaks with low-stance prompts, a three-second countdown and a restrained break effect.
- Reward root avoidance and release with a two-second stance-damage opening; successful group mechanics also build Spirit.
- Offer private, repeatable dodge/root lessons and party sharing/combo lessons through Mossprout, with no defeat or progression rewards.

### Combat evolution · local development

- **v0.2.6:** Confirmed Perfect Dodges open a 1.5-second counter window, including held left click.
- **v0.2.7:** Slot 4 is a personal ultimate with a two-second party sync window. R remains Spirit Link.
- **v0.2.8:** Environmental combat was playtested and removed to simplify the Guardian fight.
- **v0.2.9:** Six telegraphed mutations with a trail preview. Hard draws one, Nightmare two compatible modifiers. Normal and lessons remain mutation-free.

See the [tuning index](./DESIGN.md#balance-and-combat-code) before changing combat values.

**Next proposal: v0.3.0 · Into the Wilderness** — ordinary creatures, expanded maps, gold spending and consumables.

### Every new weapon: animation checklist

A weapon is not finished until the character animates its attacks. Projectiles and hit effects alone do not count.

- Give the basic attack and each active skill a distinct character pose, release and recovery. Follow aim and movement; alternate hands for paired attacks.
- Trigger the animation from the accepted server action. All nearby players must see it, including on misses and instant hits. Keep timing, range and damage consistent with combat.
- Check both foxes, all aim directions, held attacks, skill overlaps, dodge, knockout and weapon switching. Compare with Magic's Bolt and Burst casts and Twin daggers' alternating stabs and Flurry.

### Playable milestones

1. **Town playtest.** Check the above on one PC. Tune camera, legibility, collision and chat before expanding the map.
2. **Private friend test (in progress).** Keep the no-login picker local. Prepare account mode for private HTTPS/WSS hosting, separate development and production settings, restrict origins, bound traffic, handle reconnects and add blocking/reporting. Plan account recovery before relying on durable progress. Verify two independent devices can rejoin the same town. Never port-forward the local prototype as a public server. See the [OpenShift checklist](#openshift-checklist-for-a-private-playtest).
3. **First shared adventure.** Add Whisperwood, quest state, the mill clue, party markers and an optional starter job. Prove one non-combat solution and cooperative progress with independent endings.
4. **First encounter.** Add two weapon sets, dodging, a telegraphed Guardian, stance breaks, revival, checkpoint and server-resolved loot. Test with solo and mixed-level parties.
5. **Living world.** Add an inn garden, gathering, one profession, buying land and one tameable companion. Test real-time growth and two friends using permissions while the owner is offline.
6. **Persistent economy and social play.** Build transactional inventory and trade, commissions, guild projects and events before competitive or public launch. Track net beginner income, price trends and boss rewards; tune actual time to a home.

## OpenShift checklist for a private playtest

Follow the [OpenShift handoff](OPENSHIFT.md) for build, rollout, registration and persistence checks. This assumes an existing company-managed OpenShift cluster. Get approval for hosting a personal game and for your friends' access before uploading code or creating a Route. An internal Route does not automatically give external friends access. If guest access is not permitted, use a separate personal host instead.

### Install on the Windows development PC

| Tool | When needed | Setup |
| --- | --- | --- |
| Node.js and npm | Local builds and tests | Use a supported Node.js LTS release meeting the project's minimum of 22.18. Run `npm ci` in the project folder; this installs TypeScript and `ws` locally. |
| OpenShift CLI (`oc`) | Command-line deployment | In the cluster web console, open **? → Command Line Tools**. Download the matching Windows client, unzip it and add the folder containing `oc.exe` to `PATH`. Reopen PowerShell. See [Red Hat's CLI guide](https://docs.redhat.com/en/documentation/openshift_container_platform/4.21/html/cli_tools/openshift-cli-oc) for an example; follow your cluster's version. |
| Git | Only if the approved build pipeline pulls from Git | Use the approved repository. Exclude local saves and credentials from source control and build uploads. |
| Podman Desktop or Podman CLI with a Linux VM | Only for building or testing Linux images locally | Skip this if company CI or OpenShift Builds produces the image. No need to install Docker Desktop as well. |

Check the workstation from PowerShell:

```powershell
node --version
npm --version
oc version --client
npm test
```

Sign in using the platform team's approved SSO procedure, then run `oc whoami` and `oc project` to confirm the account and target project. Players only need a modern browser and approved access, not `oc` or Node.js.

### Request from the platform team

- [ ] An approved non-production project with deployment permissions, quota, an image registry and a build path (company CI or OpenShift Builds). Confirm access to approved Node.js base images and npm packages.
- [ ] A private HTTPS hostname, TLS certificate and Route supporting WebSocket upgrades. Confirm the approved guest sign-in path and WebSocket idle timeout.
- [ ] A storage class for a persistent volume claim (PVC). Start with 1 GiB for playtest saves and agree on backup and restore procedures.

### Prepare Evervale before deployment

- [x] Keep `127.0.0.1:4173` as the local default. Hosted mode listens on `0.0.0.0:8080`, requires a save directory and an exact HTTPS origin, and uses `wss://` on HTTPS pages.
- [x] Bind each nickname to its own fox. Verify registration, sign-in, independent saves, ten concurrent players and ownership across restarts locally.
- [x] Require accounts in hosted mode. Store accounts and progression under `EVERVALE_DATA_DIR`. Keep passwords and save data out of build logs, images and manifests.
- [x] Add a [container build](Dockerfile) and [template](openshift.yaml) for a single replica, Recreate updates, health checks, Service, TLS Route and PVC. One process owns the shared world; overlapping pods could split the party or overwrite saves.
- [ ] Build the Linux image in approved infrastructure. Verify private routing, TLS, WSS, non-root PVC access, backups and restart persistence on the cluster. Measure resource use against the initial requests of 100m CPU / 128 MiB RAM and limits of 500m CPU / 512 MiB RAM.

**Ready for the group when:** approved players on separate devices can join over HTTPS/WSS, see the same Guardian, complete a loot roll and reconnect to the correct fox. Verify private ingress and the ten-player limit. Replace the pod and confirm positions, XP and equipment survive; an active fight may reset.

## Scaling decisions to defer until needed

- Evolve from one loop to separate region/house rooms with explicit handoff. Consider Colyseus if room orchestration becomes costly to maintain. Consider Phaser or a tile editor if map authoring, animation or physics needs outgrow Canvas. Preserve server-side rules regardless of renderer.
- Before durable online progression, use a transactional database such as PostgreSQL. Model accounts → characters → positions, builds, inventory and quest flags. Use stable item IDs, unique ownership, integer money, auditable transfers, household permissions and server timestamps. Test migrations, backup restoration and interrupted trades.
- Use original sprites with consistent silhouettes, daylight palette and legible pixel scaling. Expand toward layered character sprites, audio and region art after the first visual pass.
- Public readiness requires moderation, privacy controls, backups, operational monitoring and measured concurrent-player/load tests. Budget and capacity depend on actual hosting and measured traffic; none are assumed for the free local build.
