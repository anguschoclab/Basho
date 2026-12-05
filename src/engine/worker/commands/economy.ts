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
import { recruitSponsor } from "@/engine/economy/sponsorshipMutations";
import { rngForWorld } from "@/engine/core/rng";
import type { WorkerRuntime } from "@/engine/worker/runtime";
import type { CommandHandlerMap } from "@/engine/worker/commands/types";
import { standardCommand } from "@/engine/worker/commands/standard";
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
    BUY_MYOSEKI: standardCommand(rt, {
      gate: (world, cmd) =>
        playerOwnsHeya(world, cmd.buyerHeyaId) ? null : "buyer heya is not player-owned",
      impacts: (world, cmd) => myoseki.buyMyoseki(world, cmd.buyerId, cmd.buyerHeyaId, cmd.myosekiId),
    }),
    LEASE_MYOSEKI: standardCommand(rt, {
      gate: (world, cmd) =>
        playerOwnsPerson(world, cmd.buyerId)
          ? null
          : "buyer does not belong to a player-owned heya",
      impacts: (world, cmd) => myoseki.leaseMyoseki(world, cmd.buyerId, cmd.myosekiId),
    }),
    LIST_MYOSEKI_FOR_SALE: standardCommand(rt, {
      gate: (world, cmd) => {
        const market = world.economy.myosekiMarket;
        if (!market) return "myoseki market is not initialized";
        const stock = market.stocks[cmd.myosekiId];
        if (!stock || stock.holderId !== cmd.holderId || stock.status !== "held")
          return "myoseki stock not found, not held, or holder mismatch";
        if (!playerOwnsPerson(world, cmd.holderId))
          return "holder does not belong to a player-owned heya";
        return null;
      },
      impacts: (world, cmd) => {
        // Gate already validated market+stock existence — re-derive with a
        // loud invariant throw rather than a silent non-null assertion.
        const market = world.economy.myosekiMarket;
        const stock = market?.stocks[cmd.myosekiId];
        if (!market || !stock) throw new Error("LIST_MYOSEKI_FOR_SALE gate invariant violated");
        const askingPrice = cmd.askingPrice ?? stock.askingPrice ?? MYOSEKI_BASE_ASKING_PRICE;
        return myosekiTrading.listMyosekiForSale(world, market, cmd.myosekiId, askingPrice);
      },
    }),
    RETURN_MYOSEKI_LEASE: standardCommand(rt, {
      gate: (world, cmd) => {
        const market = world.economy.myosekiMarket;
        if (!market) return "myoseki market is not initialized";
        const stock = market.stocks[cmd.myosekiId];
        if (!stock || stock.holderId !== cmd.holderId || stock.status !== "leased")
          return "myoseki stock not found, not leased, or holder mismatch";
        if (!playerOwnsPerson(world, cmd.holderId))
          return "holder does not belong to a player-owned heya";
        return null;
      },
      impacts: (world, cmd) => {
        const market = world.economy.myosekiMarket;
        if (!market) throw new Error("RETURN_MYOSEKI_LEASE gate invariant violated");
        return myosekiTrading.returnLeasedMyoseki(world, market, cmd.myosekiId);
      },
    }),
  };
}

function sponsorFinanceStaffCommands(rt: WorkerRuntime): CommandHandlerMap {
  return {
    RENEW_SPONSOR: standardCommand(rt, {
      // Gate on the relationship's owning heya — a shared-system
      // (league/basho) relationship has no owner and stays unguarded.
      gate: (world, cmd) => {
        const ownerHeya = sponsorRelOwnerHeya(world, cmd.sponsorId, cmd.relationshipId);
        return ownerHeya !== undefined && !playerOwnsHeya(world, ownerHeya)
          ? "sponsor relationship belongs to a non-player heya"
          : null;
      },
      impacts: (world, cmd) =>
        sponsorService.renewSponsorContract(world, cmd.relationshipId, cmd.sponsorId),
    }),
    RECRUIT_SPONSOR: standardCommand(rt, {
      gate: (world, cmd) =>
        playerOwnsHeya(world, cmd.heyaId)
          ? null
          : "command is only available for a player-owned heya",
      impacts: (world, cmd) => {
        const rng = rngForWorld(
          world,
          "sponsors",
          `recruit_${cmd.heyaId}_${cmd.sponsorId}_${world.dayIndexGlobal}`
        );
        return recruitSponsor(world, cmd.heyaId, cmd.sponsorId, rng);
      },
    }),
    REQUEST_BAILOUT: standardCommand(rt, {
      gate: (world, cmd) =>
        playerOwnsHeya(world, cmd.heyaId)
          ? null
          : "command is only available for a player-owned heya",
      impacts: (world, cmd) => loans.issueBailoutLoanIfNeeded(world, cmd.heyaId),
    }),
    PREPAY_LOAN: standardCommand(rt, {
      gate: (world, cmd) =>
        playerOwnsHeya(world, cmd.heyaId)
          ? null
          : "command is only available for a player-owned heya",
      impacts: (world, cmd) => loans.prepayLoan(world, cmd.heyaId, cmd.loanId),
    }),
    HIRE_STAFF: standardCommand(rt, {
      gate: (world, cmd) =>
        playerOwnsHeya(world, cmd.heyaId)
          ? null
          : "command is only available for a player-owned heya",
      impacts: (world, cmd) => staffService.hireStaff(world, cmd.heyaId, cmd.role),
    }),
    FIRE_STAFF: standardCommand(rt, {
      gate: (world, cmd) =>
        playerOwnsHeya(world, cmd.heyaId)
          ? null
          : "command is only available for a player-owned heya",
      impacts: (world, cmd) => staffService.fireStaff(world, cmd.heyaId, cmd.staffId),
    }),
    HIRE_STAFF_CANDIDATE: standardCommand(rt, {
      gate: (world, cmd) =>
        playerOwnsHeya(world, cmd.heyaId)
          ? null
          : "command is only available for a player-owned heya",
      impacts: (world, cmd) => hireStaffCandidate(world, cmd.heyaId, cmd.candidateId),
    }),
  };
}
