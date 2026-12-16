import { readFileSync } from "node:fs";
import { Counter } from "../model/Counter.js";
import {
  javaSplit,
  javaTrim,
  listGet,
  parseDouble,
  parseInt,
  readLines,
  scannerText,
} from "../model/JavaCompat.js";
import { Line } from "../model/Line.js";
import { Position } from "../model/Position.js";
import { RandomPassengerGenerator } from "../model/RandomPassengerGenerator.js";
import { Route } from "../model/Route.js";
import { Stop } from "../model/Stop.js";
import { StorageFacility } from "../model/StorageFacility.js";

export class ConfigManager {
  private static readonly LINE_START = "LINE_START";
  private static readonly LINE_END = "LINE_END";
  private static readonly ROUTE_START = "ROUTE_START";
  private static readonly ROUTE_END = "ROUTE_END";
  private static readonly BUS_LINE = "BUS_LINE";
  private static readonly TRAIN_LINE = "TRAIN_LINE";
  private static readonly STORAGE_FACILITY_START = "STORAGE_FACILITY_START";
  private static readonly BUSES = "BUSES";
  private static readonly TRAINS = "TRAINS";
  private static readonly STOP = "STOP";

  private lines: Line[] = [];
  private routes: Route[] = [];
  private storageFacility: StorageFacility | null;

  public constructor() {
    this.storageFacility = null;
  }

  /**
   * This method reads the configuration file, which contains information
   * about lines, routes, and stops.
   *
   * @param counter counter for identifiers
   * @param fileName the file name of the configuration file
   */
  public readConfig(counter: Counter, fileName: string): void {
    const configFile = fileName;
    try {
      let currLineName = "";
      let currLineType = "";
      let currRouteName = "";
      const stops: Stop[] = [];
      const probabilities: number[] = [];
      const scanner = readLines(scannerText(readFileSync(configFile)));
      for (const line of scanner) {
        const splits = javaSplit(line, ",");
        const chunk = javaTrim(listGet(splits, 0));
        if (chunk === ConfigManager.LINE_START) {
          currLineType = "";
          const lineTypeFromConfig = javaTrim(listGet(splits, 1));
          if (lineTypeFromConfig === ConfigManager.BUS_LINE) {
            currLineType = Line.BUS_LINE;
          } else if (lineTypeFromConfig === ConfigManager.TRAIN_LINE) {
            currLineType = Line.TRAIN_LINE;
          }
          currLineName = javaTrim(listGet(splits, 2));
        } else if (chunk === ConfigManager.LINE_END) {
          this.lines.push(
            new Line(
              counter.getLineIdCounterAndIncrement(),
              currLineName,
              currLineType,
              listGet(this.routes, this.routes.length - 2),
              listGet(this.routes, this.routes.length - 1),
            ),
          );
          currLineType = "";
          currLineName = "";
        } else if (chunk === ConfigManager.ROUTE_START) {
          currRouteName = javaTrim(listGet(splits, 1));
        } else if (chunk === ConfigManager.ROUTE_END) {
          if (stops.length > 0) {
            const distances: number[] = [];
            for (let stopIndex = 1; stopIndex < stops.length; ++stopIndex) {
              const prevStop = listGet(stops, stopIndex - 1);
              const currStop = listGet(stops, stopIndex);
              // Need to turn latitude and longitude into real-world distances.
              // Going one speed in a simulation step moves 0.5 mile.
              // We multiply latitude and longitude by 2 so that a speed of one moves 0.5 mile
              const prevLatitude = prevStop.getPosition().getLatitude() * 69 * 2;
              const prevLongitude = prevStop.getPosition().getLongitude() * 55 * 2;
              const currLatitude = currStop.getPosition().getLatitude() * 69 * 2;
              const currLongitude = currStop.getPosition().getLongitude() * 55 * 2;
              const dist = Math.sqrt(
                (currLatitude - prevLatitude) * (currLatitude - prevLatitude) +
                  (currLongitude - prevLongitude) * (currLongitude - prevLongitude),
              );
              distances.push(dist);
            }
            this.routes.push(
              new Route(
                counter.getRouteIdCounterAndIncrement(),
                currRouteName,
                stops,
                distances,
                new RandomPassengerGenerator(stops, probabilities),
              ),
            );
            currRouteName = "";
            stops.length = 0;
            probabilities.length = 0;
          }
        } else if (chunk === ConfigManager.STOP) {
          const currStopName = javaTrim(listGet(splits, 1));
          const currStopLatitude = parseDouble(javaTrim(listGet(splits, 2)));
          const currStopLongitude = parseDouble(javaTrim(listGet(splits, 3)));
          const probability = parseDouble(javaTrim(listGet(splits, 4)));
          probabilities.push(probability);
          stops.push(
            new Stop(
              counter.getStopIdCounterAndIncrement(),
              currStopName,
              new Position(currStopLongitude, currStopLatitude),
            ),
          );
        } else if (chunk === ConfigManager.STORAGE_FACILITY_START) {
          this.storageFacility = new StorageFacility();
        } else if (chunk === ConfigManager.BUSES) {
          const numBuses = parseInt(javaTrim(listGet(splits, 1)));
          if (this.storageFacility === null) {
            throw new Error("java.lang.NullPointerException: storageFacility is null");
          }
          this.storageFacility.setBusesNum(numBuses);
        } else if (chunk === ConfigManager.TRAINS) {
          const numTrains = parseInt(javaTrim(listGet(splits, 1)));
          if (this.storageFacility === null) {
            throw new Error("java.lang.NullPointerException: storageFacility is null");
          }
          this.storageFacility.setTrainsNum(numTrains);
        }
      }
    } catch (e) {
      console.error(e);
    }
  }

  public getLines(): Line[] {
    return this.lines;
  }

  public getRoutes(): Route[] {
    return this.routes;
  }

  public getStorageFacility(): StorageFacility | null {
    return this.storageFacility;
  }
}
