import { bfsDistances, buildAdjacency, shortestPath, type AdjacencyMap } from './graph.js';
import type {
  EdgeType,
  LogEntry,
  NpcRuntime,
  ProximityBadge,
  RavenloftData,
  SimState,
} from './types.js';

const MAX_LOG_ENTRIES = 50;

function capabilityKey(caps: readonly EdgeType[]): string {
  return [...caps].sort().join(',');
}

function getAdjacencyFor(
  cache: Map<string, AdjacencyMap>,
  caps: readonly EdgeType[],
  data: RavenloftData,
): AdjacencyMap {
  const k = capabilityKey(caps);
  let adj = cache.get(k);
  if (!adj) {
    adj = buildAdjacency(data.nodes, data.edges, caps);
    cache.set(k, adj);
  }
  return adj;
}

function computeProximity(
  npc: Pick<NpcRuntime, 'hpState' | 'node' | 'capabilities'>,
  partyNode: string,
  cache: Map<string, AdjacencyMap>,
  data: RavenloftData,
): { proximity: ProximityBadge; distanceToParty: number | null } {
  if (npc.hpState === 'dead') {
    return { proximity: 'DEAD', distanceToParty: null };
  }
  const adj = getAdjacencyFor(cache, npc.capabilities, data);
  const dist = bfsDistances(adj, npc.node).get(partyNode) ?? null;
  if (dist === null) return { proximity: 'FAR', distanceToParty: null };
  if (dist === 0) return { proximity: 'INTERCEPT', distanceToParty: 0 };
  if (dist === 1) return { proximity: 'ADJACENT', distanceToParty: 1 };
  if (dist === 2) return { proximity: 'NEAR', distanceToParty: 2 };
  return { proximity: 'FAR', distanceToParty: dist };
}

/** Recomputes live proximity badges and hop distances for every NPC (including pinned/dead). */
export function recomputeProximities(
  npcs: readonly NpcRuntime[],
  partyNode: string,
  data: RavenloftData,
  cache = new Map<string, AdjacencyMap>(),
): NpcRuntime[] {
  return npcs.map((npc) => ({
    ...npc,
    ...computeProximity(npc, partyNode, cache, data),
  }));
}

interface StagingNeighbor {
  node: string;
  hasSecret: boolean;
}

function getStagingNeighbors(adj: AdjacencyMap, partyNode: string): StagingNeighbor[] {
  const result: StagingNeighbor[] = [];
  for (const [nodeId, edges] of adj.entries()) {
    if (nodeId === partyNode) continue;
    const toParty = edges.filter((e) => e.to === partyNode);
    if (toParty.length === 0) continue;
    result.push({
      node: nodeId,
      hasSecret: toParty.some((e) => e.type === 'secret'),
    });
  }
  return result;
}

function stepAlong(
  adj: AdjacencyMap,
  from: string,
  target: string,
  maxHops: number,
  options: { preferTypes?: EdgeType[]; allowedNodes?: ReadonlySet<string> | null } = {},
): { nextNode: string; moved: boolean; reached: boolean } {
  if (from === target || maxHops <= 0) {
    return { nextNode: from, moved: false, reached: from === target };
  }
  const path = shortestPath(adj, from, target, options);
  if (!path || path.length <= 1) {
    return { nextNode: from, moved: false, reached: false };
  }
  const stepIdx = Math.min(maxHops, path.length - 1);
  const nextNode = path[stepIdx]!;
  return {
    nextNode,
    moved: nextNode !== from,
    reached: nextNode === target,
  };
}

function pushLog(logs: LogEntry[], tick: number, text: string): void {
  logs.push({
    id: `${tick}-${logs.length}`,
    tick,
    text,
  });
}

/**
 * Advances the Castle Ravenloft tactical simulation by 1 tick. Pure and deterministic.
 */
export function stepSimulation(state: SimState, data: RavenloftData): SimState {
  const nextTick = state.tick + 1;
  let nextNoiseNode = state.lastNoiseNode;
  let nextNoiseAge = state.noiseAge;
  const newLogs: LogEntry[] = [];

  if (nextNoiseNode !== null) {
    nextNoiseAge += 1;
    if (nextNoiseAge > data.config.noiseDecayTicks) {
      pushLog(newLogs, nextTick, `Noise in ${nextNoiseNode} faded.`);
      nextNoiseNode = null;
      nextNoiseAge = 0;
    }
  }

  const adjCache = new Map<string, AdjacencyMap>();
  const nextNpcs: NpcRuntime[] = state.npcs.map((n) => ({ ...n }));

  for (let idx = 0; idx < nextNpcs.length; idx++) {
    const npc = nextNpcs[idx]!;
    if (npc.hpState === 'dead' || npc.pinned) continue;

    const adj = getAdjacencyFor(adjCache, npc.capabilities, data);
    const prevNode = npc.node;
    const prevState = npc.state;

    // Priority 0 — LAST_STAND: locks onto final confrontation site and ignores retreat/cooldown.
    if (
      npc.lastStandNode !== null &&
      (npc.state === 'LAST_STAND' ||
        (npc.node === npc.lastStandNode && state.partyNode === npc.lastStandNode))
    ) {
      npc.state = 'LAST_STAND';
      npc.node = npc.lastStandNode;
      if (prevState !== 'LAST_STAND') {
        pushLog(newLogs, nextTick, `${npc.name} locked into LAST STAND in ${npc.lastStandNode}!`);
      }
      continue;
    }

    const isTetherActive =
      npc.guard !== null &&
      !npc.guardReleased &&
      !(state.alertLevel === 3 && npc.guard.breakOnEndgame);

    // Priority 1 — RETREAT / REGEN
    if (
      npc.hpState === 'bloodied' ||
      npc.hpState === 'retreated' ||
      npc.cooldownTicks > 0 ||
      npc.state === 'REGEN'
    ) {
      const preferTypes: EdgeType[] = npc.capabilities.includes('phase') ? ['phase'] : [];
      if (npc.node !== npc.homeNode) {
        const move = stepAlong(adj, npc.node, npc.homeNode, npc.speed, { preferTypes });
        npc.node = move.nextNode;
        npc.state = npc.node === npc.homeNode ? 'REGEN' : 'RETREAT';
        if (npc.node !== prevNode) {
          pushLog(
            newLogs,
            nextTick,
            `${npc.name} retreats ${prevNode} → ${npc.node} (${npc.state})`,
          );
        }
      } else if (npc.state !== 'REGEN') {
        npc.state = 'REGEN';
        pushLog(newLogs, nextTick, `${npc.name} enters REGEN in ${npc.homeNode}`);
      } else {
        npc.cooldownTicks = Math.max(0, npc.cooldownTicks - 1);
        if (npc.cooldownTicks === 0 && npc.hpState === 'full') {
          npc.state = isTetherActive
            ? 'GUARD'
            : state.alertLevel < 2
              ? 'PATROL'
              : 'AMBUSH';
          pushLog(
            newLogs,
            nextTick,
            `${npc.name} regenerated at ${npc.homeNode} → ${npc.state}`,
          );
        }
      }
      continue;
    }

    // Priority 2 — GUARD Tether
    if (isTetherActive && npc.guard) {
      const guard = npc.guard;
      const guardDists = bfsDistances(adj, guard.anchor);
      const guardZone = new Set<string>();
      for (const [roomId, d] of guardDists.entries()) {
        if (d <= guard.radius) guardZone.add(roomId);
      }

      if (guardZone.has(state.partyNode)) {
        npc.state = 'AMBUSH';
        const move = stepAlong(adj, npc.node, state.partyNode, npc.speed, {
          allowedNodes: guardZone,
        });
        npc.node = move.nextNode;
        if (npc.node !== prevNode || prevState !== 'AMBUSH') {
          pushLog(
            newLogs,
            nextTick,
            `${npc.name} (Guard ${guard.anchor}) ambushes ${prevNode} → ${npc.node}`,
          );
        }
      } else if (nextNoiseNode && nextNoiseAge <= 2 && guardZone.has(nextNoiseNode)) {
        npc.state = 'INVESTIGATE';
        const move = stepAlong(adj, npc.node, nextNoiseNode, npc.speed, {
          allowedNodes: guardZone,
        });
        npc.node = move.nextNode;
        if (npc.node !== prevNode || prevState !== 'INVESTIGATE') {
          pushLog(
            newLogs,
            nextTick,
            `${npc.name} investigates guard-zone noise (${prevNode} → ${npc.node})`,
          );
        }
      } else {
        npc.state = 'GUARD';
        if (npc.node !== guard.anchor) {
          // Unconstrained return back toward anchor if displaced or patrolling out from anchor.
          const move = stepAlong(adj, npc.node, guard.anchor, npc.speed);
          npc.node = move.nextNode;
        } else {
          const route = npc.patrolRoute;
          let target: string | null = null;
          if (route.length > 0) {
            for (let step = 0; step < route.length; step++) {
              const candIdx = (npc.patrolIdx + step) % route.length;
              const cand = route[candIdx]!;
              if (cand !== npc.node && guardZone.has(cand)) {
                target = cand;
                npc.patrolIdx = (candIdx + 1) % route.length;
                break;
              }
            }
          }
          if (target) {
            const move = stepAlong(adj, npc.node, target, npc.speed, {
              allowedNodes: guardZone,
            });
            npc.node = move.nextNode;
          }
        }
      }
      continue;
    }

    // Priority 3 — Roaming
    const canPhase = npc.capabilities.includes('phase');

    // Normalize released guards or de-escalated hunters back to PATROL below alert 2.
    if (npc.state === 'GUARD') {
      npc.state = 'PATROL';
    }
    if (state.alertLevel < 2 && (npc.state === 'FLANK' || npc.state === 'AMBUSH')) {
      npc.state = 'PATROL';
      pushLog(newLogs, nextTick, `${npc.name} de-escalates to PATROL`);
    }

    // Enter INVESTIGATE from PATROL if fresh noise is nearby (<= 3 hops).
    if (
      npc.state === 'PATROL' &&
      state.alertLevel < 2 &&
      nextNoiseNode !== null &&
      nextNoiseAge <= 2
    ) {
      const distToNoise = bfsDistances(adj, npc.node).get(nextNoiseNode);
      if (distToNoise !== undefined && distToNoise <= 3) {
        npc.state = 'INVESTIGATE';
        npc.investigateTarget = nextNoiseNode;
        npc.investigateHold = 0;
        pushLog(newLogs, nextTick, `${npc.name} investigates noise at ${nextNoiseNode}`);
      }
    }

    if (npc.state === 'INVESTIGATE') {
      if (
        state.alertLevel < 2 &&
        nextNoiseNode !== null &&
        nextNoiseAge <= 1 &&
        nextNoiseNode !== npc.investigateTarget
      ) {
        const d = bfsDistances(adj, npc.node).get(nextNoiseNode);
        if (d !== undefined && d <= 3) {
          npc.investigateTarget = nextNoiseNode;
          npc.investigateHold = 0;
        }
      }

      const target = npc.investigateTarget ?? nextNoiseNode;
      if (!target) {
        npc.investigateHold = 0;
        npc.investigateTarget = null;
        npc.state = state.alertLevel >= 2 ? (canPhase ? 'AMBUSH' : 'FLANK') : 'PATROL';
        continue;
      }

      if (npc.node === target) {
        if (npc.investigateHold > 0) {
          npc.investigateHold = 0;
          npc.investigateTarget = null;
          npc.state = state.alertLevel >= 2 ? (canPhase ? 'AMBUSH' : 'FLANK') : 'PATROL';
          pushLog(newLogs, nextTick, `${npc.name} ends investigation at ${target} → ${npc.state}`);
        } else {
          npc.investigateHold = 1;
        }
      } else {
        const move = stepAlong(adj, npc.node, target, npc.speed);
        npc.node = move.nextNode;
        if (npc.node === target) {
          npc.investigateHold = 1;
        }
        if (npc.node !== prevNode) {
          pushLog(newLogs, nextTick, `${npc.name} investigates ${prevNode} → ${npc.node}`);
        }
      }
      continue;
    }

    if (state.alertLevel >= 2) {
      const candidates = getStagingNeighbors(adj, state.partyNode);
      const isAdjacent = candidates.some((c) => c.node === npc.node);

      if (!canPhase && npc.state !== 'AMBUSH') {
        if (npc.node === state.partyNode || isAdjacent) {
          npc.state = 'AMBUSH';
          if (prevState !== 'AMBUSH') {
            pushLog(newLogs, nextTick, `${npc.name} staged in ${npc.node} → AMBUSH`);
          }
          continue;
        }

        npc.state = 'FLANK';
        const occupied = new Set(
          nextNpcs
            .filter((other) => other.id !== npc.id && other.hpState !== 'dead')
            .map((other) => other.node),
        );

        let bestTarget: StagingNeighbor | null = null;
        let bestScore: [number, number, number] | null = null;

        for (const cand of candidates) {
          const path = shortestPath(adj, npc.node, cand.node, { preferTypes: ['secret'] });
          if (!path) continue;
          const occPenalty = occupied.has(cand.node) ? 1 : 0;
          const secretPenalty = cand.hasSecret ? 0 : 1;
          const score: [number, number, number] = [occPenalty, secretPenalty, path.length];
          if (
            !bestScore ||
            score[0] < bestScore[0] ||
            (score[0] === bestScore[0] && score[1] < bestScore[1]) ||
            (score[0] === bestScore[0] && score[1] === bestScore[1] && score[2] < bestScore[2])
          ) {
            bestScore = score;
            bestTarget = cand;
          }
        }

        if (bestTarget) {
          const move = stepAlong(adj, npc.node, bestTarget.node, npc.speed, {
            preferTypes: ['secret'],
          });
          npc.node = move.nextNode;
          if (candidates.some((c) => c.node === npc.node)) {
            npc.state = 'AMBUSH';
          }
          if (npc.node !== prevNode) {
            pushLog(newLogs, nextTick, `${npc.name} flanks ${prevNode} → ${npc.node}`);
          }
        }
        continue;
      }

      // AMBUSH: Strahd (at alertLevel >= 2) or already-staged roamers
      npc.state = 'AMBUSH';
      if (npc.node === state.partyNode) {
        continue;
      }
      if (isAdjacent) {
        if (npc.cooldownTicks === 0 && (state.partyDwellTicks >= 2 || state.alertLevel === 3)) {
          npc.node = state.partyNode;
          pushLog(newLogs, nextTick, `${npc.name} ambushed party in ${state.partyNode}!`);
        }
      } else {
        const preferTypes: EdgeType[] = canPhase ? ['phase'] : [];
        let bestPath: string[] | null = null;
        for (const cand of candidates) {
          const path = shortestPath(adj, npc.node, cand.node, { preferTypes });
          if (!path) continue;
          if (!bestPath || path.length < bestPath.length) {
            bestPath = path;
          }
        }
        if (bestPath && bestPath.length > 1) {
          const stepIdx = Math.min(npc.speed, bestPath.length - 1);
          npc.node = bestPath[stepIdx]!;
          if (npc.node !== prevNode) {
            pushLog(newLogs, nextTick, `${npc.name} stalks ${prevNode} → ${npc.node}`);
          }
        }
      }
      continue;
    }

    // Default: PATROL
    npc.state = 'PATROL';
    const route = npc.patrolRoute;
    if (route.length === 0) {
      continue;
    }
    let routeIdx = ((npc.patrolIdx % route.length) + route.length) % route.length;
    if (npc.node === route[routeIdx] && route.length > 1) {
      routeIdx = (routeIdx + 1) % route.length;
    }
    const target = route[routeIdx]!;
    if (target !== npc.node) {
      const move = stepAlong(adj, npc.node, target, 1);
      npc.node = move.nextNode;
      npc.patrolIdx = move.nextNode === target ? (routeIdx + 1) % route.length : routeIdx;
    } else {
      npc.patrolIdx = (routeIdx + 1) % route.length;
    }
  }

  const withProximity = recomputeProximities(nextNpcs, state.partyNode, data, adjCache);
  const combinedLog = [...state.log, ...newLogs].slice(-MAX_LOG_ENTRIES);

  return {
    ...state,
    tick: nextTick,
    lastNoiseNode: nextNoiseNode,
    noiseAge: nextNoiseAge,
    npcs: withProximity,
    log: combinedLog,
  };
}

/** Sorts NPCs for tactical display: INTERCEPT -> ADJACENT -> hop distance -> DEAD at bottom. */
export function sortNpcsForDisplay(npcs: readonly NpcRuntime[]): NpcRuntime[] {
  const rank = (badge: ProximityBadge): number => {
    switch (badge) {
      case 'INTERCEPT':
        return 0;
      case 'ADJACENT':
        return 1;
      case 'NEAR':
        return 2;
      case 'FAR':
        return 3;
      case 'DEAD':
        return 4;
    }
  };

  return [...npcs].sort((a, b) => {
    const rA = rank(a.proximity);
    const rB = rank(b.proximity);
    if (rA !== rB) return rA - rB;
    const dA = a.distanceToParty ?? Number.POSITIVE_INFINITY;
    const dB = b.distanceToParty ?? Number.POSITIVE_INFINITY;
    if (dA !== dB) return dA - dB;
    return a.name.localeCompare(b.name);
  });
}
