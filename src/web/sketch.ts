// The visualization module: the p5 page, in global mode. It draws the map, the routes and the
// vehicles, and talks to the simulator module over the WebSocket at /project/simulator.
import type p5 from "p5";
import {
  BUS_RGB,
  CONTROL_LEFT,
  CONTROL_WIDTH,
  ID_OUTLINE_RGB,
  LEGEND,
  MAP_X,
  MAP_Y,
  ROUTE_RGB,
  SIDEBAR_WIDTH,
  TRAIN_RGB,
  ID_TEXT_SIZE,
  STOP_ID_BOX,
  VEHICLE_ID_BOX,
  cssColor,
  fitTextSize,
  sidebarLayout,
  type LabelBox,
  type SidebarLayout,
} from "./layout.js";
import {
  MAX_ALPHA,
  MIN_ALPHA,
  STOP_GREEN,
  STOP_RED,
  STOP_YELLOW,
  stopColor,
  vehicleAlpha,
} from "./occupancy.js";
import { simulationTotals, statsPanelLines } from "./simStats.js";
import { runStatus } from "./status.js";
import { SHOW_ALL, isVehicleShown, type VehicleFilter, type VehicleKind } from "./vehicleFilter.js";

/** The replies the page reads, as the server's commands build them. */
interface JsonPosition {
  longitude: number;
  latitude: number;
}
interface InitLinesMessage {
  command: "initLines";
  numLines: number;
  lines: { id: number; name: string; type: string }[];
}
interface UpdateRoutesMessage {
  command: "updateRoutes";
  routes: { id: number; stops: { id: number; numPeople: number; position: JsonPosition }[] }[];
}
interface UpdateVehiclesMessage {
  command: "updateVehicles";
  vehicles: {
    id: number;
    numPassengers: number;
    capacity: number;
    type: string;
    co2: number;
    position: JsonPosition;
  }[];
}
type ServerMessage = InitLinesMessage | UpdateRoutesMessage | UpdateVehiclesMessage;

/** p5's select element: the typings do not declare option()/changed() */
interface SelectElement extends p5.Element {
  option(name: string, value?: string): void;
  changed(fn: () => void): void;
}

/** p5's checkbox (a div with the input and its label): the typings do not declare checked()/changed() */
interface CheckboxElement extends p5.Element {
  checked(): boolean;
  changed(fn: () => void): void;
}

// Mapbox token, inlined at build time from MAPBOX_TOKEN in .env (scripts/build-web.mjs); "" if unset
declare const MAPBOX_TOKEN: string;
const key = MAPBOX_TOKEN;

let mapImg: p5.Image; // map image generated from myMap
let myMap: MappaStaticMap; // Map from mappa
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- set and never read
let imageWidth: number;
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- set and never read
let imageHeight: number;
const imageX = MAP_X; // Top left position, in pixels, of image
const imageY = MAP_Y; // Top left position, in pixels, of image

const updateTime = 1000; // miliseconds
let totalUpdates = 0; // How many times have we called update on the sim
let elapsedTime: number;
let startTime: number;

let socket: WebSocket;
let connected: boolean;

let vehicles: (Bus | Train)[] = [];
let stops: Stop[] = [];
let routes: Route[] = [];

let numLines: number;
const lines: Line[] = [];
const lineTimeOffsetsSliders: p5.Element[] = [];
const lineTimeOffsets: number[] = [];

let numTimeStepsSlider: p5.Element;
let numTimeSteps: number;

let startButton: p5.Element;
let started = false;
let pauseButton: p5.Element;
let paused = false;

// The sidebar (docs/rpi/04-page-design/plan.md): DOM text, placed from layout.ts. The canvas draws
// only the map and what is on it, so the sidebar adds no text to the canvas.
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const ISSUE_DURATION = 10; // time units a line issue lasts (Issue.DURATION in src/model/Issue.ts)
let sidebar: p5.Element; // the background of the sidebar
let titleText: p5.Element;
let statusText: p5.Element;
let simulationHeading: p5.Element;
let timeStepsLabel: p5.Element;
let linesHeading: p5.Element;
const lineLabels: p5.Element[] = [];
let runHeading: p5.Element;
let dropDownLabel: p5.Element;
let filtersHeading: p5.Element;

let observedVehicleText = ""; // text of the observed vehicle, as the server sent it; "" = none
const observedInfoX = imageX + 10; // panel of the text: top left corner of the map
const observedInfoY = imageY + 10;
const observedInfoWidth = 340;
const observedInfoLineHeight = 15;

// the stats panel: the totals of the latest vehicle list, in the top-right corner of the map
const statsInfoMapRight = imageX + 900; // right edge of the map
const statsInfoMinX = observedInfoX + observedInfoWidth + 10; // clear of the observed-vehicle panel
const statsInfoY = imageY + 10;
const statsInfoMinWidth = 220;
const statsInfoLineHeight = 15;

// the panels on the map (observed vehicle, stats, hover boxes): rounded, with a thin outline in the
// border colour of the page (--border in style.css)
const PANEL_RADIUS = 6;
const PANEL_BORDER_RGB = [43, 48, 56] as const;

let lineDropDown: SelectElement;

// the "Show buses" and "Show trains" checkboxes, and which kinds of vehicle they let the page draw
let showBusesBox: CheckboxElement;
let showTrainsBox: CheckboxElement;
let vehicleFilter: VehicleFilter = SHOW_ALL;

// eslint-disable-next-line @typescript-eslint/no-unused-vars -- set and never read
let canvas: p5.Renderer;

// Data for vis. Matches data_structs.h in C++
class Position {
  public constructor(
    public longitude: number,
    public latitude: number,
  ) {}
}
class Bus {
  public constructor(
    public id: number,
    public position: Position,
    public numPassengers: number,
    public capacity: number,
    public co2: number,
  ) {}
}

class Train {
  public constructor(
    public id: number,
    public position: Position,
    public numPassengers: number,
    public capacity: number,
    public co2: number,
  ) {}
}

class Stop {
  public constructor(
    public id: number,
    public position: Position,
    public numPeople: number,
  ) {}
}
class Route {
  public constructor(
    public id: number,
    public stopIndices: number[],
  ) {}
}
class Line {
  public constructor(
    public id: number,
    public name: string,
    public type: string,
  ) {}
}

// messages the page knows how to handle; the server only ever sends the first four
type PageMessage =
  | ServerMessage
  | { command: "observedVehicle"; text: string }
  | { command: "debug"; [k: string]: unknown };

function setupSocket(): void {
  // Handles commands sent up from C++
  socket.onmessage = function got_packet(msg: MessageEvent<string>): void {
    const data = JSON.parse(msg.data) as PageMessage;
    if (data.command == "initLines") {
      onInitLines(data);
    }
    if (data.command == "updateVehicles") {
      onUpdateVehicles(data);
    }
    if (data.command == "updateRoutes") {
      onUpdateRoutes(data);
    }
    if (data.command == "observedVehicle") {
      observedVehicleText = data.text;
    }
    //used for testing purposes
    if (data.command == "debug") {
      console.log(data);
    }
  };

  connected = false;

  // Makes sure that our sim doesn't start until we are connected and have necessary info
  socket.onopen = function (): void {
    connected = true;
    socket.send(JSON.stringify({ command: "initLines" }));
  };
}

function kindOf(vehicle: Bus | Train): VehicleKind {
  return vehicle instanceof Bus ? "bus" : "train";
}

// whether the vehicle is drawn on the map and can be hovered or clicked; the panel of the
// observed vehicle does not depend on it
function isShown(vehicle: Bus | Train): boolean {
  return isVehicleShown(kindOf(vehicle), vehicleFilter);
}

function onInitLines(data: InitLinesMessage): void {
  numLines = int(data.numLines);
  for (const line of data.lines) {
    const id = line.id;
    const name = line.name;
    const type = line.type;
    if (type == "BUS_LINE") {
      lineDropDown.option(`${String(id)} ${name} (Bus)`);
    } else if (type == "TRAIN_LINE") {
      lineDropDown.option(`${String(id)} ${name} (Train)`);
    }
    lines.push(new Line(id, name, type));
  }
  initLineSliders();
  applyLayout(sidebarLayout(numLines));
}

function onUpdateVehicles(data: UpdateVehiclesMessage): void {
  vehicles = [];

  for (const vehicle of data.vehicles) {
    const id = vehicle.id;
    const numPassengers = vehicle.numPassengers;
    const capacity = vehicle.capacity;

    const longitude = vehicle.position.longitude;
    const latitude = vehicle.position.latitude;
    const position = new Position(longitude, latitude);
    const co2 = vehicle.co2;

    if (vehicle.type == "BUS_VEHICLE") {
      vehicles.push(new Bus(id, position, numPassengers, capacity, co2));
    } else if (vehicle.type == "TRAIN_VEHICLE") {
      vehicles.push(new Train(id, position, numPassengers, capacity, co2));
    }
  }
}

function onUpdateRoutes(data: UpdateRoutesMessage): void {
  routes = [];

  for (const route of data.routes) {
    const id = route.id;

    const route_stop_indices: number[] = [];

    for (const stop of route.stops) {
      const stop_id = stop.id;

      const index = stops.findIndex((x) => x.id == stop_id);
      if (index == -1) {
        const numPeople = stop.numPeople;

        const longitude = stop.position.longitude;
        const latitude = stop.position.latitude;
        const position = new Position(longitude, latitude);

        stops.push(new Stop(stop_id, position, numPeople));

        route_stop_indices.push(stops.length - 1);
      } else {
        const known = stops[index];
        if (known) known.numPeople = stop.numPeople;
        route_stop_indices.push(index);
      }
    }
    routes.push(new Route(id, route_stop_indices));
  }
}

function mapClick(): void {
  for (const vehicle of vehicles) {
    if (!isShown(vehicle)) continue; // a hidden vehicle cannot be pointed at
    const currLong = vehicle.position.longitude;
    const currLat = vehicle.position.latitude;
    const pos = myMap.latLngToPixel(currLat, currLong);
    pos.x = pos.x + imageX;
    pos.y = pos.y + imageY;

    // If we are over a vehicle
    if (abs(mouseX - pos.x) < 25 && abs(mouseY - pos.y) < 15) {
      socket.send(JSON.stringify({ command: "registerVehicle", id: vehicle.id }));
      return;
    }
  }
}

function setup(): void {
  console.log(location.port);
  socket = new WebSocket(
    "ws://" + location.hostname + (location.port ? ":" + location.port : "") + "/project/simulator",
    "web_server",
  );
  setupSocket();

  vehicles = [];
  stops = [];
  routes = [];

  canvas = createCanvas(windowWidth, windowHeight);

  textSize(12);
  textFont(FONT);

  // the sidebar: created after the canvas, so it lies over the canvas's left 250 px (where the
  // canvas draws nothing) and under the controls created after it
  sidebar = createDiv("");
  sidebar.addClass("sidebar");
  titleText = createDiv('VTS <span class="accent">·</span> Campus Transit');
  titleText.addClass("app-title");
  statusText = createDiv(
    '<span class="status-dot"></span><span class="status-state"></span><span class="status-step"></span>',
  );
  statusText.addClass("status");
  simulationHeading = createHeading("Simulation");
  timeStepsLabel = createFieldLabel("Time steps");
  linesHeading = createHeading("Lines", "steps apart");
  runHeading = createHeading("Run");
  filtersHeading = createHeading("Filters");

  numTimeStepsSlider = createSlider(1, 100, 50, 1);
  numTimeStepsSlider.style("width", `${String(CONTROL_WIDTH)}px`);

  startButton = createButton("Start");
  startButton.addClass("btn");
  startButton.addClass("btn-primary");
  startButton.style("width", `${String(CONTROL_WIDTH)}px`);
  startButton.mousePressed(start);

  pauseButton = createButton("Pause");
  pauseButton.addClass("btn");
  pauseButton.style("width", `${String(CONTROL_WIDTH)}px`);
  pauseButton.mousePressed(pause);

  // the label says what the dropdown does: a line chosen here stops for ISSUE_DURATION time units
  dropDownLabel = createElement("label", `Stop a line for ${String(ISSUE_DURATION)} time units`);
  dropDownLabel.addClass("field-label");
  dropDownLabel.attribute("for", "line-issue");
  lineDropDown = createSelect() as SelectElement;
  lineDropDown.id("line-issue");
  lineDropDown.style("width", `${String(CONTROL_WIDTH)}px`);
  lineDropDown.changed(dropDownSelect);
  lineDropDown.option("");

  showBusesBox = createCheckbox("Show buses", true) as CheckboxElement;
  showBusesBox.addClass("checkbox");
  showBusesBox.style("width", `${String(CONTROL_WIDTH)}px`);
  showBusesBox.changed(filterChanged);

  showTrainsBox = createCheckbox("Show trains", true) as CheckboxElement;
  showTrainsBox.addClass("checkbox");
  showTrainsBox.style("width", `${String(CONTROL_WIDTH)}px`);
  showTrainsBox.changed(filterChanged);

  createLegend();
  // the line sliders come with initLines; until then the layout has room for two lines
  applyLayout(sidebarLayout(NaN));
  updateSidebar();

  // Image/map information
  const options: MappaStaticOptions = {
    lat: 44.9765,
    lng: -93.215,
    zoom: 13,
    width: 900,
    height: 600,
    scale: 1,
    pitch: 0,
    style: "dark-v9",
  };
  imageWidth = options.width;
  imageHeight = options.height;
  const mappa = new Mappa("Mapbox", key);
  myMap = mappa.staticMap(options);
  mapImg = loadImage(myMap.imgUrl);
  const canvasElement = document.getElementById("defaultCanvas0");
  if (canvasElement) canvasElement.onclick = mapClick;
}

// a checkbox changed: only what the page draws changes, nothing is sent to the simulator
function filterChanged(): void {
  vehicleFilter = { showBuses: showBusesBox.checked(), showTrains: showTrainsBox.checked() };
}

function dropDownSelect(): void {
  if (started && connected) {
    const item = String(lineDropDown.value());
    const identifier = item.split(" ")[0] ?? "";
    if (identifier != "") {
      socket.send(JSON.stringify({ command: "lineIssue", id: identifier }));
    }
  }
}

function draw(): void {
  if (started && connected) {
    update();
  }
  render();
  updateSidebar();
  drawObservedInfo();
  drawStatsPanel(); // over the map and the observed-vehicle panel, under the hover boxes
  drawInfo();
}

function update(): void {
  // Send down commands to C++
  socket.send(JSON.stringify({ command: "getRoutes" }));
  socket.send(JSON.stringify({ command: "getVehicles" }));

  // Only update every specified timestep
  elapsedTime = millis() - startTime;
  if (elapsedTime > updateTime && totalUpdates < numTimeSteps) {
    socket.send(JSON.stringify({ command: "update" }));
    startTime = millis();
    if (paused) {
      totalUpdates--;
    }
    totalUpdates++;
  }
}

function render(): void {
  clear();

  image(mapImg, imageX, imageY);

  push();
  stroke(...ROUTE_RGB); // light grey: a black line is lost on the dark map
  // draw routes
  for (const route of routes) {
    for (let j = 0; j < route.stopIndices.length - 1; j++) {
      const stop1 = stops[route.stopIndices[j] ?? -1];
      const stop2 = stops[route.stopIndices[j + 1] ?? -1];
      if (!stop1 || !stop2) continue;
      const currLong1 = stop1.position.longitude;
      const currLat1 = stop1.position.latitude;
      const pos1 = myMap.latLngToPixel(currLat1, currLong1); // draw on image from lat long
      pos1.x = pos1.x + imageX;
      pos1.y = pos1.y + imageY;

      const currLong2 = stop2.position.longitude;
      const currLat2 = stop2.position.latitude;
      const pos2 = myMap.latLngToPixel(currLat2, currLong2);
      pos2.x = pos2.x + imageX;
      pos2.y = pos2.y + imageY;

      strokeWeight(4);
      line(pos1.x, pos1.y, pos2.x, pos2.y);
    }
  }
  pop();

  // draw stops
  for (const stop of stops) {
    const currLong = stop.position.longitude;
    const currLat = stop.position.latitude;
    const pos = myMap.latLngToPixel(currLat, currLong);
    pos.x = pos.x + imageX;
    pos.y = pos.y + imageY;

    fill(...stopColor(stop.numPeople));
    ellipse(pos.x, pos.y, 25, 25);

    push();
    fill(0);
    // centred on both axes, and small enough to stay inside the circle with any font
    textAlign(CENTER, CENTER);
    textSize(fittedIdSize(String(stop.id), STOP_ID_BOX));
    text(stop.id, pos.x, pos.y);
    pop();
  }

  // draw vehicles
  for (const vehicle of vehicles) {
    if (!isShown(vehicle)) continue;
    const currLong = vehicle.position.longitude;
    const currLat = vehicle.position.latitude;
    const pos = myMap.latLngToPixel(currLat, currLong);
    pos.x = pos.x + imageX;
    pos.y = pos.y + imageY;

    if (vehicle instanceof Bus) {
      push();
      fill(...BUS_RGB, vehicleAlpha(vehicle.numPassengers, vehicle.capacity));
      rectMode(CENTER);
      rect(pos.x, pos.y, 45, 30, 20);
      drawVehicleId(vehicle.id, pos.x, pos.y);
      pop();
    } else {
      push();
      fill(...TRAIN_RGB, vehicleAlpha(vehicle.numPassengers, vehicle.capacity));
      rectMode(CENTER);
      rect(pos.x, pos.y, 45, 30, 20);
      drawVehicleId(vehicle.id, pos.x, pos.y);
      pop();
    }
  }
}

// The size of an id centred at its anchor: ID_TEXT_SIZE, or smaller when the ink of the text in
// the page's font would reach out of `box`. The font is the machine's system-ui font, so its width
// is not known in advance: it is measured.
function fittedIdSize(label: string, box: LabelBox): number {
  push();
  textAlign(CENTER, CENTER);
  textSize(ID_TEXT_SIZE);
  const m = (drawingContext as CanvasRenderingContext2D).measureText(label);
  pop();
  return fitTextSize(
    ID_TEXT_SIZE,
    {
      left: m.actualBoundingBoxLeft,
      right: m.actualBoundingBoxRight,
      ascent: m.actualBoundingBoxAscent,
      descent: m.actualBoundingBoxDescent,
    },
    box,
  );
}

// The id of a vehicle: black, with a thin light outline so that it reads on a dark, see-through
// body. The outline is drawn first, with no fill, so the only text filled is the black id. The
// size keeps the id and its outline well inside the body with any font (VEHICLE_ID_BOX).
function drawVehicleId(id: number, x: number, y: number): void {
  const size = fittedIdSize(String(id), VEHICLE_ID_BOX);
  push();
  textAlign(CENTER, CENTER);
  textSize(size);
  noFill();
  stroke(...ID_OUTLINE_RGB, 200);
  strokeWeight(2);
  strokeJoin(ROUND);
  text(id, x, y);
  pop();
  push();
  textAlign(CENTER, CENTER);
  textSize(size);
  noStroke();
  fill(0);
  text(id, x, y);
  pop();
}

// ---------------------------------------------------------------------------- the sidebar (DOM)

/** A group heading of the sidebar (Simulation, Lines, Run, Filters), with an optional note on the right. */
function createHeading(title: string, note?: string): p5.Element {
  const heading = createDiv("");
  heading.addClass("group-heading");
  const titleSpan = document.createElement("span");
  titleSpan.className = "heading-title";
  titleSpan.textContent = title;
  (heading.elt as HTMLElement).append(titleSpan);
  if (note !== undefined) {
    const noteSpan = document.createElement("span");
    noteSpan.className = "heading-note";
    noteSpan.textContent = note;
    (heading.elt as HTMLElement).append(noteSpan);
  }
  return heading;
}

/** A label of the sidebar: a name on the left, a value on the right. */
function createFieldLabel(name: string): p5.Element {
  const label = createDiv("");
  label.addClass("field-label");
  const nameSpan = document.createElement("span");
  nameSpan.className = "name";
  nameSpan.textContent = name;
  const valueSpan = document.createElement("span");
  valueSpan.className = "value";
  (label.elt as HTMLElement).append(nameSpan, valueSpan);
  return label;
}

/** Sets the text of an element only when it changed, so the page does not touch the DOM each frame. */
function setText(element: Element | null, value: string): void {
  if (element && element.textContent !== value) element.textContent = value;
}

function valueOf(label: p5.Element): Element | null {
  return (label.elt as HTMLElement).querySelector(".value");
}

/** Puts every part of the sidebar at its place. */
function applyLayout(layout: SidebarLayout): void {
  sidebar.style("height", `${String(layout.bottom)}px`);
  sidebar.style("width", `${String(SIDEBAR_WIDTH)}px`);
  titleText.position(CONTROL_LEFT, layout.title);
  statusText.position(CONTROL_LEFT, layout.status);
  simulationHeading.position(CONTROL_LEFT, layout.simulationHeading);
  timeStepsLabel.position(CONTROL_LEFT, layout.timeStepsLabel);
  numTimeStepsSlider.position(CONTROL_LEFT, layout.timeStepsSlider);
  linesHeading.position(CONTROL_LEFT, layout.linesHeading);
  lineLabels.forEach((label, i) => {
    const top = layout.lineLabels[i];
    if (top !== undefined) label.position(CONTROL_LEFT, top);
  });
  lineTimeOffsetsSliders.forEach((slider, i) => {
    const top = layout.lineSliders[i];
    if (top !== undefined) slider.position(CONTROL_LEFT, top);
  });
  runHeading.position(CONTROL_LEFT, layout.runHeading);
  startButton.position(CONTROL_LEFT, layout.start);
  pauseButton.position(CONTROL_LEFT, layout.pause);
  dropDownLabel.position(CONTROL_LEFT, layout.dropdownLabel);
  lineDropDown.position(CONTROL_LEFT, layout.dropdown);
  filtersHeading.position(CONTROL_LEFT, layout.filtersHeading);
  showBusesBox.position(CONTROL_LEFT, layout.showBuses);
  showTrainsBox.position(CONTROL_LEFT, layout.showTrains);
}

/** The texts and states of the sidebar that change: slider values, the status, the buttons. */
function updateSidebar(): void {
  setText(valueOf(timeStepsLabel), String(numTimeStepsSlider.value()));
  lineLabels.forEach((label, i) => {
    const slider = lineTimeOffsetsSliders[i];
    if (slider) setText(valueOf(label), String(slider.value()));
  });

  const status = runStatus({
    started,
    paused,
    totalUpdates,
    numTimeSteps: started ? numTimeSteps : undefined,
    sliderTimeSteps: Number(numTimeStepsSlider.value()),
  });
  const statusElement = statusText.elt as HTMLElement;
  if (statusElement.dataset.state !== status.state) statusElement.dataset.state = status.state;
  setText(statusElement.querySelector(".status-state"), status.label);
  setText(statusElement.querySelector(".status-step"), status.step);

  const startElement = startButton.elt as HTMLElement;
  startElement.classList.toggle("is-started", started);
  const pauseElement = pauseButton.elt as HTMLElement;
  pauseElement.classList.toggle("is-idle", !started);
  pauseElement.classList.toggle("is-paused", paused);
  const pressed = paused ? "true" : "false";
  if (pauseElement.getAttribute("aria-pressed") !== pressed) {
    pauseElement.setAttribute("aria-pressed", pressed);
  }
}

/** The legend under the map: stop colours, vehicle colours, and how solid a vehicle is drawn. */
function createLegend(): void {
  const stop = (rgb: typeof STOP_GREEN, key: string, label: string): string =>
    `<span class="legend-item"><span class="swatch-stop" data-legend="${key}" style="background-color: ${cssColor(rgb)}"></span>${label}</span>`;
  const vehicle = (rgb: typeof BUS_RGB, key: string, label: string): string =>
    `<span class="legend-item"><span class="swatch-vehicle" data-legend="${key}" style="background-color: ${cssColor(rgb)}"></span>${label}</span>`;
  const load = `linear-gradient(to right, ${cssColor(BUS_RGB, MIN_ALPHA)}, ${cssColor(BUS_RGB, MAX_ALPHA)})`;
  const legend = createDiv(
    `<div class="legend-group"><span class="legend-title">Stops · people waiting</span>` +
      stop(STOP_GREEN, "stop-few", "0–4") +
      stop(STOP_YELLOW, "stop-more", "5–9") +
      stop(STOP_RED, "stop-many", "10+") +
      `</div><div class="legend-group"><span class="legend-title">Vehicles</span>` +
      vehicle(BUS_RGB, "bus", "Bus") +
      vehicle(TRAIN_RGB, "train", "Train") +
      `</div><div class="legend-group"><span class="legend-title">Load</span>` +
      `<span class="legend-item">Empty<span class="swatch-load" data-legend="load" style="background-image: ${load}"></span>Full</span>` +
      `<span class="legend-note">More solid = more passengers</span></div>` +
      `<div class="legend-group legend-hint">Click a vehicle to follow it · point at a stop or a vehicle for details</div>`,
  );
  legend.addClass("legend");
  legend.id("legend");
  legend.position(LEGEND.x, LEGEND.y);
  legend.style("width", `${String(LEGEND.width)}px`);
  legend.style("height", `${String(LEGEND.height)}px`);
}

function doNothing(): void {
  // the Start button does nothing after the first click
}

function start(): void {
  startButton.mousePressed(doNothing);
  for (let i = 0; i < lineTimeOffsetsSliders.length; i++) {
    const slider = lineTimeOffsetsSliders[i];
    if (slider) lineTimeOffsets[i] = Number(slider.value());
  }
  numTimeSteps = Number(numTimeStepsSlider.value());
  socket.send(
    JSON.stringify({
      command: "start",
      numTimeSteps: numTimeSteps,
      timeBetweenVehicles: lineTimeOffsets,
    }),
  );
  started = true;
  elapsedTime = millis();
  startTime = millis();
}

function pause(): void {
  if (started) {
    socket.send(JSON.stringify({ command: "pause" }));
    paused = !paused;
    const label = (pauseButton.elt as HTMLElement).childNodes[0];
    if (label) {
      label.nodeValue = paused ? "Resume" : "Pause";
    }
  }
}

function initLineSliders(): void {
  for (let i = 0; i < numLines; i++) {
    const line = lines[i];
    const kind = line?.type == "TRAIN_LINE" ? "train" : "bus";
    const label = createFieldLabel(`${line?.name ?? ""} (${kind})`);
    const plural = kind === "bus" ? "buses" : "trains";
    label.attribute("title", `Time steps between ${plural} for line ${line?.name ?? ""}`);
    lineLabels[i] = label;
    const slider = createSlider(1, 10, 5, 1);
    slider.style("width", `${String(CONTROL_WIDTH)}px`);
    lineTimeOffsetsSliders[i] = slider;
  }
}

// A box near the pointer, right edge at the pointer, bottom 0 px (vehicle) or 20 px (stop) above
// it, wide enough for its longest line: white text on a dark panel, like the panels on the map.
function drawHoverBox(textLines: string[], top: number, height: number): void {
  push();
  textSize(12);
  const boxWidth = Math.max(120, ...textLines.map((l) => textWidth(l) + 16));
  stroke(...PANEL_BORDER_RGB);
  strokeWeight(1);
  fill(0, 0, 0, 200);
  rect(mouseX - boxWidth, top, boxWidth, height, PANEL_RADIUS);
  noStroke();
  fill(255);
  textAlign(LEFT, CENTER);
  textLines.forEach((textLine, i) => {
    text(textLine, mouseX - boxWidth + 8, top + 10 + i * 15);
  });
  pop();
}

function drawInfo(): void {
  // draw vehicle info when moused over
  for (const vehicle of vehicles) {
    if (!isShown(vehicle)) continue; // a hidden vehicle cannot be pointed at
    const currLong = vehicle.position.longitude;
    const currLat = vehicle.position.latitude;
    const pos = myMap.latLngToPixel(currLat, currLong);
    pos.x = pos.x + imageX;
    pos.y = pos.y + imageY;

    // if we are over the vehicle
    if (abs(mouseX - pos.x) < 25 && abs(mouseY - pos.y) < 15) {
      drawHoverBox(
        [
          `Num passengers: ${String(vehicle.numPassengers)}`,
          `Capacity: ${String(vehicle.capacity)}`,
          `CO2: ${String(vehicle.co2)}`,
        ],
        mouseY - 55,
        50,
      );
      return;
    }
  }
  // draw stop info when moused over
  for (const stop of stops) {
    const currLong = stop.position.longitude;
    const currLat = stop.position.latitude;
    const pos = myMap.latLngToPixel(currLat, currLong);
    pos.x = pos.x + imageX; //(windowWidth - imageWidth) / 2;
    pos.y = pos.y + imageY; //(windowHeight - imageHeight) / 2;

    if (abs(mouseX - pos.x) < 13 && abs(mouseY - pos.y) < 13) {
      drawHoverBox([`People waiting: ${String(stop.numPeople)}`], mouseY - 40, 20);
      break;
    }
  }
}

// The text of the observed vehicle: white lines on a dark panel over the map. No text, no panel.
function drawObservedInfo(): void {
  if (observedVehicleText == "") {
    return;
  }
  const textLines = observedVehicleText.split("\n");
  push();
  stroke(...PANEL_BORDER_RGB);
  strokeWeight(1);
  fill(0, 0, 0, 180);
  rect(
    observedInfoX,
    observedInfoY,
    observedInfoWidth,
    textLines.length * observedInfoLineHeight + 10,
    PANEL_RADIUS,
  );
  noStroke();
  fill(255);
  textSize(12);
  textAlign(LEFT, TOP);
  textLines.forEach((textLine, i) => {
    text(textLine, observedInfoX + 8, observedInfoY + 5 + i * observedInfoLineHeight);
  });
  pop();
}

// The totals of every active vehicle, whether the vehicle type filter draws it or not: white lines
// on a dark panel in the top-right corner of the map. `vehicles` starts empty and changes only
// when an updateVehicles reply arrives, so the panel shows zeros before Start (or with no
// connection) and keeps its numbers while the simulation does not advance.
function drawStatsPanel(): void {
  const textLines = statsPanelLines(simulationTotals(vehicles));
  push();
  textSize(12);
  // wide enough for the longest line, so large values are not cut off
  const panelWidth = Math.max(statsInfoMinWidth, ...textLines.map((l) => textWidth(l) + 16));
  // 10 px inside the map, or inside the canvas when the window is too narrow to show the whole map
  const panelRight = Math.min(statsInfoMapRight, width) - 10;
  const panelX = Math.max(statsInfoMinX, panelRight - panelWidth);
  stroke(...PANEL_BORDER_RGB);
  strokeWeight(1);
  fill(0, 0, 0, 180);
  rect(panelX, statsInfoY, panelWidth, textLines.length * statsInfoLineHeight + 10, PANEL_RADIUS);
  noStroke();
  fill(255);
  textAlign(LEFT, TOP);
  textLines.forEach((textLine, i) => {
    text(textLine, panelX + 8, statsInfoY + 5 + i * statsInfoLineHeight);
  });
  pop();
}

// p5 global mode: the library looks for these on window when the page has loaded
Object.assign(window, { setup, draw });
