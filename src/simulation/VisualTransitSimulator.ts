import { Bus } from "../model/Bus.js";
import { Counter } from "../model/Counter.js";
import { listGet, type PrintStream } from "../model/JavaCompat.js";
import { Line } from "../model/Line.js";
import type { Route } from "../model/Route.js";
import { StorageFacility } from "../model/StorageFacility.js";
import { Train } from "../model/Train.js";
import type { Vehicle } from "../model/Vehicle.js";
import { ConfigManager } from "./ConfigManager.js";
import { JsonObject } from "./GsonCompat.js";
import type { JsonSession } from "./JsonSession.js";
import { vehicleText } from "./VehicleText.js";

/** Java's System.out for the report() calls (docs/rpi/02-simulation/plan.md Q6). */
const SYSTEM_OUT: PrintStream = {
  println(x: string): void {
    console.log(x);
  },
};

export class VisualTransitSimulator {
  private static LOGGING = false;
  private numTimeSteps = 0;
  private simulationTimeElapsed = 0;
  private counter: Counter;
  private lines: Line[];
  private routes: Route[];
  private activeVehicles: Vehicle[];
  private completedTripVehicles: Vehicle[];
  private vehicleStartTimings: number[];
  private timeSinceLastVehicle: number[];
  private storageFacility: StorageFacility;
  private webServerSession: JsonSession;
  private paused = false;
  // set by start(); a line issue before it is ignored
  private started = false;
  // the vehicle whose text this session gets
  private observedVehicle: Vehicle | null = null;

  /**
   * Constructor for Simulation.
   *
   * @param configFile file containing the simulation configuration
   * @param webServerSession session associated with the simulation
   */
  public constructor(configFile: string, webServerSession: JsonSession) {
    this.webServerSession = webServerSession;
    this.counter = new Counter();
    const configManager = new ConfigManager();
    configManager.readConfig(this.counter, configFile);
    this.lines = configManager.getLines();
    this.routes = configManager.getRoutes();
    this.activeVehicles = [];
    this.completedTripVehicles = [];
    this.vehicleStartTimings = [];
    this.timeSinceLastVehicle = [];
    const storageFacility = configManager.getStorageFacility();
    if (storageFacility === null) {
      this.storageFacility = new StorageFacility(2147483647, 2147483647);
    } else {
      this.storageFacility = storageFacility;
    }

    if (VisualTransitSimulator.LOGGING) {
      console.log("////Simulation Routes////");
      for (let i = 0; i < this.routes.length; i++) {
        listGet(this.routes, i).report(SYSTEM_OUT);
      }
    }
  }

  /**
   * Starts the simulation.
   *
   * @param vehicleStartTimings start timings of bus
   * @param numTimeSteps        number of time steps
   */
  public start(vehicleStartTimings: number[], numTimeSteps: number): void {
    this.vehicleStartTimings = vehicleStartTimings;
    this.numTimeSteps = numTimeSteps;
    for (let i = 0; i < vehicleStartTimings.length; i++) {
      this.timeSinceLastVehicle.splice(i, 0, 0);
    }
    this.simulationTimeElapsed = 0;
    this.started = true;
  }

  /**
   * Creates an issue on the line with this id (no Java method).
   * Ignored before start and for an id of no line.
   *
   * @param lineId id of the line, as text
   */
  public createLineIssue(lineId: string): void {
    if (!this.started) {
      return;
    }
    for (const line of this.lines) {
      if (String(line.getId()) === lineId) {
        line.createIssue();
        return;
      }
    }
  }

  /**
   * Observes the active vehicle with this id and sends its text (no Java method).
   * Ignored for an id of no active vehicle.
   *
   * @param vehicleId id of the vehicle, as text
   */
  public registerVehicle(vehicleId: string): void {
    for (const vehicle of this.activeVehicles) {
      if (String(vehicle.getId()) === vehicleId) {
        this.observedVehicle = vehicle;
        this.sendObservedVehicle(vehicleText(vehicle));
        return;
      }
    }
  }

  /**
   * Toggles the pause state of the simulation.
   */
  public togglePause(): void {
    this.paused = !this.paused;
  }

  /**
   * Updates the simulation at each step.
   */
  public update(): void {
    if (!this.paused) {
      this.simulationTimeElapsed++;
      if (this.simulationTimeElapsed > this.numTimeSteps) {
        return;
      }
      console.log(
        "~~~~The simulation time is now at time step " +
          String(this.simulationTimeElapsed) +
          "~~~~",
      );
      // generate vehicles
      for (let i = 0; i < this.timeSinceLastVehicle.length; i++) {
        if (listGet(this.timeSinceLastVehicle, i) <= 0) {
          const outbound = listGet(this.routes, 2 * i);
          // Java: Route inbound = routes.get(2 * i + 1); (never used, but the call can throw)
          listGet(this.routes, 2 * i + 1);
          const line = this.findLineBasedOnRoute(outbound);
          if (line.getType() === Line.BUS_LINE) {
            if (this.storageFacility.getBusesNum() > 0) {
              this.activeVehicles.push(
                new Bus(
                  this.counter.getBusIdCounterAndIncrement(),
                  line.shallowCopy(),
                  Bus.CAPACITY,
                  Bus.SPEED,
                ),
              );
              this.storageFacility.decrementBusesNum();
            }
            this.timeSinceLastVehicle[i] = listGet(this.vehicleStartTimings, i);
            this.timeSinceLastVehicle[i] = (listGet(this.timeSinceLastVehicle, i) - 1) | 0;
          } else if (line.getType() === Line.TRAIN_LINE) {
            if (this.storageFacility.getTrainsNum() > 0) {
              this.activeVehicles.push(
                new Train(
                  this.counter.getTrainIdCounterAndIncrement(),
                  line.shallowCopy(),
                  Train.CAPACITY,
                  Train.SPEED,
                ),
              );
              this.storageFacility.decrementTrainsNum();
            }
            this.timeSinceLastVehicle[i] = listGet(this.vehicleStartTimings, i);
            this.timeSinceLastVehicle[i] = (listGet(this.timeSinceLastVehicle, i) - 1) | 0;
          }
        } else {
          this.timeSinceLastVehicle[i] = (listGet(this.timeSinceLastVehicle, i) - 1) | 0;
        }
      }
      // update vehicles
      for (let i = this.activeVehicles.length - 1; i >= 0; i--) {
        const currVehicle = listGet(this.activeVehicles, i);
        currVehicle.update();
        if (currVehicle.isTripComplete()) {
          const completedTripVehicle = listGet(this.activeVehicles.splice(i, 1), 0);
          this.completedTripVehicles.push(completedTripVehicle);
          if (completedTripVehicle instanceof Bus) {
            this.storageFacility.incrementBusesNum();
          } else if (completedTripVehicle instanceof Train) {
            this.storageFacility.incrementTrainsNum();
          }
        } else {
          if (VisualTransitSimulator.LOGGING) {
            currVehicle.report(SYSTEM_OUT);
          }
        }
      }
      // update routes
      for (let i = 0; i < this.routes.length; i++) {
        const currRoute = listGet(this.routes, i);
        currRoute.update();
        if (VisualTransitSimulator.LOGGING) {
          currRoute.report(SYSTEM_OUT);
        }
      }
      // count down the line issues
      for (const line of this.lines) {
        line.update();
      }
      // send the text of the observed vehicle; an empty text when it has completed its trip
      if (this.observedVehicle !== null) {
        if (this.activeVehicles.includes(this.observedVehicle)) {
          this.sendObservedVehicle(vehicleText(this.observedVehicle));
        } else {
          this.sendObservedVehicle("");
          this.observedVehicle = null;
        }
      }
    }
  }

  /**
   * Method to find the line of a route.
   *
   * @param route route to search
   * @return Line containing route
   */
  public findLineBasedOnRoute(route: Route): Line {
    for (const line of this.lines) {
      if (
        line.getOutboundRoute().getId() === route.getId() ||
        line.getInboundRoute().getId() === route.getId()
      ) {
        return line;
      }
    }
    throw new Error("Could not find the line of the route");
  }

  /**
   * Sends the text that the page shows for the observed vehicle (no Java method).
   *
   * @param text the text, or "" when the vehicle has completed its trip
   */
  private sendObservedVehicle(text: string): void {
    const data = new JsonObject();
    data.addProperty("command", "observedVehicle");
    data.addProperty("text", text);
    this.webServerSession.sendJson(data);
  }

  public getRoutes(): Route[] {
    return this.routes;
  }

  public getActiveVehicles(): Vehicle[] {
    return this.activeVehicles;
  }
}
