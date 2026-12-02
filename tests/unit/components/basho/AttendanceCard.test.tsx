import React from "react";
import { describe, it, expect, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { AttendanceCard } from "@/components/basho/AttendanceCard";
import type { BashoAttendanceProjection } from "@/presenters/uiDigestTypes";

function projection(overrides: Partial<BashoAttendanceProjection> = {}): BashoAttendanceProjection {
  return {
    day: 8,
    ticketsSold: 10816,
    ticketedCapacity: 10816,
    turnstileAttendance: 10275,
    spectatorCapacity: 11098,
    occupancyPct: 92.6,
    sellout: true,
    fullHouse: true,
    selloutStreak: 188,
    fullHouseStreak: 273,
    ...overrides,
  };
}

describe("AttendanceCard", () => {
  afterEach(() => cleanup());

  it("shows paid tickets and crowd as distinct lines", () => {
    render(<AttendanceCard attendance={projection()} />);
    expect(screen.getByText(/10,816/)).toBeTruthy();
    expect(screen.getByText(/10,275/)).toBeTruthy();
    expect(screen.getByText(/11,098/)).toBeTruthy();
  });

  it("labels sellout and full house distinctly when both are true", () => {
    render(<AttendanceCard attendance={projection()} />);
    expect(screen.getByText("Sellout")).toBeTruthy();
    expect(screen.getByText("Full house")).toBeTruthy();
  });

  it("shows full house without sellout when tickets remain", () => {
    render(
      <AttendanceCard
        attendance={projection({
          sellout: false,
          ticketsSold: 10000,
          turnstileAttendance: 9500,
          selloutStreak: 0,
        })}
      />
    );
    expect(screen.getByText("Full house")).toBeTruthy();
    expect(screen.queryByText("Sellout")).toBeNull();
  });

  it("shows open seats state without either badge", () => {
    render(
      <AttendanceCard
        attendance={projection({
          sellout: false,
          fullHouse: false,
          ticketsSold: 6000,
          turnstileAttendance: 5500,
          occupancyPct: 49.6,
          selloutStreak: 0,
          fullHouseStreak: 0,
        })}
      />
    );
    expect(screen.queryByText("Sellout")).toBeNull();
    expect(screen.queryByText("Full house")).toBeNull();
    expect(screen.getByText(/Open seats/i)).toBeTruthy();
  });

  it("renders streak counts", () => {
    render(<AttendanceCard attendance={projection()} />);
    expect(screen.getByText(/188/)).toBeTruthy();
    expect(screen.getByText(/273/)).toBeTruthy();
  });

  it("renders nothing when attendance is undefined — never a fallback", () => {
    const { container } = render(<AttendanceCard attendance={undefined} />);
    expect(container.firstChild).toBeNull();
  });
});
