// The parts of Mappa (https://unpkg.com/mappa-mundi, loaded by project.html) the sketch uses.
interface MappaStaticOptions {
  lat: number;
  lng: number;
  zoom: number;
  width: number;
  height: number;
  scale: number;
  pitch: number;
  style: string;
}

interface MappaStaticMap {
  imgUrl: string;
  latLngToPixel(lat: number, lng: number): { x: number; y: number };
}

declare class Mappa {
  public constructor(provider: string, key: string);
  public staticMap(options: MappaStaticOptions): MappaStaticMap;
}
