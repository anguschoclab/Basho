/**
 * commands/economy.ts
 * ===================
 * Economy commands: myoseki trades, sponsors, loans, and staff hiring.
 */

import * as myoseki from "@/engine/governance/myosekiMarket";
import * as myosekiTrading from "@/engine/governance/services/MyosekiTradingService";
import { MYOSEKI_BASE_ASKING_PRICE } from "@/constants/engine/economic";
import * as sponsorService from "@/engine/economy/SponsorContractService";
import * as staffService from "@/engine/economy/staff";
import { hireStaffCandidate } from "@/engine/economy/staffPosts";
import * as loans from "@/engine/economy/loans";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { recruitSponsor } from "@/engine/economy/sponsorshipMutations";
import { rngForWorld } from "@/engine/core/rng";
import type { WorkerRuntime } from "@/engine/worker/runtime";
import type { CommandHandlerMap } from "@/engine/worker/commands/types";
import type { Id } from "@/engine/types/common";
import type { WorldState } from "@/engine/types/world";

/**
 * V21-04 ownership gate — heya-keyed economy commands must not mutate a
 * stable outside the player's. Same convention as heya.ts's
 * rikishiOwnedByPlayer: fail-closed once a player heya exists (missing or
 * foreign targets are rejected); unguarded when the world has no player
 * heya at all (tooling/replay contexts have no ownership to check against).
 */
function playerOwnsHeya(world: WorldState, heyaId: Id | undefined): boolean {
  const owner = world.playerHeyaId;
  if (!owner) return true;
  return !!heyaId && heyaId === owner;
}

/** Person-keyed variant — myoseki commands carry oyakata ids, not heya ids. */
function playerOwnsPerson(world: WorldState, personId: Id | undefined): boolean {
  const owner = world.playerHeyaId;
  if (!owner) return true;
  return !!personId && world.oyakata.get(personId)?.heyaId === owner;
}

/** Resolves the owning heya of a sponsor relationship, when one exists —
 *  league/basho-targeted relationships are shared-system (no owner). */
function sponsorRelOwnerHeya(world: WorldState, sponsorId: Id, relationshipId: Id): Id | undefined {
  const rel = world.economy.sponsorPool?.sponsors
    .get(sponsorId)
    ?.relationships.find((r) => r.relId === relationshipId);
  if (!rel) return undefined;
  if (rel.targetType === "heya") return rel.targetId;
  if (rel.targetType === "rikishi") return world.rikishi.get(rel.targetId)?.heyaId;
  return undefined;
}

export function economyCommands(rt: WorkerRuntime): CommandHandlerMap {
  return {
    ...myosekiEconomyCommands(rt),
    ...sponsorFinanceStaffCommands(rt),
  };
}

function myosekiEconomyCommands(rt: WorkerRuntime): CommandHandlerMap {
  return {
    BUY_MYOSEKI: (cmd) => {
      if (rt.world) {
        if (!playerOwnsHeya(rt.world, cmd.buyerHeyaId))
          return { status: "rejected", reason: "buyer heya is not player-owned" };
        const impact = myoseki.buyMyoseki(rt.world, cmd.buyerId, cmd.buyerHeyaId, cmd.myosekiId);
        rt.world = resolveImpacts(rt.world, [impact]);
        rt.syncAndDigest();
        return { status: "applied" };
      }
      return { status: "rejected", reason: "no world loaded" };
    },
    LEASE_MYOSEKI: (cmd) => {
      if (rt.world) {
        if (!playerOwnsPerson(rt.world, cmd.buyerId))
          return { status: "rejected", reason: "buyer does not belong to a player-owned heya" };
        const impact = myoseki.leaseMyoseki(rt.world, cmd.buyerId, cmd.myosekiId);
        rt.world = resolveImpacts(rt.world, [impact]);
        rt.syncAndDigest();
        return { status: "applied" };
      }
      return { status: "rejected", reason: "no world loaded" };
    },
    LIST_MYOSEKI_FOR_SALE: (cmd) => {
      if (rt.world?.economy.myosekiMarket) {
        const stock = rt.world.economy.myosekiMarket.stocks[cmd.myosekiId];
        if (!stock || stock.holderId !== cmd.holderId || stock.status !== "held")
          return {
            status: "rejected",
            reason: "myoseki stock not found, not held, or holder mismatch",
          };
        if (!playerOwnsPerson(rt.world, cmd.holderId))
          return { status: "rejected", reason: "holder does not belong to a player-owned heya" };
        const askingPrice = cmd.askingPrice ?? stock.askingPrice ?? MYOSEKI_BASE_ASKING_PRICE;
        const impact = myosekiTrading.listMyosekiForSale(
          rt.world,
          rt.world.economy.myosekiMarket,
          cmd.myosekiId,
          askingPrice
        );
        rt.world = resolveImpacts(rt.world, [impact]);
        rt.syncAndDigest();
        return { status: "applied" };
      }
      if (!rt.world) return { status: "rejected", reason: "no world loaded" };
      return { status: "rejected", reason: "myoseki market is not initialized" };
    },
    RETURN_MYOSEKI_LEASE: (cmd) => {
      if (rt.world?.economy.myosekiMarket) {
        const stock = rt.world.economy.myosekiMarket.stocks[cmd.myosekiId];
        if (!stock || stock.holderId !== cmd.holderId || stock.status !== "leased")
          return {
            status: "rejected",
            reason: "myoseki stock not found, not leased, or holder mismatch",
          };
        if (!playerOwnsPerson(rt.world, cmd.holderId))
          return { status: "rejected", reason: "holder does not belong to a player-owned heya" };
        const impact = myosekiTrading.returnLeasedMyoseki(
          rt.world,
          rt.world.economy.myosekiMarket,
          cmd.myosekiId
        );
        rt.world = resolveImpacts(rt.world, [impact]);
        rt.syncAndDigest();
        return { status: "applied" };
      }
      if (!rt.world) return { status: "rejected", reason: "no world loaded" };
      return { status: "rejected", reason: "myoseki market is not initialized" };
    },
  };
}

function sponsorFinanceStaffCommands(rt: WorkerRuntime): CommandHandlerMap {
  return {
    RENEW_SPONSOR: (cmd) => {
      if (rt.world) {
        // Gate on the relationship's owning heya — a shared-system
        // (league/basho) relationship has no owner and stays unguarded.
        const ownerHeya = sponsorRelOwnerHeya(rt.world, cmd.sponsorId, cmd.relationshipId);
        if (ownerHeya !== undefined && !playerOwnsHeya(rt.world, ownerHeya))
          return {
            status: "rejected",
            reason: "sponsor relationship belongs to a non-player heya",
          };
        const impact = sponsorService.renewSponsorContract(
          rt.world,
          cmd.relationshipId,
          cmd.sponsorId
        );
        rt.world = resolveImpacts(rt.world, [impact]);
        rt.syncAndDigest();
        return { status: "applied" };
      }
      return { status: "rejected", reason: "no world loaded" };
    },
    RECRUIT_SPONSOR: (cmd) => {
      if (rt.world) {
        if (!playerOwnsHeya(rt.world, cmd.heyaId))
          return {
            status: "rejected",
            reason: "command is only available for a player-owned heya",
          };
        const rng = rngForWorld(
          rt.world,
          "sponsors",
          `recruit_${cmd.heyaId}_${cmd.sponsorId}_${rt.world.dayIndexGlobal}`
        );
        const impact = recruitSponsor(rt.world, cmd.heyaId, cmd.sponsorId, rng);
        rt.world = resolveImpacts(rt.world, [impact]);
        rt.syncAndDigest();
        return { status: "applied" };
      }
      return { status: "rejected", reason: "no world loaded" };
    },
    REQUEST_BAILOUT: (cmd) => {
      if (rt.world) {
        if (!playerOwnsHeya(rt.world, cmd.heyaId))
          return {
            status: "rejected",
            reason: "command is only available for a player-owned heya",
          };
        const impact = loans.issueBailoutLoanIfNeeded(rt.world, cmd.heyaId);
        rt.world = resolveImpacts(rt.world, [impact]);
        rt.syncAndDigest();
        return { status: "applied" };
      }
      return { status: "rejected", reason: "no world loaded" };
    },
    PREPAY_LOAN: (cmd) => {
      if (rt.world) {
        if (!playerOwnsHeya(rt.world, cmd.heyaId))
          return {
            status: "rejected",
            reason: "command is only available for a player-owned heya",
          };
        const impact = loans.prepayLoan(rt.world, cmd.heyaId, cmd.loanId);
        rt.world = resolveImpacts(rt.world, [impact]);
        rt.syncAndDigest();
        return { status: "applied" };
      }
      return { status: "rejected", reason: "no world loaded" };
    },
    HIRE_STAFF: (cmd) => {
      if (rt.world) {
        if (!playerOwnsHeya(rt.world, cmd.heyaId))
          return {
            status: "rejected",
            reason: "command is only available for a player-owned heya",
          };
        const impact = staffService.hireStaff(rt.world, cmd.heyaId, cmd.role);
        rt.world = resolveImpacts(rt.world, [impact]);
        rt.syncAndDigest();
        return { status: "applied" };
      }
      return { status: "rejected", reason: "no world loaded" };
    },
    FIRE_STAFF: (cmd) => {
      if (rt.world) {
        if (!playerOwnsHeya(rt.world, cmd.heyaId))
          return {
            status: "rejected",
            reason: "command is only available for a player-owned heya",
          };
        const impact = staffService.fireStaff(rt.world, cmd.heyaId, cmd.staffId);
        rt.world = resolveImpacts(rt.world, [impact]);
        rt.syncAndDigest();
        return { status: "applied" };
      }
      return { status: "rejected", reason: "no world loaded" };
    },
    HIRE_STAFF_CANDIDATE: (cmd) => {
      if (rt.world) {
        if (!playerOwnsHeya(rt.world, cmd.heyaId))
          return {
            status: "rejected",
            reason: "command is only available for a player-owned heya",
          };
        const impact = hireStaffCandidate(rt.world, cmd.heyaId, cmd.candidateId);
        rt.world = resolveImpacts(rt.world, [impact]);
        rt.syncAndDigest();
        return { status: "applied" };
      }
      return { status: "rejected", reason: "no world loaded" };
    },
  };
}
