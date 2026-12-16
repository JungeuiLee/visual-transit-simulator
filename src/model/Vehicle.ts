import type { PrintStream } from "./JavaCompat.js";
import type { Passenger } from "./Passenger.js";
import type { PassengerLoader } from "./PassengerLoader.js";
import type { PassengerUnloader } from "./PassengerUnloader.js";
import type { Position } from "./Position.js";

export abstract class Vehicle {
  // CO2 history: how many values a vehicle keeps
  public static readonly CO2_HISTORY_SIZE = 5;
  private id: number;
  private capacity: number;
  //the speed is in distance over a time unit
  private speed: number;
  private loader: PassengerLoader;
  private unloader: PassengerUnloader;
  private passengers: Passenger[];
  // the CO2 of the latest time units, newest first
  private co2History: number[];
  // Java leaves name and position null until a subclass constructor sets them
  // (Bus and Train set both before returning).
  private name!: string;
  private position!: Position;

  /**
   * Constructor for a vehicle.
   *
   * @param id       vehicle identifier
   * @param capacity vehicle capacity
   * @param speed    vehicle speed
   * @param loader   passenger loader for vehicle
   * @param unloader passenger unloader for vehicle
   */
  public constructor(
    id: number,
    capacity: number,
    speed: number,
    loader: PassengerLoader,
    unloader: PassengerUnloader,
  ) {
    this.id = id;
    this.capacity = capacity;
    this.speed = speed;
    this.loader = loader;
    this.unloader = unloader;
    this.passengers = [];
    this.co2History = [];
  }

  public abstract report(out: PrintStream): void;

  public abstract isTripComplete(): boolean;

  public abstract loadPassenger(newPassenger: Passenger): number;

  public abstract move(): void;

  public abstract update(): void;

  public abstract getCurrentCO2Emission(): number;

  /**
   * Records the CO2 of this time unit. The subclass calls it in update(), after the move.
   */
  protected recordCO2Emission(): void {
    this.co2History.unshift(this.getCurrentCO2Emission());
    if (this.co2History.length > Vehicle.CO2_HISTORY_SIZE) {
      this.co2History.pop();
    }
  }

  /**
   * The CO2 of the latest time units, newest first.
   *
   * @return a copy of the history
   */
  public getCO2History(): number[] {
    return [...this.co2History];
  }

  public getId(): number {
    return this.id;
  }

  public getCapacity(): number {
    return this.capacity;
  }

  public getSpeed(): number {
    return this.speed;
  }

  public getPassengerLoader(): PassengerLoader {
    return this.loader;
  }

  public getPassengerUnloader(): PassengerUnloader {
    return this.unloader;
  }

  public getPassengers(): Passenger[] {
    return this.passengers;
  }

  public getName(): string {
    return this.name;
  }

  public setName(name: string): void {
    this.name = name;
  }

  public getPosition(): Position {
    return this.position;
  }

  public setPosition(position: Position): void {
    this.position = position;
  }
}
