// How solid the page draws the body of a vehicle: the fewer passengers, the more see-through.
// And the colour of a stop circle: green, yellow or red by how many people are waiting there.
// Pure: nothing here uses the browser or p5, so the unit tests can import it.

/** The alpha of an empty vehicle: faint, still visible. */
export const MIN_ALPHA = 50;
/** The alpha of a full vehicle: solid. */
export const MAX_ALPHA = 255;

/** The alpha (0 = fully see-through, 255 = solid) of the body of a vehicle. */
export function vehicleAlpha(numPassengers: number, capacity: number): number {
  // no share can be computed: solid, whatever the number of passengers is. This rule comes first.
  if (capacity <= 0) return MAX_ALPHA;
  // full, or more passengers than places: solid
  if (numPassengers >= capacity) return MAX_ALPHA;
  // 50 + 205 × passengers ÷ capacity, rounded to the nearest whole number, a half up
  return Math.round(MIN_ALPHA + ((MAX_ALPHA - MIN_ALPHA) * numPassengers) / capacity);
}

/** How crowded a stop is: few (0–4 waiting), more (5–9) or many (10 or more). */
export type CrowdingLevel = "few" | "more" | "many";
/** A colour as red, green and blue, each 0–255. */
export type Rgb = readonly [number, number, number];

/** The fill of a stop with few people waiting. */
export const STOP_GREEN: Rgb = [76, 175, 80];
/** The fill of a stop with more people waiting. */
export const STOP_YELLOW: Rgb = [255, 235, 59];
/** The fill of a stop with many people waiting. */
export const STOP_RED: Rgb = [244, 67, 54];

/**
 * The crowding level of a stop: ≤ 4 is few, otherwise ≤ 9 is more, otherwise many. A count that is
 * not a valid number (missing, null or NaN) counts as 0, so few. Never throws.
 */
export function crowdingLevel(numPeople: number | null | undefined): CrowdingLevel {
  // not a valid number: counted as 0, so few. This rule comes first: NaN and undefined fail every
  // comparison below and would otherwise be many.
  if (typeof numPeople !== "number" || Number.isNaN(numPeople)) return "few";
  if (numPeople <= 4) return "few";
  if (numPeople <= 9) return "more";
  return "many";
}

/** The fill of a stop circle: the colour of the crowding level of its number of waiting people. */
export function stopColor(numPeople: number | null | undefined): Rgb {
  switch (crowdingLevel(numPeople)) {
    case "few":
      return STOP_GREEN;
    case "more":
      return STOP_YELLOW;
    case "many":
      return STOP_RED;
  }
}
