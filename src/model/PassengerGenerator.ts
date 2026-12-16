import type { Stop } from "./Stop.js";

export abstract class PassengerGenerator {
  private stops: Stop[];
  private probabilities: number[];

  /**
   * Constructor for Abstract class.
   *
   * @param stops         list of stops
   * @param probabilities list of probabilities
   */
  public constructor(stops: Stop[], probabilities: number[]) {
    this.probabilities = [];
    this.stops = [];
    for (const s of stops) {
      this.stops.push(s);
    }
    for (const probability of probabilities) {
      this.probabilities.push(probability);
    }
  }

  public abstract generatePassengers(): number;

  public getStops(): Stop[] {
    return this.stops;
  }

  public getProbabilities(): number[] {
    return this.probabilities;
  }
}
