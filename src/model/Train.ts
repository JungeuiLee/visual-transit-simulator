import { doubleToString, type PrintStream } from "./JavaCompat.js";
import type { Line } from "./Line.js";
import type { Passenger } from "./Passenger.js";
import { PassengerLoader } from "./PassengerLoader.js";
import { PassengerUnloader } from "./PassengerUnloader.js";
import { Position } from "./Position.js";
import type { Route } from "./Route.js";
import type { Stop } from "./Stop.js";
import { Vehicle } from "./Vehicle.js";

export class Train extends Vehicle {
  public static readonly TRAIN_VEHICLE = "TRAIN_VEHICLE";
  public static readonly SPEED = 1;
  public static readonly CAPACITY = 120;
  private line: Line;
  private distanceRemaining: number;
  private nextStop: Stop | null;

  /**
   * Constructor for a train.
   *
   * @param id       train identifier
   * @param line     route of in/out bound
   * @param capacity capacity of the train
   * @param speed    speed of the train
   */
  public constructor(id: number, line: Line, capacity: number, speed: number) {
    super(id, capacity, speed, new PassengerLoader(), new PassengerUnloader());
    this.line = line;
    this.distanceRemaining = 0;
    this.nextStop = line.getOutboundRoute().getNextStop();
    this.setName(line.getOutboundRoute().getName() + String(id));
    this.setPosition(
      new Position(
        this.nextStop.getPosition().getLongitude(),
        this.nextStop.getPosition().getLatitude(),
      ),
    );
  }

  /**
   * Report statistics for the train.
   *
   * @param out stream for printing
   */
  public override report(out: PrintStream): void {
    out.println("####Train Info Start####");
    out.println("ID: " + String(this.getId()));
    out.println("Name: " + this.getName());
    out.println("Speed: " + doubleToString(this.getSpeed()));
    out.println("Capacity: " + String(this.getCapacity()));
    out.println(
      "Position: " +
        (doubleToString(this.getPosition().getLatitude()) +
          "," +
          doubleToString(this.getPosition().getLongitude())),
    );
    out.println("Distance to next stop: " + doubleToString(this.distanceRemaining));
    out.println("****Passengers Info Start****");
    out.println("Num of passengers: " + String(this.getPassengers().length));
    for (const pass of this.getPassengers()) {
      pass.report(out);
    }
    out.println("****Passengers Info End****");
    out.println("####Train Info End####");
  }

  public override isTripComplete(): boolean {
    return this.line.getOutboundRoute().isAtEnd() && this.line.getInboundRoute().isAtEnd();
  }

  public override loadPassenger(newPassenger: Passenger): number {
    return this.getPassengerLoader().loadPassenger(
      newPassenger,
      this.getCapacity(),
      this.getPassengers(),
    );
  }

  /**
   * Moves the train on its route.
   */
  public override move(): void {
    // update passengers FIRST
    // new passengers will get "updated" when getting on the train
    for (const passenger of this.getPassengers()) {
      passenger.pasUpdate();
    }
    // a line with an issue: its vehicles stand (PI3)
    if (this.line.isIssueExist()) {
      return;
    }
    //actually move
    // Java: double speed = updateDistance(); -- the local is never used (plan D5).
    this.updateDistance();
    if (!this.isTripComplete() && this.distanceRemaining <= 0) {
      //load & unload
      const passengersHandled = this.handleTrainStop();
      if (passengersHandled >= 0) {
        this.distanceRemaining = 0;
      }
      //switch to next stop
      this.toNextStop();
    }

    // Get the correct route and early exit
    let currentRoute: Route = this.line.getOutboundRoute();
    if (this.line.getOutboundRoute().isAtEnd()) {
      if (this.line.getInboundRoute().isAtEnd()) {
        return;
      }
      currentRoute = this.line.getInboundRoute();
    }
    const prevStop = currentRoute.prevStop();
    const nextStop = currentRoute.getNextStop();
    const distanceBetween = currentRoute.getNextStopDistance();
    // the ratio shows us how far from the previous stop are we in a ratio from 0 to 1
    let ratio: number;
    // check if we are at the first stop
    if (distanceBetween - 0.00001 < 0) {
      ratio = 1;
    } else {
      ratio = this.distanceRemaining / distanceBetween;
      if (ratio < 0) {
        ratio = 0;
        this.distanceRemaining = 0;
      }
    }
    const newLongitude =
      nextStop.getPosition().getLongitude() * (1 - ratio) +
      prevStop.getPosition().getLongitude() * ratio;
    const newLatitude =
      nextStop.getPosition().getLatitude() * (1 - ratio) +
      prevStop.getPosition().getLatitude() * ratio;
    this.setPosition(new Position(newLongitude, newLatitude));
  }

  /**
   * Update the simulation state for this train.
   */
  public override update(): void {
    this.move();
    this.recordCO2Emission();
  }

  /**
   * co2 consumption for a train.
   *
   * @return The current co2 consumption value
   */
  public override getCurrentCO2Emission(): number {
    return 3 * this.getPassengers().length + 6;
  }

  private unloadPassengers(): number {
    if (this.nextStop === null) {
      // Java dereferences null here (NullPointerException); unreachable while the trip is running.
      throw new Error("NullPointerException: nextStop is null");
    }
    return this.getPassengerUnloader().unloadPassengers(this.getPassengers(), this.nextStop);
  }

  private handleTrainStop(): number {
    // This function handles arrival at a train stop
    let passengersHandled = 0;
    // unloading passengers
    passengersHandled += this.unloadPassengers();
    // loading passengers
    if (this.nextStop === null) {
      // Java dereferences null here (NullPointerException); unreachable while the trip is running.
      throw new Error("NullPointerException: nextStop is null");
    }
    passengersHandled += this.nextStop.loadPassengers(this);
    if (passengersHandled !== 0) {
      this.distanceRemaining = 0;
    }
    return passengersHandled;
  }

  private toNextStop(): void {
    //current stop
    this.currentRoute().nextStop();
    if (!this.isTripComplete()) {
      // it's important we call currentRoute() again,
      // as nextStop() may have caused it to change.
      this.nextStop = this.currentRoute().getNextStop();
      this.distanceRemaining += this.currentRoute().getNextStopDistance();
      // note, if distanceRemaining was negative because we
      // had extra time left over, that extra time is
      // effectively counted towards the next stop
    } else {
      this.nextStop = null;
      this.distanceRemaining = 999;
    }
  }

  private updateDistance(): number {
    // Updates the distance remaining and returns the effective speed of the train
    // Train does not move if speed is negative or train is at end of route
    if (this.isTripComplete()) {
      return 0;
    }
    if (this.getSpeed() < 0) {
      return 0;
    }
    this.distanceRemaining -= this.getSpeed();
    return this.getSpeed();
  }

  private currentRoute(): Route {
    // Figure out if we're on the outgoing or incoming route
    if (!this.line.getOutboundRoute().isAtEnd()) {
      return this.line.getOutboundRoute();
    }
    return this.line.getInboundRoute();
  }

  public getNextStop(): Stop | null {
    return this.nextStop;
  }

  public getLine(): Line {
    return this.line;
  }
}
