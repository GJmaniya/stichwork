import { scrypt, pbkdf2, randomBytes, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
const derive = promisify(scrypt);
const derivePbkdf2 = promisify(pbkdf2);

// Existing owner rows use Werkzeug's method$salt$hex format.
async function digest(method, salt, password) {
  const [algorithm, a, b, c] = method.split(":");
  if (algorithm === "scrypt") {
    return derive(password, salt, 64, { N: Number(a), r: Number(b), p: Number(c), maxmem: 128 * Number(a) * Number(b) + 16777216 });
  }
  if (algorithm === "pbkdf2") return derivePbkdf2(password, salt, Number(b), a === "sha512" ? 64 : 32, a);
  throw new Error("Unsupported stored password format");
}
export async function verifyPassword(password, stored) {
  if (typeof password !== "string" || typeof stored !== "string") return false;
  const parts = stored.split("$");
  if (parts.length !== 3) return false;
  const [method, salt, hex] = parts;
  if (!salt || !/^(?:[a-f0-9]{2})+$/i.test(hex)) return false;
  try {
    const actual = await digest(method, salt, password);
    const expected = Buffer.from(hex, "hex");
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}
export async function hashPassword(password) {
  const method = "scrypt:32768:8:1", salt = randomBytes(16).toString("hex");
  return [method, salt, (await digest(method, salt, password)).toString("hex")].join("$");
}
