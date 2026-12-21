/**
 * GlobalStrategicHubSections.test.tsx
 *
 * V22-19 — the InfluenceCard renders `Object.keys(regionalPresence)`, whose
 * keys are ExhibitionRegion engine values (snake_case for East_Asia). The
 * component boundary must format them as display copy.
 */
import { describe, it, expect, afterEach } from "vitest";
import React from "react";
import { render, screen, cleanup } from "@testing-library/react";
import { InfluenceCard } from "@/components/stable/GlobalStrategicHubSections";

describe("InfluenceCard", () => {
  afterEach(() => cleanup());

  it("renders single-word region keys unchanged", () => {
    render(
      <InfluenceCard presence={{ Mongolia: 50 }} regions={["Mongolia"]} activeAcademies={[]} />
    );
    expect(screen.queryByText("Mongolia")).not.toBeNull();
  });

  it("renders East_Asia as spaced display copy, never the raw enum key", () => {
    render(
      <InfluenceCard presence={{ East_Asia: 50 }} regions={["East_Asia"]} activeAcademies={[]} />
    );
    expect(screen.queryByText("East Asia")).not.toBeNull();
    expect(screen.queryByText("East_Asia")).toBeNull();
  });
});
