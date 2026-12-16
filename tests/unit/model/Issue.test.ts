import { describe, expect, it } from "vitest";
import { Issue } from "../../../src/model/Issue.js";

describe("Issue", () => {
  it("an issue lasts 10 time units", () => {
    expect(Issue.DURATION).toBe(10);
  });

  it("a new issue is not active", () => {
    expect(new Issue().isActive()).toBe(false);
  });

  it("after start() it is active for 9 updates and ends with the 10th", () => {
    const issue = new Issue();
    issue.start();
    expect(issue.isActive()).toBe(true);
    for (let i = 1; i <= 9; i++) {
      issue.update();
      expect(issue.isActive(), `after update ${String(i)}`).toBe(true);
    }
    issue.update();
    expect(issue.isActive()).toBe(false);
  });

  it("update() on an issue that is not active changes nothing", () => {
    const issue = new Issue();
    issue.update();
    issue.update();
    expect(issue.isActive()).toBe(false);
    issue.start(); // still exactly 10
    for (let i = 0; i < 9; i++) issue.update();
    expect(issue.isActive()).toBe(true);
    issue.update();
    expect(issue.isActive()).toBe(false);
  });

  it("start() during an issue gives 10 time units again", () => {
    const issue = new Issue();
    issue.start();
    for (let i = 0; i < 4; i++) issue.update();
    issue.start();
    for (let i = 0; i < 9; i++) issue.update();
    expect(issue.isActive()).toBe(true);
    issue.update();
    expect(issue.isActive()).toBe(false);
  });
});
