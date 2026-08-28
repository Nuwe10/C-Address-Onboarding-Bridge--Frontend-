import { describe, it, expect } from "vitest";
import {
  validateDisplayName,
  hasControlChars,
  codePointCount,
  DISPLAY_NAME_MAX_CODE_POINTS,
} from "@/lib/profile";

// ---------------------------------------------------------------------------
// codePointCount
// ---------------------------------------------------------------------------

describe("codePointCount", () => {
  it("counts ASCII characters correctly", () => {
    expect(codePointCount("hello")).toBe(5);
  });

  it("counts a single emoji as 1, not 2", () => {
    // 😀 is U+1F600 — a surrogate pair in UTF-16, length 2 via String.length
    expect("😀".length).toBe(2); // verifies the UTF-16 problem exists
    expect(codePointCount("😀")).toBe(1); // our function should count it as 1
  });

  it("counts 20 emoji as 20 (not 40 UTF-16 code units)", () => {
    const twentyEmoji = "😀".repeat(20);
    expect(twentyEmoji.length).toBe(40); // UTF-16 code units
    expect(codePointCount(twentyEmoji)).toBe(20); // code points
  });

  it("counts astral-plane characters (musical symbols U+1D100) correctly", () => {
    const astral = "\u{1D100}"; // 𝄀 MUSICAL SYMBOL SINGLE BARLINE
    expect(astral.length).toBe(2); // surrogate pair
    expect(codePointCount(astral)).toBe(1);
  });

  it("counts combining mark sequence: each code point is counted separately", () => {
    // "é" as two code points: U+0065 (e) + U+0301 (combining acute accent)
    const eWithCombining = "e\u0301";
    expect(eWithCombining.length).toBe(2); // two code units (both BMP)
    expect(codePointCount(eWithCombining)).toBe(2); // two code points
  });

  it("counts precomposed character as 1 code point", () => {
    const ePrecomposed = "\u00E9"; // é (single code point U+00E9)
    expect(codePointCount(ePrecomposed)).toBe(1);
  });

  it("returns 0 for empty string", () => {
    expect(codePointCount("")).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// hasControlChars
// ---------------------------------------------------------------------------

describe("hasControlChars", () => {
  it("returns false for normal ASCII text", () => {
    expect(hasControlChars("Hello World")).toBe(false);
  });

  it("returns false for emoji", () => {
    expect(hasControlChars("Hello 😀")).toBe(false);
  });

  it("detects C0 control characters (U+0000–U+001F)", () => {
    expect(hasControlChars("\x00")).toBe(true); // null
    expect(hasControlChars("\x0A")).toBe(true); // newline
    expect(hasControlChars("\x1F")).toBe(true); // unit separator
  });

  it("detects DEL (U+007F)", () => {
    expect(hasControlChars("\x7F")).toBe(true);
  });

  it("detects C1 control characters (U+0080–U+009F)", () => {
    expect(hasControlChars("\x80")).toBe(true);
    expect(hasControlChars("\x9F")).toBe(true);
  });

  it("returns false for text with combining marks", () => {
    expect(hasControlChars("e\u0301")).toBe(false); // e + combining acute
  });
});

// ---------------------------------------------------------------------------
// validateDisplayName
// ---------------------------------------------------------------------------

describe("validateDisplayName", () => {
  it("accepts a short ASCII name", () => {
    const result = validateDisplayName("Alice");
    expect(result.valid).toBe(true);
    expect(result.error).toBeNull();
  });

  it("accepts a name at the 32 code-point limit", () => {
    const exactly32 = "a".repeat(DISPLAY_NAME_MAX_CODE_POINTS);
    const result = validateDisplayName(exactly32);
    expect(result.valid).toBe(true);
  });

  it("rejects a name at 33 code points", () => {
    const tooLong = "a".repeat(DISPLAY_NAME_MAX_CODE_POINTS + 1);
    const result = validateDisplayName(tooLong);
    expect(result.valid).toBe(false);
    expect(result.error).toContain("33");
    expect(result.error).toContain("32");
  });

  // --- Emoji at the boundary ---

  it("accepts exactly 32 emoji (32 code points, 64 UTF-16 units)", () => {
    const exactly32emoji = "😀".repeat(32);
    // String.length reports 64 — the old bug would have rejected this as too long
    expect(exactly32emoji.length).toBe(64);
    const result = validateDisplayName(exactly32emoji);
    expect(result.valid).toBe(true);
  });

  it("rejects 33 emoji as too long, reporting 33 not 66", () => {
    const tooManyEmoji = "😀".repeat(33);
    const result = validateDisplayName(tooManyEmoji);
    expect(result.valid).toBe(false);
    // Error message should say 33, not 66 (the UTF-16 count)
    expect(result.error).toContain("33");
    expect(result.error).not.toContain("66");
  });

  it("accepts a name with astral-plane chars within the 32-cp limit", () => {
    // 10 astral chars + 22 ASCII = 32 code points; UTF-16 length = 42
    const name = "\u{1F600}".repeat(10) + "a".repeat(22);
    expect(name.length).toBe(42); // UTF-16: 20 + 22
    const result = validateDisplayName(name);
    expect(result.valid).toBe(true);
  });

  // --- Combining marks ---

  it("counts combining marks as separate code points", () => {
    // 31 plain letters + 1 combining mark = 32 code points → valid
    const withCombining = "a".repeat(31) + "\u0301";
    expect(codePointCount(withCombining)).toBe(32);
    const result = validateDisplayName(withCombining);
    expect(result.valid).toBe(true);
  });

  it("rejects name exceeding 32 code points when combining marks are included", () => {
    // 32 plain letters + 1 combining mark = 33 code points → invalid
    const tooLong = "a".repeat(32) + "\u0301";
    expect(codePointCount(tooLong)).toBe(33);
    const result = validateDisplayName(tooLong);
    expect(result.valid).toBe(false);
    expect(result.error).toContain("33");
  });

  // --- Control characters ---

  it("rejects name with newline", () => {
    const result = validateDisplayName("Alice\nBob");
    expect(result.valid).toBe(false);
    expect(result.error).toContain("control");
  });

  it("rejects empty string", () => {
    const result = validateDisplayName("");
    expect(result.valid).toBe(false);
  });

  it("rejects whitespace-only string", () => {
    const result = validateDisplayName("   ");
    expect(result.valid).toBe(false);
  });

  // --- Error message consistency ---

  it("error message uses code-point count, matching what the user would count", () => {
    // 20 emoji = 20 code points = 40 UTF-16 code units; error should say 20 over limit
    const twentyOneEmoji = "😀".repeat(33);
    const result = validateDisplayName(twentyOneEmoji);
    expect(result.valid).toBe(false);
    // The reported count should be the code-point count (33), not the UTF-16 count (66)
    const reported = result.error?.match(/\d+/)?.[0];
    expect(Number(reported)).toBe(33);
  });
});
