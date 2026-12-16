import { doubleToString, type PrintStream } from "./JavaCompat.js";
import type { Passenger } from "./Passenger.js";
import type { Position } from "./Position.js";

export class Stop {
  private id: number;
  private name: string;
  private position: Position;
  private passengers: Passenger[];

  /**
   * Constructor for a stop.
   *
   * @param id       stop id
   * @param name     name for the stop
   * @param position location of the stop
   */
  public constructor(id: number, name: string, position: Position) {
    this.id = id;
    this.name = name;
    this.position = position;
    this.passengers = [];
  }

  /**
   * Loads passengers on a vehicle.
   *
   * The parameter is typed structurally (only loadPassenger is used) instead of importing
   * Vehicle, which would create the import cycle Stop -> Vehicle -> PassengerUnloader -> Stop
   * (plan decision D3). Java's parameter type is Vehicle.
   *
   * @param vehicle Vehicle to be loaded to
   * @return number of loaded passengers
   */
  public loadPassengers(vehicle: { loadPassenger(newPassenger: Passenger): number }): number {
    let passengersAdded = 0;
    while (this.passengers.length > 0 && vehicle.loadPassenger(this.passengers[0]) > 0) {
      // passenger is on the vehicle and passenger have left the stop
      this.passengers.splice(0, 1);
      passengersAdded++;
    }
    return passengersAdded;
  }

  /**
   * Adds passenger to passengers list at stop.
   *
   * @param pass to be added
   * @return number of added passengers
   */
  public addPassengers(pass: Passenger): number {
    // we're using int here to aid potential future work:
    //  we may modify this to allow more multiple adds
    //  in a single call. For the moment, the var is
    //  used as a flag: 0 - fail; 1 - pass
    let passengersAddedToStop = 0;
    this.passengers.push(pass);
    passengersAddedToStop++;
    return passengersAddedToStop;
  }

  /**
   * Updates stop.
   */
  public update(): void {
    for (const passenger of this.passengers) {
      passenger.pasUpdate();
    }
  }

  /**
   * Report function for stop.
   *
   * @param out printstream object
   */
  public report(out: PrintStream): void {
    out.println("####Stop Info Start####");
    out.println("ID: " + String(this.id));
    out.println("Name: " + this.name);
    out.println(
      "Position: " +
        (doubleToString(this.getPosition().getLatitude()) +
          "," +
          doubleToString(this.getPosition().getLongitude())),
    );
    out.println("****Passengers Info Start****");
    out.println("Num passengers waiting: " + String(this.passengers.length));
    for (const passenger of this.passengers) {
      passenger.report(out);
    }
    out.println("****Passengers Info End****");
    out.println("####Stop Info End####");
  }

  public getId(): number {
    return this.id;
  }

  public getName(): string {
    return this.name;
  }

  public getPosition(): Position {
    return this.position;
  }

  public getPassengers(): Passenger[] {
    return this.passengers;
  }
}
