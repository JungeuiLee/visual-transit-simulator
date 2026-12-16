const key = "";

// Classic script in p5's global mode (no import/export): p5 calls the global setup() and draw().
// imageHeight is assigned and never read, as in sketch.js.
/* exported setup, draw, imageHeight */

let mapImg: P5Image; // UMN Image generated from myMap
let myMap: MappaStaticMap; // Map from mappa
let imageWidth: number;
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
const lineTimeOffsetsSliders: P5Slider[] = [];
const lineTimeOffsets: number[] = [];

let numTimeStepsSlider: P5Slider;
let numTimeSteps: number;

let startButton: P5Element;
let started = false;
let pauseButton: P5Element;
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

let lineDropDown: P5Select;
let observedVehicleText = "";

// Globals the Java sketch.js assigns without declaring them (same names, same global lifetime).
// `name` and `canvas` are not here: the Java sketch writes the browser's `window.name` and the
// `window.canvas` that p5 sets in global mode, and so does this port.
let id: number;
let type: string;
let numPassengers: number;
let capacity: number;
let position: Position;
let co2: number;
let route_stop_indices: number[];
let stop_id: number;
let numPeople: number;
let identifier: string;

// Data for vis. Matches data_structs.h in C++
class Position {
  longitude: number;
  latitude: number;
  constructor(longitude: number, latitude: number) {
    this.longitude = longitude;
    this.latitude = latitude;
  }
}
class Bus {
  id: number;
  position: Position;
  numPassengers: number;
  capacity: number;
  co2: number;
  // Like sketch.js: the parameter is misspelled and the global numPassengers is stored.
  constructor(id: number, position: Position, numPasengers: number, capacity: number, co2: number) {
    this.id = id;
    this.position = position;
    this.numPassengers = numPassengers;
    this.capacity = capacity;
    this.co2 = co2;
  }
}

class Train {
  id: number;
  position: Position;
  numPassengers: number;
  capacity: number;
  co2: number;
  // Like sketch.js: the parameter is misspelled and the global numPassengers is stored.
  constructor(id: number, position: Position, numPasengers: number, capacity: number, co2: number) {
    this.id = id;
    this.position = position;
    this.numPassengers = numPassengers;
    this.capacity = capacity;
    this.co2 = co2;
  }
}

class Stop {
  id: number;
  position: Position;
  numPeople: number;
  constructor(id: number, position: Position, numPeople: number) {
    this.id = id;
    this.position = position;
    this.numPeople = numPeople;
  }
}
class Route {
  id: number;
  stopIndices: number[];
  constructor(id: number, stopIndices: number[]) {
    this.id = id;
    this.stopIndices = stopIndices;
  }
}
class Line {
  id: number;
  name: string;
  type: string;
  constructor(id: number, name: string, type: string) {
    this.id = id;
    this.name = name;
    this.type = type;
  }
}

// Messages from the server, as JSON.parse returns them (types only).
interface JsonPosition {
  longitude: number;
  latitude: number;
}
interface InitLinesMessage {
  command: "initLines";
  numLines: number;
  lines: { id: number; name: string; type: string }[];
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
interface UpdateRoutesMessage {
  command: "updateRoutes";
  routes: { id: number; stops: { id: number; numPeople: number; position: JsonPosition }[] }[];
}
interface ObservedVehicleMessage {
  command: "observedVehicle";
  text: string;
}
interface DebugMessage {
  command: "debug";
}
type ServerMessage =
  | InitLinesMessage
  | UpdateVehiclesMessage
  | UpdateRoutesMessage
  | ObservedVehicleMessage
  | DebugMessage;

function setupSocket() {
  try {
    // Handles commands sent up from C++
    socket.onmessage = function got_packet(msg: MessageEvent<string>) {
      const data = JSON.parse(msg.data) as ServerMessage;
      if (data.command == "initLines") {
        numLines = int(data.numLines);
        for (const jsonLine of data.lines) {
          id = jsonLine.id;
          window.name = jsonLine.name;
          type = jsonLine.type;
          if (type == "BUS_LINE") {
            lineDropDown.option(String(id) + " " + window.name + " (Bus)");
          } else if (type == "TRAIN_LINE") {
            lineDropDown.option(String(id) + " " + window.name + " (Train)");
          }
          lines.push(new Line(id, window.name, type));
        }
        initLineSliders();
      }
      if (data.command == "updateVehicles") {
        vehicles = [];

        for (const jsonVehicle of data.vehicles) {
          id = jsonVehicle.id;
          numPassengers = jsonVehicle.numPassengers;
          capacity = jsonVehicle.capacity;

          const longitude = jsonVehicle.position.longitude;
          const latitude = jsonVehicle.position.latitude;
          position = new Position(longitude, latitude);
          co2 = jsonVehicle.co2;

          if (jsonVehicle.type == "BUS_VEHICLE") {
            vehicles.push(new Bus(id, position, numPassengers, capacity, co2));
          } else if (jsonVehicle.type == "TRAIN_VEHICLE") {
            vehicles.push(new Train(id, position, numPassengers, capacity, co2));
          }
        }
      }
      if (data.command == "updateRoutes") {
        routes = [];

        for (const jsonRoute of data.routes) {
          id = jsonRoute.id;

          route_stop_indices = [];

          for (const jsonStop of jsonRoute.stops) {
            stop_id = jsonStop.id;

            const index = stops.findIndex((x) => x.id == stop_id);
            if (index == -1) {
              numPeople = jsonStop.numPeople;

              const longitude = jsonStop.position.longitude;
              const latitude = jsonStop.position.latitude;
              position = new Position(longitude, latitude);

              stops.push(new Stop(stop_id, position, numPeople));

              route_stop_indices.push(stops.length - 1);
            } else {
              stops[index].numPeople = jsonStop.numPeople;
              route_stop_indices.push(index);
            }
          }
          routes.push(new Route(id, route_stop_indices));
        }
      }
      if (data.command == "observedVehicle") {
        observedVehicleText = data.text;
      }
      //used for testing purposes
      if (data.command == "debug") {
        console.log(data);
      }
    };
  } catch (exception) {
    alert("<p>Error" + String(exception));
  }

  connected = false;

  // Makes sure that our sim doesn't start until we are connected and have necessary info
  socket.onopen = function () {
    connected = true;
    socket.send(JSON.stringify({ command: "initLines" }));
  };
}

// sketch.js declares an unused `event` parameter; the click event is still passed and ignored.
function mapClick() {
  for (const vehicle of vehicles) {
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

function setup() {
  console.log(location.port);
  socket = new WebSocket(
    "ws://" + location.hostname + (location.port ? ":" + location.port : "") + "/project/simulator",
    "web_server",
  );
  setupSocket();

  vehicles = [];
  stops = [];
  routes = [];

  window.canvas = createCanvas(windowWidth, windowHeight);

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

  lineDropDown = createSelect();
  lineDropDown.position(10, startYPos + 60);
  lineDropDown.style("width", "200px");
  lineDropDown.style("height", "20px");
  lineDropDown.changed(dropDownSelect);
  lineDropDown.option("");

  // Image/map information
  const options = {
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
  // The canvas p5 creates; the cast only states its element type (sketch.js has no check).
  (document.getElementById("defaultCanvas0") as HTMLCanvasElement).onclick = mapClick;
}

function dropDownSelect() {
  if (started && connected) {
    const item = lineDropDown.value();
    identifier = item.split(" ")[0];
    if (identifier != "") {
      socket.send(JSON.stringify({ command: "lineIssue", id: identifier }));
    }
  }
}

function draw() {
  if (started && connected) {
    update();
  }
  render();
  drawGui();
  drawObservedInfo();
  drawInfo();
}

function update() {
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

function render() {
  clear();

  image(mapImg, imageX, imageY);

  push();
  stroke(0);
  // draw routes
  for (const route of routes) {
    for (let j = 0; j < route.stopIndices.length - 1; j++) {
      const currLong1 = stops[route.stopIndices[j]].position.longitude;
      const currLat1 = stops[route.stopIndices[j]].position.latitude;
      const pos1 = myMap.latLngToPixel(currLat1, currLong1); // draw on image from lat long
      pos1.x = pos1.x + imageX;
      pos1.y = pos1.y + imageY;

      const currLong2 = stops[route.stopIndices[j + 1]].position.longitude;
      const currLat2 = stops[route.stopIndices[j + 1]].position.latitude;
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

    fill(255);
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
    const currLong = vehicle.position.longitude;
    const currLat = vehicle.position.latitude;
    const pos = myMap.latLngToPixel(currLat, currLong);
    pos.x = pos.x + imageX;
    pos.y = pos.y + imageY;

    if (vehicle instanceof Bus) {
      push();
      fill(122, 0, 25, 255);
      rectMode(CENTER);
      rect(pos.x, pos.y, 45, 30, 20);

      textAlign(CENTER, CENTER);
      fill(0);
      textSize(14);
      text(vehicle.id, pos.x, pos.y);
      pop();
    } else if (vehicle instanceof Train) {
      push();
      fill(255, 204, 51, 255);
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

function drawGui() {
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
    "Number of time steps to run:  " + String(numTimeStepsSlider.value()),
    10,
    numTimeStepsTextYPos,
    200,
  );
  if (lineTimeOffsetsSliders.length == numLines) {
    for (let i = 0; i < numLines; i++) {
      // sketch.js: `!= undefined && != null`; `!= undefined` alone is the same test.
      if (lineTimeOffsetsSliders.at(i) != undefined) {
        if (lines[i].type == "BUS_LINE") {
          const sliderText =
            "Time steps between busses for line " +
            lines[i].name +
            ": " +
            String(lineTimeOffsetsSliders[i].value());
          text(
            sliderText,
            10,
            lineTimeOffsetsYInitTextPos + vehiclesTimeOffsetsYOffset * i,
            200,
            30,
          );
        } else if (lines[i].type == "TRAIN_LINE") {
          const sliderText =
            "Time steps between trains for line " +
            lines[i].name +
            ": " +
            String(lineTimeOffsetsSliders[i].value());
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

function doNothing() {
  // The Start button's handler after its first press.
}

function start() {
  startButton.mousePressed(doNothing);
  for (let i = 0; i < lineTimeOffsetsSliders.length; i++) {
    lineTimeOffsets[i] = lineTimeOffsetsSliders[i].value();
  }
  numTimeSteps = numTimeStepsSlider.value();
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

function pause() {
  if (started) {
    socket.send(JSON.stringify({ command: "pause" }));
    paused = !paused;
    if (paused) {
      pauseButton.elt.childNodes[0].nodeValue = "Resume";
    } else {
      pauseButton.elt.childNodes[0].nodeValue = "Pause";
    }
  }
}

function initLineSliders() {
  for (let i = 0; i < numLines; i++) {
    lineTimeOffsetsSliders[i] = createSlider(1, 10, 5, 1);
    lineTimeOffsetsSliders[i].position(
      10,
      lineTimeOffsetsYInitPos + vehiclesTimeOffsetsYOffset * i + 30,
    );
    lineTimeOffsetsSliders[i].style("width", "200px");
  }
}

function drawInfo() {
  // draw vehicle info when moused over
  for (const vehicle of vehicles) {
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
      text("Num passengers: " + String(vehicle.numPassengers), mouseX - 115, mouseY - 45);
      text("Capacity: " + String(vehicle.capacity), mouseX - 115, mouseY - 30);
      text("CO2: " + String(vehicle.co2), mouseX - 115, mouseY - 15);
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
      text("People waiting: " + String(stop.numPeople), mouseX - 115, mouseY - 30);
      break;
    }
  }
}

function drawObservedInfo() {
  text(observedVehicleText, 1 + imageWidth + 270 + 5, simInfoYRectPos + 200);
}
