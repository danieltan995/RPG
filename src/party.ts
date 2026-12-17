import { inClearing, partyLimit, sameParty, type Hero, type Update } from "./world.ts";
import { respawn, type Fighter } from "./encounter.ts";

type Notify = (name: Hero, message: Extract<Update, { type: "party" }>) => void;

export class Parties {
  private invitations = new Map<Hero, { from: Hero; expires: number }>();
  private players: Map<Hero, Fighter>;
  private notify: Notify;

  constructor(players: Map<Hero, Fighter>, notify: Notify) {
    this.players = players;
    this.notify = notify;
  }

  private members(p: Fighter) {
    return Array.from(this.players.values()).filter(other => sameParty(p, other));
  }

  private cancel(name: Hero, text: string) {
    if (this.invitations.delete(name)) this.notify(name, { type: "party", invitation: null, text });
  }

  private withdraw(from: Hero) {
    for (const [name, invite] of this.invitations) {
      if (invite.from === from) this.cancel(name, "Party invitation withdrawn.");
    }
  }

  expire(now: number) {
    for (const [name, invite] of this.invitations) {
      if (invite.expires <= now) this.cancel(name, "Party invitation expired.");
    }
  }

  disconnect(name: Hero) {
    this.cancel(name, "Invitation cancelled.");
    this.withdraw(name);
  }

  leave(p: Fighter) {
    this.disconnect(p.name);
    if (!p.leader) return;
    const others = this.members(p).filter(other => other !== p);
    const next = others.find(other => !other.disconnected) ?? others[0];
    const leader = p.leader === p.name ? next?.name : p.leader;
    p.leader = null;
    if (p.arena && inClearing(p)) respawn(p);
    p.arena = p.spirit = p.link = p.mark = p.exposed = 0;
    p.reviving = null;
    this.notify(p.name, { type: "party", text: "You left the party." });
    for (const ally of others) {
      ally.leader = others.length > 1 && leader ? leader : null;
      if (!ally.leader) ally.spirit = ally.link = ally.mark = ally.exposed = 0;
      if (ally.reviving?.target === p.name) ally.reviving = null;
      this.notify(ally.name, { type: "party", text: `${p.name} left. ${ally.leader ? `Leader: ${ally.leader}.` : "Party ended."}` });
    }
  }

  act(p: Fighter, action: unknown, target: unknown, privateFight: boolean): string | undefined {
    this.expire(Date.now());
    const locked = (member: Fighter) => privateFight && member.hp > 0 && inClearing(member);
    if (action === "leave") {
      if (!p.leader) return "You are not in a party.";
      if (locked(p)) return "Press T at the south exit before leaving the party.";
      this.leave(p);
      return;
    }
    if (action === "accept" || action === "decline") {
      const invite = this.invitations.get(p.name);
      if (!invite || target !== invite.from) return "That invitation is no longer available.";
      const leader = this.players.get(invite.from);
      if (action === "decline") {
        this.cancel(p.name, "Invitation declined.");
        this.notify(invite.from, { type: "party", text: `${p.name} declined your invitation.` });
        return;
      }
      if (p.leader || !leader || leader.disconnected || (leader.leader && leader.leader !== leader.name)
          || this.members(leader).length >= partyLimit) {
        this.cancel(p.name, "That party is no longer available.");
        return;
      }
      this.withdraw(p.name);
      this.invitations.delete(p.name);
      if ((p.arena || leader.arena) && inClearing(p)) {
        this.notify(p.name, { type: "party", invitation: null, text: "Leave the clearing before joining a private party." });
        return;
      }
      p.arena = leader.arena;
      leader.leader = p.leader = leader.name;
      const members = this.members(p);
      for (const other of members) {
        this.notify(other.name, { type: "party", text: `${p.name} joined ${leader.name}'s party.`, invitation: null });
      }
      if (members.length === partyLimit) this.withdraw(leader.name);
      return;
    }
    const other = typeof target === "string" && this.players.get(target);
    if (!other || other === p) return "Choose another player.";
    if (p.leader && p.leader !== p.name) return "Only the leader can manage this party.";
    if (action === "invite") {
      if (other.disconnected || other.leader || this.invitations.has(other.name)) return "That player is unavailable.";
      if (this.members(p).length >= partyLimit) return "Your party is full.";
      this.cancel(p.name, "Previous invitation declined.");
      this.invitations.set(other.name, { from: p.name, expires: Date.now() + 30000 });
      this.notify(other.name, { type: "party", invitation: p.name, text: `${p.name} invited you to a party.` });
      this.notify(p.name, { type: "party", text: `Invited ${other.name}.` });
      return;
    }
    if (!sameParty(p, other)) return "That player is not in your party.";
    if (action === "remove") {
      if (locked(other)) return "A living teammate cannot be removed during a dungeon fight.";
      this.leave(other);
      return;
    }
    if (action === "promote" && !other.disconnected) {
      this.withdraw(p.name);
      for (const member of this.members(p)) {
        member.leader = other.name;
        this.notify(member.name, { type: "party", text: `${other.name} is now party leader.` });
      }
      return;
    }
    return "That party action is unavailable.";
  }
}
