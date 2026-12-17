// The status line at the top of the sidebar: what the simulation is doing, and "Step N / M".
// Pure: nothing here uses the browser or p5, so the unit tests can import it.

/** What the simulation is doing, as the page sees it. */
export type RunState = "ready" | "running" | "paused" | "finished";

/** What the page knows about the run (the variables of sketch.ts). */
export interface RunInfo {
  /** Start was clicked. */
  readonly started: boolean;
  /** Pause was clicked an odd number of times after Start. */
  readonly paused: boolean;
  /** The `update` messages sent while not paused: the time steps the simulator has run. */
  readonly totalUpdates: number;
  /** The number of time steps of the run, read from the slider by Start (before Start: unset). */
  readonly numTimeSteps: number | undefined;
  /** The value the time-steps slider shows now. */
  readonly sliderTimeSteps: number;
}

/** The state, its word and the step counter. */
export interface RunStatus {
  readonly state: RunState;
  readonly label: string;
  readonly step: string;
}

const LABELS: Record<RunState, string> = {
  ready: "Ready",
  running: "Running",
  paused: "Paused",
  finished: "Finished",
};

/**
 * The status of the run. Before Start: ready, step 0 of the slider's value. After Start: finished
 * once every time step has been sent (the page sends no more `update`), otherwise paused or running.
 * Finished wins over paused: no more step can come.
 */
export function runStatus(info: RunInfo): RunStatus {
  if (!info.started || info.numTimeSteps === undefined) {
    return status("ready", 0, info.sliderTimeSteps);
  }
  const total = info.numTimeSteps;
  let state: RunState;
  if (info.totalUpdates >= total) state = "finished";
  else if (info.paused) state = "paused";
  else state = "running";
  return status(state, info.totalUpdates, total);
}

function status(state: RunState, step: number, total: number): RunStatus {
  return { state, label: LABELS[state], step: `Step ${String(step)} / ${String(total)}` };
}
