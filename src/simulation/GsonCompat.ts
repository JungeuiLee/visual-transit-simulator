/**
 * Small stand-ins for the parts of Gson 2.8.6 that the simulator commands use.
 *
 * Output: JsonObject / JsonArray print exactly like Gson's JsonElement.toString() (compact,
 * keys in insertion order, Java int vs double formatting, Gson's string escaping).
 * A TypeScript number does not say whether Java had an int or a double, so each call says it:
 * Java's addProperty(String, Number) is addIntProperty or addDoubleProperty here.
 *
 * Input: getAsInt / getAsString / getAsJsonArray / getAsJsonObject read a value of the parsed
 * client message (JSON.parse output) like Gson's JsonElement.getAsInt(), getAsString(),
 * JsonObject.getAsJsonArray(String) and JsonElement.getAsJsonObject().
 *
 * Thrown errors carry Java's exception message, or the exception class name when Java's
 * message is null.
 */
import { doubleToString, parseInt } from "../model/JavaCompat.js";

interface JsonPrimitive {
  kind: "string" | "int" | "double";
  value: string | number;
}

type JsonElement = JsonObject | JsonArray | JsonPrimitive;

function elementToString(element: JsonElement): string {
  if (element instanceof JsonObject || element instanceof JsonArray) {
    return element.toString();
  }
  if (element.kind === "string") {
    return quote(String(element.value));
  }
  if (element.kind === "int") {
    return String(element.value);
  }
  return doubleToString(Number(element.value));
}

/** Gson JsonWriter.string() with htmlSafe off. */
function quote(s: string): string {
  let out = '"';
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c === 0x22) {
      out += '\\"';
    } else if (c === 0x5c) {
      out += "\\\\";
    } else if (c === 0x09) {
      out += "\\t";
    } else if (c === 0x08) {
      out += "\\b";
    } else if (c === 0x0a) {
      out += "\\n";
    } else if (c === 0x0d) {
      out += "\\r";
    } else if (c === 0x0c) {
      out += "\\f";
    } else if (c < 0x20 || c === 0x2028 || c === 0x2029) {
      out += "\\u" + c.toString(16).padStart(4, "0");
    } else {
      out += s.charAt(i);
    }
  }
  return out + '"';
}

export class JsonObject {
  // A Map keeps insertion order, and set() on an existing key keeps its first position,
  // like Gson's LinkedTreeMap.
  private members = new Map<string, JsonElement>();

  public addProperty(property: string, value: string): void {
    this.members.set(property, { kind: "string", value });
  }

  /** Java addProperty(String, Number) with an int value. */
  public addIntProperty(property: string, value: number): void {
    this.members.set(property, { kind: "int", value });
  }

  /** Java addProperty(String, Number) with a double value. */
  public addDoubleProperty(property: string, value: number): void {
    this.members.set(property, { kind: "double", value });
  }

  public add(property: string, value: JsonObject | JsonArray): void {
    this.members.set(property, value);
  }

  public toString(): string {
    const parts: string[] = [];
    for (const [name, element] of this.members) {
      parts.push(quote(name) + ":" + elementToString(element));
    }
    return "{" + parts.join(",") + "}";
  }
}

export class JsonArray {
  private elements: JsonElement[] = [];

  public add(element: JsonObject): void {
    this.elements.push(element);
  }

  public toString(): string {
    return "[" + this.elements.map(elementToString).join(",") + "]";
  }
}

/** The value of a key in a parsed message; undefined when the key is missing (Java get() → null). */
function getMember(object: Record<string, unknown>, key: string): unknown {
  return Object.hasOwn(object, key) ? object[key] : undefined;
}

/**
 * Gson JsonElement.getAsInt() on a value of the parsed message.
 * Numbers: truncated toward zero, then the low 32 bits (Gson's LazilyParsedNumber.intValue()).
 * Strings: Integer.parseInt. Booleans: Integer.parseInt of "true"/"false" (always fails).
 * A one-element array gives its element's getAsInt(). undefined is Java's null (missing key).
 */
export function getAsInt(value: unknown): number {
  if (value === undefined) {
    throw new Error("java.lang.NullPointerException");
  }
  if (value === null) {
    throw new Error("JsonNull");
  }
  if (typeof value === "number") {
    return Math.trunc(value) | 0;
  }
  if (typeof value === "string") {
    return parseInt(value);
  }
  if (typeof value === "boolean") {
    return parseInt(String(value));
  }
  if (Array.isArray(value)) {
    if (value.length === 1) {
      return getAsInt(value[0]);
    }
    throw new Error("java.lang.IllegalStateException");
  }
  throw new Error("JsonObject");
}

/** Gson JsonObject.get(String).getAsInt(). */
export function getMemberAsInt(object: Record<string, unknown>, key: string): number {
  return getAsInt(getMember(object, key));
}

/**
 * Gson JsonObject.getAsJsonArray(String). Java returns null for a missing key and the caller then
 * throws a NullPointerException on arr.size() with nothing in between, so this throws directly.
 * A value that is not an array is Java's ClassCastException.
 */
export function getAsJsonArray(object: Record<string, unknown>, key: string): unknown[] {
  const value = getMember(object, key);
  if (value === undefined) {
    throw new Error("java.lang.NullPointerException");
  }
  if (!Array.isArray(value)) {
    throw new Error("java.lang.ClassCastException");
  }
  return value;
}

/**
 * Gson JsonElement.getAsJsonObject() on the result of JSON.parse: a plain object is returned,
 * anything else (array, string, number, boolean, null) throws Gson's IllegalStateException message.
 */
export function getAsJsonObject(value: unknown): Record<string, unknown> {
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  throw new Error("Not a JSON Object: " + JSON.stringify(value));
}

/**
 * Gson JsonElement.getAsString() on a value of the parsed message.
 * Strings: themselves. Numbers: their decimal text. Booleans: "true"/"false".
 * A one-element array gives its element's getAsString(). undefined is Java's null (missing key).
 */
export function getAsString(value: unknown): string {
  if (value === undefined) {
    throw new Error("java.lang.NullPointerException");
  }
  if (value === null) {
    throw new Error("JsonNull");
  }
  if (typeof value === "string") {
    return value;
  }
  if (typeof value === "number") {
    return String(value);
  }
  if (typeof value === "boolean") {
    return String(value);
  }
  if (Array.isArray(value)) {
    if (value.length === 1) {
      return getAsString(value[0]);
    }
    throw new Error("java.lang.IllegalStateException");
  }
  throw new Error("JsonObject");
}

/** Gson JsonObject.get(String).getAsString(). */
export function getMemberAsString(object: Record<string, unknown>, key: string): string {
  return getAsString(getMember(object, key));
}
