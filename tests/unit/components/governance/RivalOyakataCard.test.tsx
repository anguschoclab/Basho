import { describe, it, expect, afterEach } from "vitest";
import React from "react";
import { render, screen, cleanup } from "@testing-library/react";
import { RivalOyakataCard } from "@/components/governance/RivalOyakataCard";
import type { NPCDecisionDTO } from "@/presenters/projections/npcAgentProjections";

function makeDecision(overrides: Partial<NPCDecisionDTO> = {}): NPCDecisionDTO {
  return {
    heyaId: "h-1",
    heyaName: "Test Heya",
    category: "governance",
    decision: "Voted yes on proposal",
    reasoning: "Strategic alignment",
    week: 10,
    ...overrides,
  };
}

describe("RivalOyakataCard", () => {
  afterEach(() => cleanup());

  it("renders heya name", () => {
    render(<RivalOyakataCard heyaId="h-1" heyaName="Azumazeki" decisions={[]} />);
    const card = screen.getByTestId("rival-oyakata-card-h-1");
    expect(card.textContent).toContain("Azumazeki");
  });

  it("renders ichimon when provided", () => {
    render(<RivalOyakataCard heyaId="h-1" heyaName="Test" ichimon="Tatsunami" decisions={[]} />);
    expect(screen.getByTestId("rival-oyakata-card-h-1").textContent).toContain("Tatsunami");
  });

  it("renders legacy tier badge when provided", () => {
    render(<RivalOyakataCard heyaId="h-1" heyaName="Test" legacyTier="dynasty" decisions={[]} />);
    expect(screen.getByTestId("rival-oyakata-card-h-1").textContent).toContain("dynasty");
  });

  it("renders recent decisions", () => {
    const decisions = [
      makeDecision({ decision: "Voted yes", category: "governance" }),
      makeDecision({ decision: "Hired scout", category: "scouting" }),
    ];
    render(<RivalOyakataCard heyaId="h-1" heyaName="Test" decisions={decisions} />);
    expect(screen.getByTestId("rival-decision-h-1-0").textContent).toContain("Voted yes");
    expect(screen.getByTestId("rival-decision-h-1-1").textContent).toContain("Hired scout");
    expect(screen.getByTestId("rival-decision-h-1-0").textContent).toContain("governance");
    expect(screen.getByTestId("rival-decision-h-1-1").textContent).toContain("scouting");
  });

  it("shows no decisions message when empty", () => {
    render(<RivalOyakataCard heyaId="h-1" heyaName="Test" decisions={[]} />);
    expect(screen.getByTestId("rival-oyakata-card-h-1").textContent).toContain("No recent decisions logged.");
  });

  it("shows at most 3 decisions", () => {
    const decisions = Array.from({ length: 5 }, (_, i) =>
      makeDecision({ decision: `Decision ${i}`, category: `cat${i}` })
    );
    render(<RivalOyakataCard heyaId="h-1" heyaName="Test" decisions={decisions} />);
    expect(screen.getByTestId("rival-decision-h-1-0").textContent).toContain("Decision 0");
    expect(screen.getByTestId("rival-decision-h-1-1").textContent).toContain("Decision 1");
    expect(screen.getByTestId("rival-decision-h-1-2").textContent).toContain("Decision 2");
    expect(screen.queryByTestId("rival-decision-h-1-3")).toBeNull();
  });
});
