import "server-only";
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";

/**
 * App-level encryption (architecture.md §9.2). AES-256-GCM, keys from
 * DATA_ENCRYPTION_KEYS="k2:<b64>,k1:<b64>" (first = active, rest decrypt-only).
 * Envelope: 0x01 | keyIdLen | keyId | iv(12) | ciphertext | tag(16).
 * AAD binds ciphertext to "<model>:<recordId>:<field>" so it can't be swapped between rows.
 */
interface Key {
  id: string;
  key: Buffer;
}

let keysCache: Key[] | undefined;
function keys(): Key[] {
  if (keysCache) return keysCache;
  const raw = process.env.DATA_ENCRYPTION_KEYS ?? "";
  const parsed = raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((pair) => {
      const idx = pair.indexOf(":");
      const id = pair.slice(0, idx);
      const key = Buffer.from(pair.slice(idx + 1), "base64");
      if (!id || key.length !== 32)
        throw new Error("DATA_ENCRYPTION_KEYS: each entry must be id:<32-byte base64>");
      return { id, key };
    });
  if (!parsed.length) throw new Error("DATA_ENCRYPTION_KEYS is not set");
  keysCache = parsed;
  return parsed;
}

export function activeKeyId(): string {
  return keys()[0]!.id;
}

export function encrypt(
  plain: Buffer | string,
  aad: string,
): { data: Uint8Array<ArrayBuffer>; keyId: string } {
  const k = keys()[0]!;
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", k.key, iv);
  cipher.setAAD(Buffer.from(aad, "utf8"));
  const body = Buffer.concat([
    cipher.update(typeof plain === "string" ? Buffer.from(plain, "utf8") : plain),
    cipher.final(),
  ]);
  const idBuf = Buffer.from(k.id, "utf8");
  const out = Buffer.concat([Buffer.from([1, idBuf.length]), idBuf, iv, body, cipher.getAuthTag()]);
  return { data: new Uint8Array(out), keyId: k.id };
}

export function decrypt(envelope: Uint8Array, aad: string): Buffer {
  const buf = Buffer.from(envelope);
  if (buf[0] !== 1) throw new Error("Unknown envelope version");
  const idLen = buf[1]!;
  const id = buf.subarray(2, 2 + idLen).toString("utf8");
  const k = keys().find((x) => x.id === id);
  if (!k) throw new Error(`Encryption key ${id} not available`);
  const ivStart = 2 + idLen;
  const iv = buf.subarray(ivStart, ivStart + 12);
  const tag = buf.subarray(buf.length - 16);
  const body = buf.subarray(ivStart + 12, buf.length - 16);
  const d = createDecipheriv("aes-256-gcm", k.key, iv);
  d.setAAD(Buffer.from(aad, "utf8"));
  d.setAuthTag(tag);
  return Buffer.concat([d.update(body), d.final()]);
}

export const encryptJson = (value: unknown, aad: string) => encrypt(JSON.stringify(value), aad);
export const decryptJson = <T>(envelope: Uint8Array, aad: string): T =>
  JSON.parse(decrypt(envelope, aad).toString("utf8")) as T;

export function sha256Hex(data: string | Buffer): string {
  return createHash("sha256").update(data).digest("hex");
}

export function hmac(secret: string, data: string): Buffer {
  return createHmac("sha256", secret).update(data).digest();
}

export function hmacHex(secret: string, data: string): string {
  return hmac(secret, data).toString("hex");
}

export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

export function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Uniform random integer in [0, max). */
export function randomInt(max: number): number {
  const buf = randomBytes(4);
  return buf.readUInt32BE(0) % max;
}
