import type { PrintStream } from "./JavaCompat.js";
import type { PassengerGenerator } from "./PassengerGenerator.js";
import type { Stop } from "./Stop.js";

export class Route {
  private id: number;
  private name: string;
  private stops: Stop[] = [];
  private distances: number[] = [];
  private nextStopIndex: number;
  // Java names this field nextStop; TypeScript cannot have a field and a method (nextStop())
  // with the same name, so the private field is renamed.
  private nextStopField: Stop;
  private generator: PassengerGenerator;

  /**
   * Route constructor.
   *
   * @param id        identifier for route
   * @param name      name of route
   * @param stops     stops on this route
   * @param distances distances between subsequent stops of this route
   * @param generator Passenger generating object
   */
  public constructor(
    id: number,
    name: string,
    stops: Stop[],
    distances: number[],
    generator: PassengerGenerator,
  ) {
    this.id = id;
    this.name = name;
    for (const stop of stops) {
      this.stops.push(stop);
    }
    for (let i = 0; i < stops.length - 1; i++) {
      this.distances.push(distances[i]);
    }
    this.generator = generator;
    this.nextStopIndex = 0;
    this.nextStopField = stops[0];
  }

  /**
   * Shallow copies a route.
   * This method shallow copies a route as stops are shared
   * across copied routes
   *
   * @return Copy of route
   */
  public shallowCopy(): Route {
    const stops: Stop[] = [];
    for (const stop of this.stops) {
      stops.push(stop);
    }
    const distances: number[] = [];
    for (let i = 0; i < this.stops.length - 1; i++) {
      distances.push(this.distances[i]);
    }
    const shallowCopy = new Route(this.id, this.name, stops, distances, this.generator);
    return shallowCopy;
  }

  /**
   * Updates and generates passengers on the route.
   */
  public update(): void {
    this.generateNewPassengers();
    for (const stop of this.stops) {
      stop.update();
    }
  }

  /**
   * Report statistics for the route.
   *
   * @param out stream for printing
   */
  public report(out: PrintStream): void {
    out.println("####Route Info Start####");
    out.println("ID: " + String(this.id));
    out.println("Name: " + this.name);
    out.println("Num stops: " + String(this.stops.length));
    let stopCounter = 0;
    out.println("****Stops Info Start****");
    //calling all Stop's report methods
    for (const stop of this.stops) {
      if (stopCounter === this.nextStopIndex) {
        out.println("++++Next Stop Info Start++++");
      }
      stop.report(out);
      if (stopCounter === this.nextStopIndex) {
        out.println("++++Next Stop Info End++++");
      }
      stopCounter++;
    }
    out.println("****Stops Info End****");
    out.println("####Route Info End####");
  }

  public isAtEnd(): boolean {
    return this.nextStopIndex >= this.stops.length;
  }

  /**
   * Returns previous stop.
   *
   * @return previous stop
   */
  public prevStop(): Stop {
    if (this.nextStopIndex === 0) {
      return this.stops[0];
    } else if (this.nextStopIndex < this.stops.length) {
      return this.stops[this.nextStopIndex - 1];
    } else {
      return this.stops[this.stops.length - 1];
    }
  }

  /**
   * Updates nextStop to next stop.
   */
  public nextStop(): void {
    this.nextStopIndex++;
    if (this.nextStopIndex < this.stops.length) {
      this.nextStopField = this.stops[this.nextStopIndex];
    } else {
      this.nextStopField = this.stops[this.stops.length - 1];
    }
  }

  /**
   * Returns next stop.
   *
   * @return next Stop
   */
  public getNextStop(): Stop {
    return this.nextStopField;
  }

  /**
   * Computes distance to next stop.
   *
   * @return distance
   */
  public getNextStopDistance(): number {
    if (this.nextStopIndex > 0) {
      return this.distances[this.nextStopIndex - 1];
    } else {
      return 0.0;
    }
  }

  /**
   * Returns and generates passengers.
   *
   * @return number of generated passengers
   */
  public generateNewPassengers(): number {
    // returning number of passengers added by generator
    return this.generator.generatePassengers();
  }

  public getId(): number {
    return this.id;
  }

  public getName(): string {
    return this.name;
  }

  public getStops(): Stop[] {
    return this.stops;
  }

  public getNextStopIndex(): number {
    return this.nextStopIndex;
  }
}
