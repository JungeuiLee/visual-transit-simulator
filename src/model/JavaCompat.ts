/**
 * Small stand-ins for the parts of the Java runtime that the model's report() methods use.
 * No I/O happens here: a PrintStream is whatever the caller passes in.
 */

/** The subset of java.io.PrintStream used by the model. */
export interface PrintStream {
  println(x: string): void;
}

/**
 * Formats a number like Java's Double.toString (Java 19+ shortest-digit algorithm, which
 * matches the digits JavaScript produces).
 *
 * - NaN, Infinity, -Infinity are spelled like Java.
 * - Zero is "0.0" or "-0.0".
 * - For 1e-3 <= |d| < 1e7: plain decimal with at least one digit after the point.
 * - Otherwise: computerized scientific notation "d.dddEn" with at least one digit after the point.
 */
export function doubleToString(d: number): string {
  if (Number.isNaN(d)) {
    return "NaN";
  }
  if (d === Infinity) {
    return "Infinity";
  }
  if (d === -Infinity) {
    return "-Infinity";
  }
  if (d === 0) {
    return Object.is(d, -0) ? "-0.0" : "0.0";
  }
  const abs = Math.abs(d);
  if (abs >= 1e-3 && abs < 1e7) {
    // In this range JavaScript never uses exponential notation.
    const plain = String(d);
    return plain.includes(".") ? plain : plain + ".0";
  }
  // toExponential() without an argument uses as many digits as needed (shortest form),
  // e.g. "1.23456789e+7" or "1e-4".
  const [mantissa, exponent] = d.toExponential().split("e") as [string, string];
  const javaMantissa = mantissa.includes(".") ? mantissa : mantissa + ".0";
  const javaExponent = exponent.startsWith("+") ? exponent.slice(1) : exponent;
  return javaMantissa + "E" + javaExponent;
}

/**
 * Java List.get(i) / array a[i]: returns the element, or throws with the message of Java's
 * IndexOutOfBoundsException / ArrayIndexOutOfBoundsException ("Index 4 out of bounds for length 4").
 */
export function listGet<T>(list: readonly T[], index: number): T {
  if (index < 0 || index >= list.length) {
    throw new Error("Index " + String(index) + " out of bounds for length " + String(list.length));
  }
  return list[index];
}

/**
 * Java String.split with a one-character literal separator: when the separator does not occur
 * the result is [s] (even for ""); otherwise trailing empty strings are removed.
 */
export function javaSplit(s: string, sep: string): string[] {
  if (!s.includes(sep)) {
    return [s];
  }
  const parts = s.split(sep);
  while (parts.length > 0 && parts[parts.length - 1] === "") {
    parts.pop();
  }
  return parts;
}

/** Java String.trim(): removes every character <= U+0020 at both ends (not U+00A0 or U+FEFF). */
export function javaTrim(s: string): string {
  let start = 0;
  let end = s.length;
  while (start < end && s.charCodeAt(start) <= 0x20) {
    start++;
  }
  while (end > start && s.charCodeAt(end - 1) <= 0x20) {
    end--;
  }
  return s.substring(start, end);
}

const JAVA_DOUBLE = /^[+-]?(NaN|Infinity|(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?[fFdD]?)$/;

/**
 * Java Double.valueOf(String) for decimal input: surrounding characters <= U+0020 are ignored,
 * an optional f/F/d/D suffix is allowed, NaN and Infinity may have a sign. Hexadecimal input
 * (0x1p4) is not supported (accepted difference, see docs/rpi/02-simulation/plan.md Q4).
 * Throws with the message of Java's NumberFormatException.
 */
export function parseDouble(s: string): number {
  const trimmed = javaTrim(s);
  if (trimmed === "") {
    throw new Error("empty String");
  }
  if (!JAVA_DOUBLE.test(trimmed)) {
    throw new Error('For input string: "' + s + '"');
  }
  const last = trimmed.charAt(trimmed.length - 1);
  const noSuffix = "fFdD".includes(last) ? trimmed.slice(0, -1) : trimmed;
  return Number(noSuffix);
}

/**
 * Java Integer.parseInt(String) for ASCII digits: optional sign, digits only, 32-bit range.
 * No trimming. Throws with the message of Java's NumberFormatException.
 */
export function parseInt(s: string): number {
  if (!/^[+-]?\d+$/.test(s)) {
    throw new Error('For input string: "' + s + '"');
  }
  const value = Number(s);
  if (value < -2147483648 || value > 2147483647) {
    throw new Error('For input string: "' + s + '"');
  }
  return value === 0 ? 0 : value;
}

/**
 * The text new java.util.Scanner(File) reads with the UTF-8 default charset. A BOM is kept.
 * Java's Scanner treats a decoding error as the end of input, without an exception. For a
 * small file that means no text at all; for a longer one Java first returns some text before
 * the bad bytes, depending on its buffer. Here invalid UTF-8 always gives no text
 * (docs/rpi/02-simulation/plan.md, Deviations).
 */
export function scannerText(bytes: Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    return "";
  }
}

/**
 * The lines java.util.Scanner.nextLine() returns for a whole text: separators are \r\n, \n,
 * \r, U+2028, U+2029 and U+0085; a last line without a separator is kept, and a separator at
 * the very end does not add an empty line.
 */
export function readLines(text: string): string[] {
  if (text === "") {
    return [];
  }
  const lines = text.split(/\r\n|[\n\r\u2028\u2029\u0085]/);
  if (lines[lines.length - 1] === "") {
    lines.pop();
  }
  return lines;
}
