import type { EdgeType, GraphEdge, RavenloftData, RoomNode } from './types.js';

export interface AdjacencyEdge {
  to: string;
  type: EdgeType;
  edge: GraphEdge;
}

export type AdjacencyMap = Map<string, AdjacencyEdge[]>;

export interface ShortestPathOptions {
  preferTypes?: EdgeType[];
  allowedNodes?: ReadonlySet<string> | null;
}

/**
 * Validates room nodes, graph edges, zones, and NPC references.
 * Throws an Error listing every violation so data bugs fail loudly in tests and surface in UI.
 */
export function validateGraph(data: RavenloftData): void {
  const errors: string[] = [];
  const zoneSet = new Set<string>(data.zones);
  const nodeIds = new Set<string>(Object.keys(data.nodes));

  for (const [key, node] of Object.entries(data.nodes)) {
    if (key !== node.id) {
      errors.push(`Node key "${key}" does not match node.id "${node.id}"`);
    }
    if (!zoneSet.has(node.zone)) {
      errors.push(`Node "${key}" has unknown zone "${node.zone}"`);
    }
  }

  for (let i = 0; i < data.edges.length; i++) {
    const edge = data.edges[i]!;
    if (!nodeIds.has(edge.from)) {
      errors.push(`Edge[${i}] has unknown from endpoint "${edge.from}"`);
    }
    if (!nodeIds.has(edge.to)) {
      errors.push(`Edge[${i}] has unknown to endpoint "${edge.to}"`);
    }
    if (edge.from === edge.to) {
      errors.push(`Edge[${i}] is a self-loop on "${edge.from}"`);
    }
  }

  for (const npc of data.npcs) {
    if (!nodeIds.has(npc.node)) {
      errors.push(`NPC "${npc.id}" has unknown node "${npc.node}"`);
    }
    if (!nodeIds.has(npc.homeNode)) {
      errors.push(`NPC "${npc.id}" has unknown homeNode "${npc.homeNode}"`);
    }
    if (npc.lastStandNode !== null && !nodeIds.has(npc.lastStandNode)) {
      errors.push(`NPC "${npc.id}" has unknown lastStandNode "${npc.lastStandNode}"`);
    }
    if (!Number.isInteger(npc.speed) || npc.speed < 1) {
      errors.push(`NPC "${npc.id}" speed must be a positive integer (got ${npc.speed})`);
    }
    for (let i = 0; i < npc.patrolRoute.length; i++) {
      const wp = npc.patrolRoute[i]!;
      if (!nodeIds.has(wp)) {
        errors.push(`NPC "${npc.id}" patrolRoute[${i}] has unknown node "${wp}"`);
      }
    }
    if (npc.guard !== null) {
      if (!nodeIds.has(npc.guard.anchor)) {
        errors.push(`NPC "${npc.id}" guard.anchor "${npc.guard.anchor}" does not exist`);
      }
      if (!Number.isInteger(npc.guard.radius) || npc.guard.radius < 0) {
        errors.push(
          `NPC "${npc.id}" guard.radius must be a non-negative integer (got ${npc.guard.radius})`,
        );
      }
    }
  }

  if (errors.length > 0) {
    throw new Error(`Invalid Ravenloft graph:\n- ${errors.join('\n- ')}`);
  }
}

/** Builds a directed adjacency map filtered by `allowedTypes`, expanding bidirectional edges. */
export function buildAdjacency(
  nodes: Record<string, RoomNode>,
  edges: readonly GraphEdge[],
  allowedTypes: readonly EdgeType[] | ReadonlySet<EdgeType>,
): AdjacencyMap {
  const allowed = allowedTypes instanceof Set ? allowedTypes : new Set(allowedTypes);
  const adj: AdjacencyMap = new Map();
  for (const id of Object.keys(nodes)) {
    adj.set(id, []);
  }

  for (const edge of edges) {
    if (!allowed.has(edge.type)) continue;
    if (!nodes[edge.from] || !nodes[edge.to]) continue;
    adj.get(edge.from)!.push({ to: edge.to, type: edge.type, edge });
    if (edge.bidirectional) {
      adj.get(edge.to)!.push({ to: edge.from, type: edge.type, edge });
    }
  }

  return adj;
}

/** Computes unweighted shortest-path hop distances from `startNode` over `adj`. */
export function bfsDistances(adj: AdjacencyMap, startNode: string): Map<string, number> {
  const dist = new Map<string, number>();
  if (!adj.has(startNode)) return dist;

  dist.set(startNode, 0);
  const queue: string[] = [startNode];
  let head = 0;

  while (head < queue.length) {
    const curr = queue[head++]!;
    const d = dist.get(curr)!;
    const neighbors = adj.get(curr);
    if (!neighbors) continue;
    for (const edge of neighbors) {
      if (dist.has(edge.to)) continue;
      dist.set(edge.to, d + 1);
      queue.push(edge.to);
    }
  }

  return dist;
}

/**
 * Unweighted BFS shortest path from `startNode` to `targetNode`.
 * Sorts neighbors so `preferTypes` edges are explored first and optionally restricts
 * traversal to `allowedNodes`. Returns `[startNode, ..., targetNode]` or `null`.
 */
export function shortestPath(
  adj: AdjacencyMap,
  startNode: string,
  targetNode: string,
  options: ShortestPathOptions = {},
): string[] | null {
  const { preferTypes = [], allowedNodes = null } = options;

  if (!adj.has(startNode) || !adj.has(targetNode)) return null;
  if (allowedNodes && (!allowedNodes.has(startNode) || !allowedNodes.has(targetNode))) {
    return null;
  }
  if (startNode === targetNode) return [startNode];

  const prefRank = new Map<EdgeType, number>();
  for (let i = 0; i < preferTypes.length; i++) {
    prefRank.set(preferTypes[i]!, i);
  }
  const fallbackRank = preferTypes.length;

  const visited = new Set<string>([startNode]);
  const parent = new Map<string, string>();
  const queue: string[] = [startNode];
  let head = 0;

  while (head < queue.length) {
    const curr = queue[head++]!;
    const rawNeighbors = adj.get(curr);
    if (!rawNeighbors || rawNeighbors.length === 0) continue;

    const neighbors =
      preferTypes.length > 0
        ? [...rawNeighbors].sort(
            (a, b) =>
              (prefRank.get(a.type) ?? fallbackRank) - (prefRank.get(b.type) ?? fallbackRank),
          )
        : rawNeighbors;

    for (const next of neighbors) {
      if (allowedNodes && !allowedNodes.has(next.to)) continue;
      if (visited.has(next.to)) continue;
      visited.add(next.to);
      parent.set(next.to, curr);

      if (next.to === targetNode) {
        const path: string[] = [targetNode];
        let step = targetNode;
        while (step !== startNode) {
          const prev = parent.get(step);
          if (!prev) return null;
          path.push(prev);
          step = prev;
        }
        path.reverse();
        return path;
      }

      queue.push(next.to);
    }
  }

  return null;
}
