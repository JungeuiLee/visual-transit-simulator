import { Issue } from "./Issue.js";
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
  // line issue: shared with every copy of the line, so that the vehicles of the line see it
  private issue: Issue;

  /**
   * Constructor for a Line.
   *
   * @param id            line identifier
   * @param name          line name
   * @param type          line type
   * @param outboundRoute outbound route
   * @param inboundRoute  inbound route
   * @param issue         issue of the line, shared by its copies
   */
  public constructor(
    id: number,
    name: string,
    type: string,
    outboundRoute: Route,
    inboundRoute: Route,
    issue: Issue = new Issue(),
  ) {
    this.id = id;
    this.name = name;
    this.type = type;
    this.outboundRoute = outboundRoute;
    this.inboundRoute = inboundRoute;
    this.issue = issue;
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
      this.issue,
    );
    return shallowCopy;
  }

  /**
   * Starts an issue on the line; an issue that is already running starts again.
   */
  public createIssue(): void {
    this.issue.start();
  }

  public isIssueExist(): boolean {
    return this.issue.isActive();
  }

  /**
   * Counts one time unit of the issue. The simulator calls it, once per time unit.
   */
  public update(): void {
    this.issue.update();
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
