import type { PrintStream } from "./JavaCompat.js";
import type { Passenger } from "./Passenger.js";
import type { PassengerLoader } from "./PassengerLoader.js";
import type { PassengerUnloader } from "./PassengerUnloader.js";
import type { Position } from "./Position.js";

export abstract class Vehicle {
  private id: number;
  private capacity: number;
  //the speed is in distance over a time unit
  private speed: number;
  private loader: PassengerLoader;
  private unloader: PassengerUnloader;
  private passengers: Passenger[];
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
  }

  public abstract report(out: PrintStream): void;

  public abstract isTripComplete(): boolean;

  public abstract loadPassenger(newPassenger: Passenger): number;

  public abstract move(): void;

  public abstract update(): void;

  public abstract getCurrentCO2Emission(): number;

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
