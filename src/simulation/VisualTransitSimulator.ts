import { Bus } from "../model/Bus.js";
import { Counter } from "../model/Counter.js";
import { listGet, type PrintStream } from "../model/JavaCompat.js";
import { Line } from "../model/Line.js";
import type { Route } from "../model/Route.js";
import { StorageFacility } from "../model/StorageFacility.js";
import { Train } from "../model/Train.js";
import type { Vehicle } from "../model/Vehicle.js";
import { ConfigManager } from "./ConfigManager.js";
import type { JsonSession } from "./JsonSession.js";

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

  public getRoutes(): Route[] {
    return this.routes;
  }

  public getActiveVehicles(): Vehicle[] {
    return this.activeVehicles;
  }
}
