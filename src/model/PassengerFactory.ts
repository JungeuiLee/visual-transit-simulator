import { Passenger } from "./Passenger.js";

export class PassengerFactory {
  private static readonly namePrefix: string[] = [
    "", // who said we need to add a prefix?
    "bel", // lets say that means "the good"
    "nar", // "The not so good as Bel"
    "xan", //" The evil"
    "bell", // "the good"
    "natr", // "the neutral/natral"
    "ev", // Man am I original
  ];
  private static readonly nameSuffix: string[] = [
    "",
    "us",
    "ix",
    "ox",
    "ith",
    "ath",
    "um",
    "ator",
    "or",
    "axia",
    "imus",
    "ais",
    "itur",
    "orex",
    "o",
    "y",
  ];
  private static readonly nameStemsArray: string[] = [
    "adur",
    "aes",
    "anim",
    "apoll",
    "imac",
    "educ",
    "equis",
    "extr",
    "guius",
    "hann",
    "equi",
    "amora",
    "hum",
    "iace",
    "ille",
    "inept",
    "iuv",
    "obe",
    "ocul",
    "orbis",
  ];
  // Java keeps one static java.util.Random here; the port draws from Math.random().
  //variable added to make testing deterministic
  public static DETERMINISTIC = false;
  //deterministic set of names for testing purposes
  public static readonly DETERMINISTIC_NAMES: string[] = ["Goldy", "President", "Coach"];
  //deterministic names count
  public static DETERMINISTIC_NAMES_COUNT = 0;
  //deterministic destination count
  public static DETERMINISTIC_DESTINATION_COUNT = 0;

  /**
   * Creates a passenger .
   *
   * @param currStop current stop
   * @param lastStop Last stop
   * @return Generated passenger
   */
  public static generate(currStop: number, lastStop: number): Passenger {
    const newName = PassengerFactory.nameGeneration();
    let destination: number;
    if (PassengerFactory.DETERMINISTIC) {
      destination =
        ((PassengerFactory.DETERMINISTIC_DESTINATION_COUNT + 1) % (lastStop - currStop)) +
        currStop +
        1;
      PassengerFactory.DETERMINISTIC_DESTINATION_COUNT++;
    } else {
      destination = ((Math.floor(Math.random() * 1000) + 1) % (lastStop - currStop)) + currStop + 1;
    }
    return new Passenger(destination, newName);
  }

  /**
   * Generates a name for the passenger.
   *
   * @return Name
   */
  public static nameGeneration(): string {
    let str: string;
    if (PassengerFactory.DETERMINISTIC) {
      const nameIndex =
        PassengerFactory.DETERMINISTIC_NAMES_COUNT % PassengerFactory.DETERMINISTIC_NAMES.length;
      str = PassengerFactory.DETERMINISTIC_NAMES[nameIndex];
      PassengerFactory.DETERMINISTIC_NAMES_COUNT++;
    } else {
      str =
        PassengerFactory.namePrefix[(Math.floor(Math.random() * 1000) + 1) % 7] +
        PassengerFactory.nameStemsArray[(Math.floor(Math.random() * 1000) + 1) % 20] +
        PassengerFactory.nameSuffix[(Math.floor(Math.random() * 1000) + 1) % 16];
    }
    // Capitalize the string
    const cap = str.substring(0, 1).toUpperCase() + str.substring(1);
    return cap;
  }
}
