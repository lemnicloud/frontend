import { describe, expect, spyOn, test } from "bun:test";
import { generatePassword, isPasswordField, type OperationField } from "../src/lib/operation-fields";
const field: OperationField = { type: "password_random", label: "Password", password_charset: "abcABC012!@#", min_length: 12, max_length: 72 };
describe("password generation", () => {
  test("uses exactly the configured characters and defaults to 20 characters", () => {
    const result = generatePassword(field);
    expect(result.length).toBe(20);
    expect([...result].every((character) => field.password_charset!.includes(character))).toBe(true);
  });
  test("random_length chooses the exact generated length", () => {
    expect(generatePassword({ ...field, random_length: 32 }).length).toBe(32);
    expect(generatePassword({ ...field, random_length: 12 }).length).toBe(12);
    for (const random_length of [0, -1, 8, 73, 1.5, 1025]) expect(() => generatePassword({ ...field, random_length })).toThrow();
  });
  test("respects smaller maximum and larger minimum lengths", () => {
    expect(generatePassword({ ...field, min_length: 8, max_length: 10 }).length).toBe(10);
    expect(generatePassword({ ...field, min_length: 32 }).length).toBe(32);
  });
  test("deduplicates unicode charset characters", () => {
    const result = generatePassword({ ...field, password_charset: "éé界!" });
    expect(Array.from(result).length).toBe(20);
    expect([...result].every((character) => "é界!".includes(character))).toBe(true);
  });
  test("rejects biased samples rather than wrapping them with modulo", () => {
    const random = spyOn(crypto, "getRandomValues").mockImplementation(((array: Uint32Array) => { array.fill(1); array[0] = 0xffffffff; return array; }) as typeof crypto.getRandomValues);
    try { expect(generatePassword({ ...field, password_charset: "abc" })).toBe("b".repeat(20)); } finally { random.mockRestore(); }
  });
  test("invalid alphabets and inconsistent bounds fail", () => {
    for (const password_charset of ["", "aaaa", "ab\0"]) expect(() => generatePassword({ ...field, password_charset })).toThrow();
    expect(() => generatePassword({ ...field, min_length: 30, max_length: 20 })).toThrow();
  });
  test("both password types receive secret handling", () => { expect(isPasswordField(field)).toBe(true); expect(isPasswordField({ ...field, type: "password" })).toBe(true); expect(isPasswordField({ type: "text", label: "Text" })).toBe(false); });
});
