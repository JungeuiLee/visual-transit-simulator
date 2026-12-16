import type { Passenger } from "./Passenger.js";
import type { Stop } from "./Stop.js";

export class PassengerUnloader {
  /**
   * Unloads passengers.
   *
   * @param passengers  list of passengers
   * @param currentStop Current stop
   * @return number of passengers unloaded
   */
  public unloadPassengers(passengers: Passenger[], currentStop: Stop): number {
    let passengersUnloaded = 0;
    const copyList: Passenger[] = [];
    for (const p of passengers) {
      if (p.getDestination() === currentStop.getId()) {
        passengersUnloaded++;
      } else {
        copyList.push(p);
      }
    }
    // Java: passengers.clear(); passengers.addAll(copyList); -- same list object, mutated in place.
    passengers.length = 0;
    passengers.push(...copyList);
    return passengersUnloaded;
  }
}
