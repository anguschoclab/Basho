import { describe, it, expect } from "vitest";
import { detectStreakMilestone } from "@/engine/attendance/AttendanceService";
import { ATTENDANCE_MILESTONE_DAYS } from "@/constants/engine/attendance";
import type { MediaBeat } from "@/engine/types/media";

describe("streak milestone detection", () => {
  it("fires only when crossing a configured milestone boundary", () => {
    // 299 -> 300 crosses the 300 milestone; 300 -> 301 does not re-fire.
    expect(detectStreakMilestone(299, 300)).toBe(300);
    expect(detectStreakMilestone(300, 301)).toBeUndefined();
  });

  it("does not fire for non-milestone counts", () => {
    expect(detectStreakMilestone(100, 101)).toBeUndefined();
    expect(detectStreakMilestone(264, 265)).toBe(265);
  });

  it("never fires when the streak resets", () => {
    expect(detectStreakMilestone(300, 0)).toBeUndefined();
    expect(detectStreakMilestone(300, 1)).toBeUndefined();
  });

  it("includes the historically resonant milestones", () => {
    expect(ATTENDANCE_MILESTONE_DAYS).toContain(15);
    expect(ATTENDANCE_MILESTONE_DAYS).toContain(300);
    expect(ATTENDANCE_MILESTONE_DAYS).toContain(333);
    expect(ATTENDANCE_MILESTONE_DAYS).toContain(666);
  });
});

describe("media beat typing", () => {
  it("attendance is a valid media beat", () => {
    const beat: MediaBeat = "attendance";
    expect(beat).toBe("attendance");
  });
});
