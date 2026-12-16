// The part of p5.js 0.10.0 (public/web_graphics/p5.js) that sketch.ts uses in global mode.
// Each signature follows the p5.js reference (Context7) and the JSDoc in the copied p5.js 0.10.0.
// Only what sketch.ts calls is declared, so a function 0.10.0 does not have is a type error.

/** A DOM element made by p5 (`p5.Element`). */
interface P5Element {
  /** The underlying HTML element. */
  elt: HTMLElement;
  /** `position([x], [y])`: places the element relative to the upper left of the window. */
  position(x: number, y: number): this;
  /** `style(property, value)`: sets one CSS property. */
  style(property: string, value: string | number): this;
  /** `mousePressed(fxn)`: replaces the element's mouse-pressed handler (0.10.0 always calls `fxn`). */
  mousePressed(fxn: () => void): this;
}

/** `createSlider(...)`: an `<input type="range">`; `value()` is a number in 0.10.0. */
interface P5Slider extends P5Element {
  value(): number;
}

/** `createSelect()`: a `<select>` with `option(name, [value])`; `value()` is the selected option's value. */
interface P5Select extends P5Element {
  option(name: string, value?: string): void;
  value(): string;
  /** `changed(fxn)`: called when the selection changes. */
  changed(fxn: (() => void) | false): this;
}

/** `p5.Image`, returned by `loadImage`. */
interface P5Image {
  width: number;
  height: number;
}

/** `p5.Renderer`, returned by `createCanvas`. */
interface P5Renderer {
  elt: HTMLCanvasElement;
}

// p5 sets `window.canvas` to the main canvas element in global mode (p5.js 0.10.0 `_setProperty`);
// sketch.js then replaces it with the renderer `createCanvas` returns.
interface Window {
  canvas: HTMLCanvasElement | P5Renderer;
}

// Constants (p5.js 0.10.0: LEFT = 'left', CENTER = 'center').
declare const LEFT: "left";
declare const CENTER: "center";

// Environment and input variables.
declare const windowWidth: number;
declare const windowHeight: number;
declare const mouseX: number;
declare const mouseY: number;

// Rendering and DOM.
declare function createCanvas(w: number, h: number): P5Renderer;
declare function createSlider(min: number, max: number, value?: number, step?: number): P5Slider;
declare function createButton(label: string, value?: string): P5Element;
declare function createSelect(multiple?: boolean): P5Select;

// Images.
declare function loadImage(
  path: string,
  successCallback?: (img: P5Image) => void,
  failureCallback?: (event: Event) => void,
): P5Image;
declare function image(img: P5Image, x: number, y: number, width?: number, height?: number): void;

// Shapes, color and state.
declare function clear(): void;
declare function push(): void;
declare function pop(): void;
declare function fill(v1: number, v2?: number, v3?: number, alpha?: number): void;
declare function stroke(v1: number, v2?: number, v3?: number, alpha?: number): void;
declare function strokeWeight(weight: number): void;
declare function line(x1: number, y1: number, x2: number, y2: number): void;
declare function ellipse(x: number, y: number, w: number, h?: number): void;
declare function rect(
  x: number,
  y: number,
  w: number,
  h: number,
  tl?: number,
  tr?: number,
  br?: number,
  bl?: number,
): void;
declare function rectMode(mode: "corner" | "corners" | "center" | "radius"): void;

// Typography.
declare function textSize(theSize: number): void;
declare function textAlign(
  horizAlign: "left" | "center" | "right",
  vertAlign?: "top" | "bottom" | "center" | "alphabetic",
): void;
declare function text(
  str: string | number | boolean | object,
  x: number,
  y: number,
  x2?: number,
  y2?: number,
): void;

// Math, time and data.
declare function abs(n: number): number;
declare function millis(): number;
declare function int(n: string | boolean | number, radix?: number): number;
