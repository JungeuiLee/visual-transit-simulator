// The part of Mappa (https://unpkg.com/mappa-mundi/dist/mappa.js, 0.0.5) that sketch.ts uses.
// project.html loads it as a classic script, which defines the global `Mappa` class.

/** Options of `Mappa.staticMap(options)` for the Mapbox provider, as sketch.ts passes them. */
interface MappaStaticMapOptions {
  lat: number;
  lng: number;
  zoom: number;
  width: number;
  height: number;
  scale: number;
  pitch: number;
  style: string;
}

/** A static map (`Mapbox` provider): the image URL and the lat/lng → pixel projection. */
interface MappaStaticMap {
  /** URL of the Mapbox Static Images request (only the prefix when the key is empty). */
  imgUrl: string;
  /** Pixel position on the map image (origin at its top left) of a latitude/longitude. */
  latLngToPixel(lat: number, lng: number): { x: number; y: number };
}

declare class Mappa {
  constructor(provider: string, key: string);
  staticMap(options: MappaStaticMapOptions): MappaStaticMap;
}
