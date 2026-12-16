import type { PrintStream } from "./JavaCompat.js";
import type { Route } from "./Route.js";

export class Line {
  public static readonly BUS_LINE = "BUS_LINE";
  public static readonly TRAIN_LINE = "TRAIN_LINE";
  private id: number;
  private name: string;
  private type: string;
  private outboundRoute: Route;
  private inboundRoute: Route;

  /**
   * Constructor for a Line.
   *
   * @param id            line identifier
   * @param name          line name
   * @param type          line type
   * @param outboundRoute outbound route
   * @param inboundRoute  inbound route
   */
  public constructor(
    id: number,
    name: string,
    type: string,
    outboundRoute: Route,
    inboundRoute: Route,
  ) {
    this.id = id;
    this.name = name;
    this.type = type;
    this.outboundRoute = outboundRoute;
    this.inboundRoute = inboundRoute;
  }

  /**
   * Report statistics for the line.
   *
   * @param out stream for printing
   */
  public report(out: PrintStream): void {
    out.println("====Line Info Start====");
    out.println("ID: " + String(this.id));
    out.println("Name: " + this.name);
    out.println("Type: " + this.type);
    this.outboundRoute.report(out);
    this.inboundRoute.report(out);
    out.println("====Line Info End====");
  }

  /**
   * Shallow copies a line.
   * This method shallow copies a line as routes are shared
   * across copied lines
   *
   * @return Copy of line
   */
  public shallowCopy(): Line {
    const shallowCopy = new Line(
      this.id,
      this.name,
      this.type,
      this.outboundRoute.shallowCopy(),
      this.inboundRoute.shallowCopy(),
    );
    return shallowCopy;
  }

  public getId(): number {
    return this.id;
  }

  public getName(): string {
    return this.name;
  }

  public getType(): string {
    return this.type;
  }

  public getOutboundRoute(): Route {
    return this.outboundRoute;
  }

  public getInboundRoute(): Route {
    return this.inboundRoute;
  }
}
