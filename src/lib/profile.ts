/**
 * Profile display-name validation helpers.
 *
 * ## Character counting
 *
 * JavaScript strings are encoded in UTF-16 so `String.prototype.length` counts
 * UTF-16 *code units*, not visible characters. A single emoji or any character
 * in Unicode's astral planes (U+10000 and above) is represented by a *surrogate
 * pair* — two code units — and therefore counts as **2** with `String.length`
 * but as **1** character.
 *
 * This file counts display-name length by Unicode **code points** via
 * `[...string].length` (spread exploits the string iterator, which steps by
 * code point). This ensures that a 20-emoji name is correctly reported as
 * 20 characters, not 40.
 *
 * The 32-character cap therefore means **32 code points**. Combining characters
 * (e.g. accent + base letter as separate code points, U+0301) each count as
 * one code point, which is consistent with the code-point definition. If
 * grapheme-cluster counting (where "e" + U+0301 counts as one character) is
 * preferred in the future, replace the code-point counting helper with an
 * `Intl.Segmenter` implementation — the tests in profile.test.ts document
 * the current chosen semantics so the change is hard to miss.
 */

/** Maximum number of Unicode code points in a display name. */
export const DISPLAY_NAME_MAX_CODE_POINTS = 32;

/**
 * Returns the number of Unicode code points in `value`.
 *
 * Spreading a string via `[...s]` uses the string iterator, which yields one
 * entry per code point regardless of how many UTF-16 code units that code
 * point occupies. This is the correct way to count characters when the string
 * may contain emoji or other astral-plane characters.
 */
export function codePointCount(value: string): number {
  return [...value].length;
}

/**
 * Returns true when `value` contains a C0 or C1 control character.
 *
 * Iterates by code point (not code unit) so surrogate pairs in the control
 * range are also caught — though Unicode does not assign control characters
 * in the astral planes, this keeps the implementation consistent with the
 * rest of this module.
 */
export function hasControlChars(value: string): boolean {
  for (const char of value) {
    const cp = char.codePointAt(0);
    if (cp === undefined) continue;
    // C0 controls: U+0000–U+001F; C1 controls: U+007F–U+009F
    if (cp <= 0x1f || (cp >= 0x7f && cp <= 0x9f)) return true;
  }
  return false;
}

export interface ValidationResult {
  valid: boolean;
  /** Human-readable error message using code-point counts, or null when valid. */
  error: string | null;
}

/**
 * Validates a display name against the following rules:
 *
 * 1. Must not be empty.
 * 2. Must not exceed `DISPLAY_NAME_MAX_CODE_POINTS` Unicode code points.
 * 3. Must not contain C0/C1 control characters.
 *
 * The length in the error message is reported in *code points* — the same unit
 * used to check the limit — so the number the user sees always matches what
 * they would count visually.
 *
 * @param value - The raw string entered by the user.
 */
export function validateDisplayName(value: string): ValidationResult {
  if (!value || value.trim().length === 0) {
    return { valid: false, error: "Display name must not be empty." };
  }

  const count = codePointCount(value);
  if (count > DISPLAY_NAME_MAX_CODE_POINTS) {
    return {
      valid: false,
      error: `Display name is too long: ${count} characters (maximum is ${DISPLAY_NAME_MAX_CODE_POINTS}).`,
    };
  }

  if (hasControlChars(value)) {
    return { valid: false, error: "Display name must not contain control characters." };
  }

  return { valid: true, error: null };
}
