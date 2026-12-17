import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { heroes, isCloak, isOrigin, isSpecies, isWeapon, playerLimit, starterCloak, starterWeapon, type Cloak, type LocalHero, type Origin, type Species, type Weapon } from "./world.ts";

type Style = { cloak: Cloak; weapon: Weapon; origin: Origin; species: Species };
type Character = Style & { name: string };
type Account = Style & { username: string; salt: string; hash: string };
const invalidLogin = { error: "Incorrect nickname or password." };
const nicknamePattern = /^[\p{L}\p{N}_-][\p{L}\p{M}\p{N}_ -]{2,23}$/u;

function derive(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, Buffer.from(salt, "hex"), 32, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 },
      (error, key) => error ? reject(error) : resolve(key));
  });
}

export function openAccounts(folder: string) {
  const file = join(folder, "accounts.json");
  const data = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("Invalid account file.");
  const accounts = new Map<string, Account>();
  const legacy: Partial<Record<LocalHero, string>> = {};
  for (const id of Object.keys(data)) {
    const account: Account = data[id];
    if (account && typeof account === "object") {
      if (account.origin === undefined) account.origin = "Animal Folk";
      if (account.species === undefined) account.species = "Fox";
    }
    const original = heroes.find(hero => hero === id);
    if (original && account) {
      account.cloak ??= starterCloak(original);
      account.weapon ??= starterWeapon(original);
      legacy[original] = account.username;
    }
    if (typeof account?.username !== "string" || !nicknamePattern.test(account.username)
        || typeof account.salt !== "string" || !/^[a-f0-9]{32}$/.test(account.salt)
        || typeof account.hash !== "string" || !/^[a-f0-9]{64}$/.test(account.hash)
        || !isCloak(account.cloak) || !isWeapon(account.weapon) || !isOrigin(account.origin)
        || !isSpecies(account.species) || accounts.has(account.username.toLowerCase())) {
      throw new Error(`Invalid or duplicate account: ${id}.`);
    }
    accounts.set(account.username.toLowerCase(), account);
  }

  const attempts: number[] = [];
  let pending = 0;
  async function authenticate(message: unknown): Promise<Character | { error: string }> {
    if (!message || typeof message !== "object" || !("type" in message)
        || (message.type !== "login" && message.type !== "register")) {
      return { error: "Sign in to play." };
    }
    const now = Date.now();
    while (attempts.length && attempts[0]! <= now - 60000) attempts.shift();
    if (pending >= playerLimit || attempts.length >= 40) return { error: "Too many sign-in attempts. Try again in a minute." };
    attempts.push(now);
    if (!("username" in message) || typeof message.username !== "string"
        || !("password" in message) || typeof message.password !== "string") return invalidLogin;
    const name = message.username.normalize("NFKC").trim().replace(/ +/g, " ");
    const username = name.toLowerCase();
    const password = message.password;
    const register = message.type === "register";
    if (!nicknamePattern.test(name)) {
      return register ? { error: "Use 3–24 letters, numbers, spaces, underscores or hyphens for your nickname." } : invalidLogin;
    }
    const length = Array.from(password).length;
    if (length < 5 || length > (register ? 15 : 128) || !password.trim()) {
      return register ? { error: "Use a password of 5–15 characters, not just spaces." } : invalidLogin;
    }
    const cloak = "cloak" in message ? message.cloak : undefined;
    const weapon = "weapon" in message ? message.weapon : undefined;
    const origin = "origin" in message ? message.origin : "Animal Folk";
    const species = "species" in message ? message.species : "Fox";
    if (register && (!isOrigin(origin) || !isSpecies(species) || (origin !== "Animal Folk" && "species" in message))) {
      return { error: "Choose a valid origin. Only Animal Folk can select a species." };
    }
    const style = isCloak(cloak) && isWeapon(weapon) && isOrigin(origin) && isSpecies(species)
      ? { cloak, weapon, origin, species } : undefined;
    if (register && !style) return { error: "Choose a cloak and starting weapon." };
    const account = accounts.get(username);
    const salt = account?.salt ?? randomBytes(16).toString("hex");
    pending++;
    try {
      const key = await derive(password, salt);
      if (!register || !style) {
        if (!account || !timingSafeEqual(key, Buffer.from(account.hash, "hex"))) return invalidLogin;
        return { name: account.username, cloak: account.cloak, weapon: account.weapon, origin: account.origin, species: account.species };
      }
      // Another signup can finish while scrypt is running.
      if (accounts.has(username)) return { error: "That nickname is taken. Choose another." };
      const record = { username: name, salt, hash: key.toString("hex"), ...style };
      const id = `@${username}`;
      writeFileSync(file + ".tmp", JSON.stringify({ ...data, [id]: record }), { mode: 0o600 });
      renameSync(file + ".tmp", file);
      data[id] = record;
      accounts.set(username, record);
      return { name, ...style };
    } finally {
      pending--;
    }
  }
  return { authenticate, legacy };
}
