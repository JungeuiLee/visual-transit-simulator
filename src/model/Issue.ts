/**
 * The issue of one line: how many time units its vehicles still have to stand (PI3, no Java class).
 */
export class Issue {
  public static readonly DURATION = 10;
  // time units left, always between 0 and DURATION; 0 means no issue
  private remaining: number;

  public constructor() {
    this.remaining = 0;
  }

  /**
   * Starts the issue; an issue that is already running starts again.
   */
  public start(): void {
    this.remaining = Issue.DURATION;
  }

  public isActive(): boolean {
    return this.remaining > 0;
  }

  /**
   * Counts one time unit.
   */
  public update(): void {
    if (this.remaining > 0) {
      this.remaining--;
    }
  }
}
