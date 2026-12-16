import type { PrintStream } from "./JavaCompat.js";

export class Passenger {
  private name: string;
  private destinationStopId: number;
  private waitAtStop: number;
  private timeOnVehicle: number;

  /**
   * Constructor for passenger.
   *
   * @param destinationStopId destination stop id
   * @param name              name of passenger
   */
  public constructor(destinationStopId: number, name: string) {
    this.name = name;
    this.destinationStopId = destinationStopId;
    this.waitAtStop = 0;
    this.timeOnVehicle = 0;
  }

  /**
   * Updates time variables for passenger.
   */
  public pasUpdate(): void {
    if (this.isOnVehicle()) {
      this.timeOnVehicle++;
    } else {
      this.waitAtStop++;
    }
  }

  public setOnVehicle(): void {
    this.timeOnVehicle = 1;
  }

  public isOnVehicle(): boolean {
    return this.timeOnVehicle > 0;
  }

  public getDestination(): number {
    return this.destinationStopId;
  }

  /**
   * Report statistics for passenger.
   *
   * @param out stream for printing
   */
  public report(out: PrintStream): void {
    out.println("####Passenger Info Start####");
    out.println("Name: " + this.name);
    out.println("Destination: " + String(this.destinationStopId));
    out.println("Wait at stop: " + String(this.waitAtStop));
    out.println("Time on vehicle: " + String(this.timeOnVehicle));
    out.println("####Passenger Info End####");
  }

  public getWaitAtStop(): number {
    return this.waitAtStop;
  }

  public getTimeOnVehicle(): number {
    return this.timeOnVehicle;
  }
}
