// The visualization module: the p5 page, in global mode. It draws the map, the routes and the
// vehicles, and talks to the simulator module over the WebSocket at /project/simulator.
import type p5 from "p5";
import { stopColor, vehicleAlpha } from "./occupancy.js";
import { simulationTotals, statsPanelLines } from "./simStats.js";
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

let mapImg: p5.Image; // UMN Image generated from myMap
let myMap: MappaStaticMap; // Map from mappa
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- set and never read
let imageWidth: number;
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- set and never read
let imageHeight: number;
const imageX = 250; // Top left position, in pixels, of image
const imageY = 1; // Top left position, in pixels, of image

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

const simInfoYRectPos = 1; // Magic numbers for GUI elements
const simInfoYPos = 15;
const numTimeStepsTextYPos = 50;
const numTimeStepsSliderYPos = 65;
const lineTimeOffsetsYInitTextPos = 120;
const lineTimeOffsetsYInitPos = 140;
const vehiclesTimeOffsetsYOffset = 100;
const runRectYPos = 500;
const runYPos = 515;
const startYPos = 550;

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

  numTimeStepsSlider = createSlider(1, 100, 50, 1);
  numTimeStepsSlider.position(10, numTimeStepsSliderYPos);
  numTimeStepsSlider.style("width", "200px");

  startButton = createButton("Start");
  startButton.position(10, startYPos);
  startButton.style("width", "200px");
  startButton.style("height", "20px");
  startButton.mousePressed(start);

  pauseButton = createButton("Pause");
  pauseButton.position(10, startYPos + 30);
  pauseButton.style("width", "200px");
  pauseButton.style("height", "20px");
  pauseButton.mousePressed(pause);

  lineDropDown = createSelect() as SelectElement;
  lineDropDown.position(10, startYPos + 60);
  lineDropDown.style("width", "200px");
  lineDropDown.style("height", "20px");
  lineDropDown.changed(dropDownSelect);
  lineDropDown.option("");

  showBusesBox = createCheckbox("Show buses", true) as CheckboxElement;
  showBusesBox.position(10, startYPos + 90);
  showBusesBox.style("width", "200px");
  showBusesBox.changed(filterChanged);

  showTrainsBox = createCheckbox("Show trains", true) as CheckboxElement;
  showTrainsBox.position(10, startYPos + 115);
  showTrainsBox.style("width", "200px");
  showTrainsBox.changed(filterChanged);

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
  drawGui();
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
  stroke(0);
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
    textAlign(CENTER);
    textSize(14);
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
      fill(122, 0, 25, vehicleAlpha(vehicle.numPassengers, vehicle.capacity));
      rectMode(CENTER);
      rect(pos.x, pos.y, 45, 30, 20);

      textAlign(CENTER, CENTER);
      fill(0);
      textSize(14);
      text(vehicle.id, pos.x, pos.y);
      pop();
    } else {
      push();
      fill(255, 204, 51, vehicleAlpha(vehicle.numPassengers, vehicle.capacity));
      rectMode(CENTER);
      rect(pos.x, pos.y, 45, 30, 20);

      textAlign(CENTER, CENTER);
      fill(0);
      textSize(14);
      text(vehicle.id, pos.x, pos.y);
      pop();
    }
  }
}

function drawGui(): void {
  // GUI rect
  fill(255, 255, 255, 50);
  rect(1, simInfoYRectPos, 205, 27);
  rect(1, runRectYPos, 205, 27);

  fill(0);

  push();
  textSize(16);
  textAlign(CENTER, CENTER);
  text("Sim Info", 102, simInfoYPos);
  text("Run", 102, runYPos);
  pop();

  textAlign(LEFT, CENTER);
  text(
    `Number of time steps to run:  ${String(numTimeStepsSlider.value())}`,
    10,
    numTimeStepsTextYPos,
    200,
  );
  if (lineTimeOffsetsSliders.length == numLines) {
    for (let i = 0; i < numLines; i++) {
      const slider = lineTimeOffsetsSliders[i];
      const line = lines[i];
      if (slider && line) {
        if (line.type == "BUS_LINE") {
          const sliderText = `Time steps between busses for line ${line.name}: ${String(slider.value())}`;
          text(
            sliderText,
            10,
            lineTimeOffsetsYInitTextPos + vehiclesTimeOffsetsYOffset * i,
            200,
            30,
          );
        } else if (line.type == "TRAIN_LINE") {
          const sliderText = `Time steps between trains for line ${line.name}: ${String(slider.value())}`;
          text(
            sliderText,
            10,
            lineTimeOffsetsYInitTextPos + vehiclesTimeOffsetsYOffset * i,
            200,
            30,
          );
        }
      }
    }
  }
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
    const slider = createSlider(1, 10, 5, 1);
    slider.position(10, lineTimeOffsetsYInitPos + vehiclesTimeOffsetsYOffset * i + 30);
    slider.style("width", "200px");
    lineTimeOffsetsSliders[i] = slider;
  }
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
      fill(0, 0, 0, 50);
      rect(mouseX - 120, mouseY - 55, 120, 55);
      fill(255);
      text(`Num passengers: ${String(vehicle.numPassengers)}`, mouseX - 115, mouseY - 45);
      text(`Capacity: ${String(vehicle.capacity)}`, mouseX - 115, mouseY - 30);
      text(`CO2: ${String(vehicle.co2)}`, mouseX - 115, mouseY - 15);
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
      fill(0, 0, 0, 50);
      rect(mouseX - 120, mouseY - 40, 120, 20);
      fill(255);
      text(`People waiting: ${String(stop.numPeople)}`, mouseX - 115, mouseY - 30);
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
  fill(0, 0, 0, 180);
  rect(
    observedInfoX,
    observedInfoY,
    observedInfoWidth,
    textLines.length * observedInfoLineHeight + 10,
  );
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
  fill(0, 0, 0, 180);
  rect(panelX, statsInfoY, panelWidth, textLines.length * statsInfoLineHeight + 10);
  fill(255);
  textAlign(LEFT, TOP);
  textLines.forEach((textLine, i) => {
    text(textLine, panelX + 8, statsInfoY + 5 + i * statsInfoLineHeight);
  });
  pop();
}

// p5 global mode: the library looks for these on window when the page has loaded
Object.assign(window, { setup, draw });
