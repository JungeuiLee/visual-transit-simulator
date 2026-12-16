export class StorageFacility {
  private busesNum: number;
  private trainsNum: number;

  /**
   * Java has two constructors: StorageFacility() (both 0) and
   * StorageFacility(int busesNum, int trainsNum). TypeScript allows one constructor, so the
   * parameters are optional and default to 0 (plan D6).
   */
  public constructor(busesNum = 0, trainsNum = 0) {
    this.busesNum = busesNum;
    this.trainsNum = trainsNum;
  }

  public getBusesNum(): number {
    return this.busesNum;
  }

  public getTrainsNum(): number {
    return this.trainsNum;
  }

  public setBusesNum(busesNum: number): void {
    this.busesNum = busesNum;
  }

  public setTrainsNum(trainsNum: number): void {
    this.trainsNum = trainsNum;
  }

  public decrementBusesNum(): void {
    this.busesNum--;
  }

  public decrementTrainsNum(): void {
    this.trainsNum--;
  }

  public incrementBusesNum(): void {
    this.busesNum++;
  }

  public incrementTrainsNum(): void {
    this.trainsNum++;
  }
}
