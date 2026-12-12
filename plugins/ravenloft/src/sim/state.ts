import type { PluginRuntime } from '@ttrpgapp/shared/plugin-client';
import { recomputeProximities, stepSimulation } from './ai.js';
import { RAVENLOFT_DATA } from './ravenloftData.js';
import type {
  AlertLevel,
  HpState,
  LogEntry,
  NpcRuntime,
  RavenloftData,
  SimState,
  ZoneBinding,
  ZoneId,
} from './types.js';

export const RAVENLOFT_PLUGIN_ID = 'ravenloft';
export const RAVENLOFT_SESSION_KEY = 'session';
export const RAVENLOFT_STATE_VERSION = 1;
export const MAX_UNDO_STEPS = 15;

export function createEmptyZoneBindings(): Record<ZoneId, ZoneBinding> {
  return {
    courtyard: {},
    main_floor: {},
    spires: {},
    dungeons: {},
    crypts: {},
    combat: {},
  };
}

/** Creates a fresh campaign tracker state anchored at K1 with seeded NPCs. */
export function createInitialState(data: RavenloftData = RAVENLOFT_DATA): SimState {
  const initialNpcs: NpcRuntime[] = data.npcs.map((seed) => ({
    ...seed,
    capabilities: [...seed.capabilities],
    patrolRoute: [...seed.patrolRoute],
    guard: seed.guard ? { ...seed.guard } : null,
    state: seed.guard ? 'GUARD' : 'PATROL',
    hpState: 'full',
    cooldownTicks: 0,
    patrolIdx: 0,
    pinned: false,
    guardReleased: false,
    investigateHold: 0,
    investigateTarget: null,
    proximity: 'FAR',
    distanceToParty: null,
  }));

  const npcs = recomputeProximities(initialNpcs, 'K1', data);

  return {
    version: RAVENLOFT_STATE_VERSION,
    tick: 0,
    partyNode: 'K1',
    partyDwellTicks: 0,
    alertLevel: 0,
    lastNoiseNode: null,
    noiseAge: 0,
    inCombat: false,
    autoTickOnMove: true,
    dryRunHa: false,
    npcs,
    roomNotesOverrides: {},
    zoneBindings: createEmptyZoneBindings(),
    log: [{ id: 'init', tick: 0, text: 'Party arrived at Front Courtyard Gates (K1).' }],
  };
}

export function appendLog(state: SimState, text: string): SimState {
  const entry: LogEntry = {
    id: `${state.tick}-${Date.now()}-${state.log.length}`,
    tick: state.tick,
    text,
  };
  return { ...state, log: [...state.log, entry].slice(-50) };
}

export function cloneState(state: SimState): SimState {
  return JSON.parse(JSON.stringify(state)) as SimState;
}

export function pushUndo(stack: readonly SimState[], snapshot: SimState): SimState[] {
  const next = [...stack, cloneState(snapshot)];
  return next.length > MAX_UNDO_STEPS ? next.slice(next.length - MAX_UNDO_STEPS) : next;
}

export function popUndo(
  stack: readonly SimState[],
): { previous: SimState | null; stack: SimState[] } {
  if (stack.length === 0) return { previous: null, stack: [] };
  const previous = stack[stack.length - 1]!;
  return { previous, stack: stack.slice(0, -1) };
}

export function moveParty(
  state: SimState,
  targetNode: string,
  data: RavenloftData = RAVENLOFT_DATA,
): SimState {
  if (!data.nodes[targetNode]) return state;
  let next: SimState = {
    ...state,
    partyNode: targetNode,
    partyDwellTicks: 0,
    npcs: recomputeProximities(state.npcs, targetNode, data),
  };
  next = appendLog(next, `Party moved to ${targetNode} (${data.nodes[targetNode]!.name}).`);
  if (next.autoTickOnMove) {
    next = stepSimulation(next, data);
  }
  return next;
}

export function stayAndSearch(
  state: SimState,
  data: RavenloftData = RAVENLOFT_DATA,
): SimState {
  const pre: SimState = {
    ...state,
    partyDwellTicks: state.partyDwellTicks + 1,
  };
  return stepSimulation(pre, data);
}

export function quickJumpParty(
  state: SimState,
  targetNode: string,
  data: RavenloftData = RAVENLOFT_DATA,
): SimState {
  if (!data.nodes[targetNode]) return state;
  const next: SimState = {
    ...state,
    partyNode: targetNode,
    partyDwellTicks: 0,
    npcs: recomputeProximities(state.npcs, targetNode, data),
  };
  return appendLog(next, `DM quick-jumped party to ${targetNode} (no tick).`);
}

export function triggerLoudNoise(
  state: SimState,
  data: RavenloftData = RAVENLOFT_DATA,
): SimState {
  const next: SimState = {
    ...state,
    lastNoiseNode: state.partyNode,
    noiseAge: 0,
  };
  return appendLog(
    next,
    `Loud noise triggered in ${state.partyNode} (${data.nodes[state.partyNode]?.name ?? ''}).`,
  );
}

export function setAlertLevel(state: SimState, level: AlertLevel): SimState {
  if (state.alertLevel === level) return state;
  const next = { ...state, alertLevel: level };
  return appendLog(next, `Castle alert set to ${level}.`);
}

export function toggleCombat(state: SimState): SimState {
  const next = { ...state, inCombat: !state.inCombat };
  return appendLog(next, next.inCombat ? 'Combat started.' : 'Combat ended.');
}

export function setAutoTickOnMove(state: SimState, enabled: boolean): SimState {
  return { ...state, autoTickOnMove: enabled };
}

export function setDryRunHa(state: SimState, enabled: boolean): SimState {
  return { ...state, dryRunHa: enabled };
}

function updateNpc(
  state: SimState,
  npcId: string,
  updater: (npc: NpcRuntime) => NpcRuntime,
  data: RavenloftData,
): SimState {
  const npcs = state.npcs.map((n) => (n.id === npcId ? updater(n) : n));
  return {
    ...state,
    npcs: recomputeProximities(npcs, state.partyNode, data),
  };
}

export function hitAndRunNpc(
  state: SimState,
  npcId: string,
  data: RavenloftData = RAVENLOFT_DATA,
): SimState {
  const target = state.npcs.find((n) => n.id === npcId);
  if (!target) return state;
  const cd = data.config.defaultCooldownTicks;
  const next = updateNpc(
    state,
    npcId,
    (n) => ({
      ...n,
      cooldownTicks: cd,
      state: n.state === 'LAST_STAND' ? 'LAST_STAND' : 'RETREAT',
    }),
    data,
  );
  return appendLog(next, `${target.name} triggered Hit & Run (cooldown ${cd}).`);
}

export function setNpcHpState(
  state: SimState,
  npcId: string,
  hpState: HpState,
  data: RavenloftData = RAVENLOFT_DATA,
): SimState {
  const target = state.npcs.find((n) => n.id === npcId);
  if (!target) return state;
  const next = updateNpc(
    state,
    npcId,
    (n) => ({
      ...n,
      hpState,
      cooldownTicks: hpState === 'full' ? 0 : n.cooldownTicks,
    }),
    data,
  );
  return appendLog(next, `${target.name} HP marked ${hpState}.`);
}

export function toggleNpcGuardHere(
  state: SimState,
  npcId: string,
  data: RavenloftData = RAVENLOFT_DATA,
): SimState {
  const target = state.npcs.find((n) => n.id === npcId);
  if (!target) return state;
  const enable = target.guard === null;
  const next = updateNpc(
    state,
    npcId,
    (n) =>
      enable
        ? {
            ...n,
            guard: { anchor: n.node, radius: 1, breakOnEndgame: false },
            guardReleased: false,
            state: n.state === 'LAST_STAND' ? 'LAST_STAND' : 'GUARD',
          }
        : {
            ...n,
            guard: null,
            guardReleased: false,
            state: n.state === 'GUARD' ? (state.alertLevel >= 2 ? 'AMBUSH' : 'PATROL') : n.state,
          },
    data,
  );
  return appendLog(
    next,
    enable ? `${target.name} now guards ${target.node} (r=1).` : `${target.name} guard tether cleared.`,
  );
}

export function cycleNpcGuardRadius(
  state: SimState,
  npcId: string,
  data: RavenloftData = RAVENLOFT_DATA,
): SimState {
  const target = state.npcs.find((n) => n.id === npcId);
  if (!target || !target.guard) return state;
  const nextRadius = (target.guard.radius + 1) % 3;
  return updateNpc(
    state,
    npcId,
    (n) => (n.guard ? { ...n, guard: { ...n.guard, radius: nextRadius } } : n),
    data,
  );
}

export function toggleNpcPin(
  state: SimState,
  npcId: string,
  data: RavenloftData = RAVENLOFT_DATA,
): SimState {
  const target = state.npcs.find((n) => n.id === npcId);
  if (!target) return state;
  const next = updateNpc(state, npcId, (n) => ({ ...n, pinned: !n.pinned }), data);
  return appendLog(next, `${target.name} ${!target.pinned ? 'pinned' : 'unpinned'}.`);
}

export function moveNpcManual(
  state: SimState,
  npcId: string,
  targetNode: string,
  data: RavenloftData = RAVENLOFT_DATA,
): SimState {
  if (!data.nodes[targetNode]) return state;
  const target = state.npcs.find((n) => n.id === npcId);
  if (!target) return state;
  const next = updateNpc(
    state,
    npcId,
    (n) => ({
      ...n,
      node: targetNode,
      // Manual DM relocation explicitly clears LAST_STAND / transient investigation state.
      state: n.state === 'LAST_STAND' ? (state.alertLevel >= 2 ? 'AMBUSH' : 'PATROL') : n.state,
      investigateHold: 0,
      investigateTarget: null,
    }),
    data,
  );
  return appendLog(next, `DM moved ${target.name} to ${targetNode}.`);
}

export function setRoomNoteOverride(state: SimState, roomId: string, note: string): SimState {
  const nextOverrides = { ...state.roomNotesOverrides };
  if (note.trim() === '') {
    delete nextOverrides[roomId];
  } else {
    nextOverrides[roomId] = note;
  }
  return { ...state, roomNotesOverrides: nextOverrides };
}

export function setZoneBinding(
  state: SimState,
  zone: ZoneId,
  binding: ZoneBinding,
): SimState {
  return {
    ...state,
    zoneBindings: {
      ...state.zoneBindings,
      [zone]: binding,
    },
  };
}

/** Migrates and normalizes persisted JSON state onto seeded defaults safely. */
export function migrateSimState(
  raw: unknown,
  data: RavenloftData = RAVENLOFT_DATA,
): SimState {
  const base = createInitialState(data);
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Record<string, unknown>;

  const partyNode =
    typeof obj['partyNode'] === 'string' && data.nodes[obj['partyNode']]
      ? obj['partyNode']
      : base.partyNode;

  const alertRaw = obj['alertLevel'];
  const alertLevel: AlertLevel =
    alertRaw === 0 || alertRaw === 1 || alertRaw === 2 || alertRaw === 3 ? alertRaw : 0;

  const rawNpcs = Array.isArray(obj['npcs']) ? (obj['npcs'] as Record<string, unknown>[]) : [];
  const rawById = new Map<string, Record<string, unknown>>();
  for (const r of rawNpcs) {
    if (r && typeof r === 'object' && typeof r['id'] === 'string') {
      rawById.set(r['id'], r);
    }
  }

  const npcs: NpcRuntime[] = base.npcs.map((seedNpc) => {
    const saved = rawById.get(seedNpc.id);
    if (!saved) return seedNpc;

    const node =
      typeof saved['node'] === 'string' && data.nodes[saved['node']] ? saved['node'] : seedNpc.node;

    const savedGuard =
      saved['guard'] && typeof saved['guard'] === 'object'
        ? (saved['guard'] as Record<string, unknown>)
        : null;
    const guard =
      saved['guard'] === null
        ? null
        : savedGuard &&
            typeof savedGuard['anchor'] === 'string' &&
            data.nodes[savedGuard['anchor']] &&
            typeof savedGuard['radius'] === 'number' &&
            Number.isInteger(savedGuard['radius']) &&
            savedGuard['radius'] >= 0
          ? {
              anchor: savedGuard['anchor'],
              radius: savedGuard['radius'],
              breakOnEndgame: Boolean(savedGuard['breakOnEndgame']),
            }
          : seedNpc.guard;

    const hpRaw = saved['hpState'];
    const hpState: HpState =
      hpRaw === 'full' || hpRaw === 'bloodied' || hpRaw === 'retreated' || hpRaw === 'dead'
        ? hpRaw
        : 'full';

    const stateRaw = saved['state'];
    const npcState: NpcRuntime['state'] =
      stateRaw === 'PATROL' ||
      stateRaw === 'INVESTIGATE' ||
      stateRaw === 'FLANK' ||
      stateRaw === 'AMBUSH' ||
      stateRaw === 'RETREAT' ||
      stateRaw === 'REGEN' ||
      stateRaw === 'GUARD' ||
      stateRaw === 'LAST_STAND'
        ? stateRaw
        : seedNpc.state;

    return {
      ...seedNpc,
      node,
      guard,
      state: npcState,
      hpState,
      cooldownTicks:
        typeof saved['cooldownTicks'] === 'number' && saved['cooldownTicks'] >= 0
          ? Math.floor(saved['cooldownTicks'])
          : 0,
      patrolIdx:
        typeof saved['patrolIdx'] === 'number' && saved['patrolIdx'] >= 0
          ? Math.floor(saved['patrolIdx'])
          : 0,
      pinned: Boolean(saved['pinned']),
      guardReleased: Boolean(saved['guardReleased']),
      investigateHold:
        typeof saved['investigateHold'] === 'number' && saved['investigateHold'] >= 0
          ? Math.floor(saved['investigateHold'])
          : 0,
      investigateTarget:
        typeof saved['investigateTarget'] === 'string' && data.nodes[saved['investigateTarget']]
          ? saved['investigateTarget']
          : null,
    };
  });

  const roomNotesOverrides: Record<string, string> = {};
  if (obj['roomNotesOverrides'] && typeof obj['roomNotesOverrides'] === 'object') {
    for (const [k, v] of Object.entries(obj['roomNotesOverrides'] as Record<string, unknown>)) {
      if (data.nodes[k] && typeof v === 'string') roomNotesOverrides[k] = v;
    }
  }

  const zoneBindings = createEmptyZoneBindings();
  if (obj['zoneBindings'] && typeof obj['zoneBindings'] === 'object') {
    for (const zone of data.zones) {
      const zb = (obj['zoneBindings'] as Record<string, unknown>)[zone];
      if (zb && typeof zb === 'object') {
        const b = zb as Record<string, unknown>;
        zoneBindings[zone] = {
          sceneId: typeof b['sceneId'] === 'string' ? b['sceneId'] : null,
          haCueId: typeof b['haCueId'] === 'string' ? b['haCueId'] : null,
        };
      }
    }
  }

  const lastNoiseNode =
    typeof obj['lastNoiseNode'] === 'string' && data.nodes[obj['lastNoiseNode']]
      ? obj['lastNoiseNode']
      : null;

  const log = Array.isArray(obj['log'])
    ? (obj['log'] as unknown[])
        .filter(
          (e): e is LogEntry =>
            !!e &&
            typeof e === 'object' &&
            typeof (e as LogEntry).id === 'string' &&
            typeof (e as LogEntry).tick === 'number' &&
            typeof (e as LogEntry).text === 'string',
        )
        .slice(-50)
    : base.log;

  return {
    version: RAVENLOFT_STATE_VERSION,
    tick: typeof obj['tick'] === 'number' && obj['tick'] >= 0 ? Math.floor(obj['tick']) : 0,
    partyNode,
    partyDwellTicks:
      typeof obj['partyDwellTicks'] === 'number' && obj['partyDwellTicks'] >= 0
        ? Math.floor(obj['partyDwellTicks'])
        : 0,
    alertLevel,
    lastNoiseNode,
    noiseAge:
      lastNoiseNode && typeof obj['noiseAge'] === 'number' && obj['noiseAge'] >= 0
        ? Math.floor(obj['noiseAge'])
        : 0,
    inCombat: Boolean(obj['inCombat']),
    autoTickOnMove:
      typeof obj['autoTickOnMove'] === 'boolean' ? obj['autoTickOnMove'] : true,
    dryRunHa: Boolean(obj['dryRunHa']),
    npcs: recomputeProximities(npcs, partyNode, data),
    roomNotesOverrides,
    zoneBindings,
    log,
  };
}

export function exportSessionJson(state: SimState): string {
  return JSON.stringify(state, null, 2);
}

export function importSessionJson(
  jsonText: string,
  data: RavenloftData = RAVENLOFT_DATA,
): SimState {
  const parsed = JSON.parse(jsonText) as unknown;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Invalid session JSON');
  }
  return migrateSimState(parsed, data);
}

export async function loadSession(
  runtime: Pick<PluginRuntime, 'kvGet'>,
  data: RavenloftData = RAVENLOFT_DATA,
): Promise<SimState> {
  const raw = await runtime.kvGet(RAVENLOFT_PLUGIN_ID, RAVENLOFT_SESSION_KEY);
  if (!raw) return createInitialState(data);
  try {
    return migrateSimState(JSON.parse(raw), data);
  } catch {
    return createInitialState(data);
  }
}

export async function saveSession(
  runtime: Pick<PluginRuntime, 'kvSet'>,
  state: SimState,
): Promise<void> {
  await runtime.kvSet(RAVENLOFT_PLUGIN_ID, RAVENLOFT_SESSION_KEY, JSON.stringify(state));
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('ttrpg-local-changed'));
  }
}
