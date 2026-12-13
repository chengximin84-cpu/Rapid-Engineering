import { describe, expect, it } from "vitest";
import { schedulePlace } from "./RoutineScheduleNote";

describe("where a routine runs, said where it is scheduled", () => {
  it("distinguishes local desktop from browser/server", () => {
    expect(schedulePlace({ local: true })).toEqual({ kind: "local" });
    expect(schedulePlace({ local: false })).toEqual({ kind: "server" });
  });
});
