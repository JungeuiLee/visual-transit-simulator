// runStatus: the status line of the sidebar ("Running", "Step 12 / 50").
import { describe, expect, it } from "vitest";
import { runStatus, type RunInfo } from "../../../src/web/status.js";

const READY: RunInfo = {
  started: false,
  paused: false,
  totalUpdates: 0,
  numTimeSteps: undefined,
  sliderTimeSteps: 50,
};

describe("runStatus", () => {
  it("before Start: ready, step 0 of the slider's value", () => {
    expect(runStatus(READY)).toEqual({ state: "ready", label: "Ready", step: "Step 0 / 50" });
  });

  it("before Start the total follows the slider", () => {
    expect(runStatus({ ...READY, sliderTimeSteps: 7 }).step).toBe("Step 0 / 7");
  });

  it("before Start, Pause changes nothing (the page never sets paused then)", () => {
    expect(runStatus({ ...READY, paused: true }).state).toBe("ready");
  });

  it("running: the updates sent so far, of the time steps read by Start (not the slider)", () => {
    expect(
      runStatus({
        started: true,
        paused: false,
        totalUpdates: 12,
        numTimeSteps: 50,
        sliderTimeSteps: 80,
      }),
    ).toEqual({ state: "running", label: "Running", step: "Step 12 / 50" });
  });

  it("running, before the first update: step 0", () => {
    expect(
      runStatus({
        started: true,
        paused: false,
        totalUpdates: 0,
        numTimeSteps: 50,
        sliderTimeSteps: 50,
      }).step,
    ).toBe("Step 0 / 50");
  });

  it("paused: the step does not move (a paused update does not count)", () => {
    expect(
      runStatus({
        started: true,
        paused: true,
        totalUpdates: 12,
        numTimeSteps: 50,
        sliderTimeSteps: 50,
      }),
    ).toEqual({ state: "paused", label: "Paused", step: "Step 12 / 50" });
  });

  it("finished once every time step has been sent, even when paused", () => {
    const done = { started: true, totalUpdates: 3, numTimeSteps: 3, sliderTimeSteps: 3 };
    expect(runStatus({ ...done, paused: false })).toEqual({
      state: "finished",
      label: "Finished",
      step: "Step 3 / 3",
    });
    expect(runStatus({ ...done, paused: true }).state).toBe("finished");
  });

  it("one step before the end: still running", () => {
    expect(
      runStatus({
        started: true,
        paused: false,
        totalUpdates: 2,
        numTimeSteps: 3,
        sliderTimeSteps: 3,
      }).state,
    ).toBe("running");
  });
});
