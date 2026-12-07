// Encrypts private/contacto.json into site/card-personal-contact/contact.enc.json with
// AES-128-GCM (16-byte key: strong enough, and keeps the NFC URL short).
//
// The key never goes into the repo: it is kept in private/nfc-key.txt (git-ignored) and
// written only to the NFC chip, inside the URL fragment (#k=...), which browsers never send
// to the server.
//
//   node tools/encrypt-contact.mjs            re-encrypt with the current key (chips keep working)
//   node tools/encrypt-contact.mjs --rotate   new key: old chips stop working, reprogram them
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { webcrypto as crypto } from "node:crypto";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const privDir = root + "private/";
const srcFile = privDir + "contacto.json";
const keyFile = privDir + "nfc-key.txt";
const outFile = root + "site/card-personal-contact/contact.enc.json";
const URL_BASE = "https://atoperez.dev/card-personal-contact/";

const b64u = (b) => Buffer.from(b).toString("base64url");

if (!existsSync(srcFile)) {
  console.error(`Falta ${srcFile}. Copia private/contacto.example.json y rellénalo.`);
  process.exit(1);
}
const data = JSON.parse(readFileSync(srcFile, "utf8"));
if (!data.name) {
  console.error("contacto.json necesita al menos «name».");
  process.exit(1);
}
const placeholders = Object.entries(data).filter(([, v]) => typeof v === "string" && /TU_|XXX/.test(v));
if (placeholders.length) {
  console.warn("Aviso: campos sin rellenar: " + placeholders.map(([k]) => k).join(", "));
}

mkdirSync(privDir, { recursive: true });
let raw;
if (!process.argv.includes("--rotate") && existsSync(keyFile)) {
  raw = Buffer.from(readFileSync(keyFile, "utf8").trim(), "base64url");
} else {
  raw = crypto.getRandomValues(new Uint8Array(16));
  writeFileSync(keyFile, b64u(raw) + "\n");
  console.log("Clave nueva generada en private/nfc-key.txt");
}

const key = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt"]);
const iv = crypto.getRandomValues(new Uint8Array(12));
const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(JSON.stringify(data)));
writeFileSync(outFile, JSON.stringify({ v: 1, iv: b64u(iv), ct: b64u(ct) }) + "\n");

const url = `${URL_BASE}#k=${b64u(raw)}`;
console.log("Cifrado -> site/card-personal-contact/contact.enc.json");
console.log("\nURL para grabar en el chip NFC (no la publiques):\n" + url);
console.log(`(${url.length} caracteres; cabe en NTAG213)`);
