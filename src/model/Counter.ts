export class Counter {
  public routeIdCounter = 10;
  public stopIdCounter = 100;
  public busIdCounter = 1000;
  public trainIdCounter = 2000;
  public lineIdCounter = 10000;

  public getRouteIdCounterAndIncrement(): number {
    return this.routeIdCounter++;
  }

  public getStopIdCounterAndIncrement(): number {
    return this.stopIdCounter++;
  }

  public getBusIdCounterAndIncrement(): number {
    return this.busIdCounter++;
  }

  public getTrainIdCounterAndIncrement(): number {
    return this.trainIdCounter++;
  }

  public getLineIdCounterAndIncrement(): number {
    return this.lineIdCounter++;
  }
}
