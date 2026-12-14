import { randomBytes } from "node:crypto";

// Alphabet excludes ambiguous characters (0/O, 1/I/L) for parent readability
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

function randomChars(length: number): string {
  const bytes = randomBytes(length * 2);
  let out = "";
  let idx = 0;

  while (out.length < length) {
    const byte = bytes[idx % bytes.length];
    idx += 1;
    // Rejection sampling to avoid modulo bias (31 * 8 = 248)
    const maxValid = Math.floor(256 / ALPHABET.length) * ALPHABET.length;
    if (byte < maxValid) {
      out += ALPHABET[byte % ALPHABET.length];
    } else if (idx >= bytes.length) {
      const extra = randomBytes(length);
      for (const b of extra) {
        if (out.length < length && b < maxValid) {
          out += ALPHABET[b % ALPHABET.length];
        }
      }
    }
  }

  return out;
}

/**
 * Generates a high-entropy, non-sequential access key in format ESC-XXXX-XX
 * (6 random chars from 31-char alphabet => ~887M combinations).
 */
export function generateAccessKey(): string {
  return `ESC-${randomChars(4)}-${randomChars(2)}`;
}

export function normalizeAccessKey(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, "");
}

export function normalizeTagUid(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[\s:-]+/g, "");
}
