export class Position {
  private longitude: number;
  private latitude: number;

  public constructor(longitude: number, latitude: number) {
    this.longitude = longitude;
    this.latitude = latitude;
  }

  public getLongitude(): number {
    return this.longitude;
  }

  public getLatitude(): number {
    return this.latitude;
  }
}
