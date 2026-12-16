import { PassengerFactory } from "./PassengerFactory.js";
import { PassengerGenerator } from "./PassengerGenerator.js";
import type { Stop } from "./Stop.js";

export class RandomPassengerGenerator extends PassengerGenerator {
  //variables to make testing deterministic
  public static DETERMINISTIC = false;
  //deterministic probability value for testing
  public static readonly DETERMINISTIC_VALUE = 0.1;

  public constructor(stops: Stop[], probabilities: number[]) {
    super(stops, probabilities);
  }

  /**
   * Generates Passengers.
   * This method uses the route's passenger generation probabilities
   * per stop to determine how many passengers to create.
   * Each probability is a double, i.e., .90 for a 90% probability of
   * a passenger arriving at a stop for this vehicle route.
   * While the probability is greater than .0001 (.01%), we attempt to generate passengers.
   * Each time, we multiply the probability by itself, redoing the likelihood
   * of additional passengers each time.
   * This controls for multiple passengers arriving at a given time.
   * Once the probability drops below .0001, we end our generation cycle for the stop.
   *
   * @return number of generated passengers
   */
  public generatePassengers(): number {
    let passengersAdded = 0;
    const probSize = this.getProbabilities().length;
    const stopSize = this.getStops().length;
    let stopIndex = this.getStops()[0].getId();
    const lastStopIndex = this.getStops()[this.getStops().length - 1].getId();
    let probCount = 0;
    let stopCount = 0;
    while (probCount < probSize && stopCount < stopSize) {
      // Get this stop's probability
      const initialGenerationProbability = this.getProbabilities()[probCount];
      let currentGenerationProbability = initialGenerationProbability;
      // while there is still a (>.01%) chance of generating a passenger, try
      while (currentGenerationProbability > 0.0001 && stopIndex !== lastStopIndex) {
        // Generate a random double value
        // (Java creates a new java.util.Random here on every iteration; Math.random() needs none.)
        let generationValue: number;
        if (RandomPassengerGenerator.DETERMINISTIC) {
          generationValue = RandomPassengerGenerator.DETERMINISTIC_VALUE;
        } else {
          generationValue = Math.random();
        }
        if (generationValue < currentGenerationProbability) {
          const p = PassengerFactory.generate(stopIndex, lastStopIndex);
          passengersAdded += this.getStops()[stopCount].addPassengers(p);
        }
        currentGenerationProbability *= initialGenerationProbability;
      }
      stopIndex++;
      probCount++;
      stopCount++;
    }
    return passengersAdded;
  }
}
