export type ZoneId =
  | 'courtyard'
  | 'main_floor'
  | 'spires'
  | 'dungeons'
  | 'crypts'
  | 'combat';

export type RoomZoneId = Exclude<ZoneId, 'combat'>;

export type EdgeType = 'normal' | 'stairs' | 'locked' | 'secret' | 'phase';

export type NpcState =
  | 'PATROL'
  | 'INVESTIGATE'
  | 'FLANK'
  | 'AMBUSH'
  | 'RETREAT'
  | 'REGEN'
  | 'GUARD'
  | 'LAST_STAND';

export type HpState = 'full' | 'bloodied' | 'retreated' | 'dead';

export type ProximityBadge = 'INTERCEPT' | 'ADJACENT' | 'NEAR' | 'FAR' | 'DEAD';

export type AlertLevel = 0 | 1 | 2 | 3;

export interface GuardConfig {
  anchor: string;
  radius: number;
  breakOnEndgame: boolean;
}

export interface RoomNode {
  id: string;
  name: string;
  zone: RoomZoneId;
  floor: string;
  description: string;
  isFinale?: boolean;
}

export interface GraphEdge {
  from: string;
  to: string;
  type: EdgeType;
  bidirectional: boolean;
  label?: string;
}

export interface NpcSeed {
  id: string;
  name: string;
  title: string;
  node: string;
  homeNode: string;
  lastStandNode: string | null;
  speed: number;
  capabilities: EdgeType[];
  patrolRoute: string[];
  guard: GuardConfig | null;
}

export interface NpcRuntime extends NpcSeed {
  state: NpcState;
  hpState: HpState;
  cooldownTicks: number;
  patrolIdx: number;
  pinned: boolean;
  guardReleased: boolean;
  investigateHold: number;
  investigateTarget: string | null;
  proximity: ProximityBadge;
  distanceToParty: number | null;
}

export interface SimConfig {
  noiseDecayTicks: number;
  defaultCooldownTicks: number;
}

export interface RavenloftData {
  config: SimConfig;
  zones: readonly ZoneId[];
  nodes: Record<string, RoomNode>;
  edges: GraphEdge[];
  npcs: NpcSeed[];
}

export interface ZoneBinding {
  sceneId?: string | null;
  haCueId?: string | null;
}

export interface LogEntry {
  id: string;
  tick: number;
  text: string;
}

export interface SimState {
  version: number;
  tick: number;
  partyNode: string;
  partyDwellTicks: number;
  alertLevel: AlertLevel;
  lastNoiseNode: string | null;
  noiseAge: number;
  inCombat: boolean;
  autoTickOnMove: boolean;
  dryRunHa: boolean;
  npcs: NpcRuntime[];
  roomNotesOverrides: Record<string, string>;
  zoneBindings: Record<ZoneId, ZoneBinding>;
  log: LogEntry[];
}
