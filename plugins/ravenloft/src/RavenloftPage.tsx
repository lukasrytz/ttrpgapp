import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ALL_CUES, findCueByEntityId, type Scene } from '@ttrpgapp/shared';
import { getPluginRuntime } from '@ttrpgapp/shared/plugin-client';
import CastleMap from './CastleMap';
import './ravenloft.css';
import {
  RAVENLOFT_DATA,
  createInitialState,
  cycleNpcGuardRadius,
  exportSessionJson,
  hitAndRunNpc,
  importSessionJson,
  loadSession,
  moveNpcManual,
  moveParty,
  popUndo,
  pushUndo,
  quickJumpParty,
  saveSession,
  setAlertLevel,
  setAutoTickOnMove,
  setDryRunHa,
  setNpcHpState,
  setRoomNoteOverride,
  setZoneBinding,
  sortNpcsForDisplay,
  stayAndSearch,
  stepSimulation,
  toggleCombat,
  toggleNpcGuardHere,
  toggleNpcPin,
  triggerLoudNoise,
  validateGraph,
  type AlertLevel,
  type EdgeType,
  type GraphEdge,
  type SimState,
  type ZoneId,
} from './sim';

const ZONE_LABELS: Record<ZoneId, string> = {
  courtyard: 'Courtyard',
  main_floor: 'Main Floor',
  spires: 'Upper Floors & Spires',
  dungeons: 'Larders & Dungeons',
  crypts: 'Catacombs & Crypts',
  combat: 'Combat Override',
};

const EDGE_BADGE_LABELS: Record<EdgeType, string> = {
  normal: 'Normal',
  stairs: 'Stairs',
  locked: 'Locked',
  secret: 'Secret',
  phase: 'Phase',
};

function emitToast(message: string, icon = '🦇'): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent('ttrpg-toast', {
      detail: {
        id: `rl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        message,
        icon,
      },
    }),
  );
}

function getEdgeExits(nodeId: string): {
  partyExits: { to: string; type: EdgeType; edge: GraphEdge }[];
  phaseExits: { to: string; label?: string }[];
} {
  const partyExits: { to: string; type: EdgeType; edge: GraphEdge }[] = [];
  const phaseExits: { to: string; label?: string }[] = [];
  const seenParty = new Set<string>();
  const seenPhase = new Set<string>();

  for (const edge of RAVENLOFT_DATA.edges) {
    let dest: string | null = null;
    if (edge.from === nodeId) dest = edge.to;
    else if (edge.bidirectional && edge.to === nodeId) dest = edge.from;
    if (!dest) continue;

    if (edge.type === 'phase') {
      if (!seenPhase.has(dest)) {
        seenPhase.add(dest);
        phaseExits.push({ to: dest, label: edge.label });
      }
    } else {
      const key = `${dest}:${edge.type}`;
      if (!seenParty.has(key)) {
        seenParty.add(key);
        partyExits.push({ to: dest, type: edge.type, edge });
      }
    }
  }

  return { partyExits, phaseExits };
}

export default function RavenloftPage() {
  const graphError = useMemo(() => {
    try {
      validateGraph(RAVENLOFT_DATA);
      return null;
    } catch (e) {
      return e instanceof Error ? e.message : String(e);
    }
  }, []);

  const [state, setState] = useState<SimState>(() => createInitialState(RAVENLOFT_DATA));
  const stateRef = useRef(state);
  stateRef.current = state;
  const [hydrated, setHydrated] = useState(false);
  const [undoStack, setUndoStack] = useState<SimState[]>([]);
  const [scenes, setScenes] = useState<Scene[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [logExpanded, setLogExpanded] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [importText, setImportText] = useState('');
  const lastAppliedZoneRef = useRef<ZoneId | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const sortedRooms = useMemo(
    () => Object.values(RAVENLOFT_DATA.nodes).sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true })),
    [],
  );

  const sortedCues = useMemo(() => {
    const rank = (sys: string) => (sys === 'dnd5e' ? 0 : sys === 'cthulhu' ? 1 : 2);
    return [...ALL_CUES].sort((a, b) => rank(a.system) - rank(b.system) || a.label.localeCompare(b.label));
  }, []);

  const refreshScenes = useCallback(async () => {
    try {
      const loaded = await getPluginRuntime().listScenes();
      setScenes(loaded);
    } catch {
      setScenes([]);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const rt = getPluginRuntime();
    const loadAll = async () => {
      const [loadedState] = await Promise.all([loadSession(rt, RAVENLOFT_DATA), refreshScenes()]);
      if (!cancelled) {
        stateRef.current = loadedState;
        setState(loadedState);
        setHydrated(true);
      }
    };
    void loadAll();

    const onSyncUpdated = () => {
      void Promise.all([loadSession(rt, RAVENLOFT_DATA), refreshScenes()]).then(([nextState]) => {
        if (!cancelled) {
          stateRef.current = nextState;
          setState(nextState);
        }
      });
    };
    window.addEventListener('ttrpg-sync-updated', onSyncUpdated);
    return () => {
      cancelled = true;
      window.removeEventListener('ttrpg-sync-updated', onSyncUpdated);
    };
  }, [refreshScenes]);

  useEffect(() => {
    if (!modalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setModalOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modalOpen]);

  const commitState = useCallback((next: SimState, pushHistory = true) => {
    const prev = stateRef.current;
    stateRef.current = next;
    setState(next);
    if (pushHistory) {
      setUndoStack((s) => pushUndo(s, prev));
    }
    void saveSession(getPluginRuntime(), next);
  }, []);

  const applyMutation = useCallback(
    (reducer: (prev: SimState) => SimState, pushHistory = true) => {
      const prev = stateRef.current;
      const next = reducer(prev);
      if (next === prev) return;
      stateRef.current = next;
      setState(next);
      if (pushHistory) {
        setUndoStack((s) => pushUndo(s, prev));
      }
      void saveSession(getPluginRuntime(), next);
    },
    [],
  );

  const handleUndo = useCallback(() => {
    const { previous, stack } = popUndo(undoStack);
    if (!previous) return;
    setUndoStack(stack);
    stateRef.current = previous;
    setState(previous);
    void saveSession(getPluginRuntime(), previous);
    emitToast(`Undid to Tick #${previous.tick}`, '↩️');
  }, [undoStack]);

  const effectiveZone: ZoneId = state.inCombat
    ? 'combat'
    : (RAVENLOFT_DATA.nodes[state.partyNode]?.zone ?? 'courtyard');

  const applyAtmosphere = useCallback(
    async (zone: ZoneId, snapshot: SimState, explicitResync = false) => {
      const binding = snapshot.zoneBindings[zone];
      if (!binding || (!binding.sceneId && !binding.haCueId)) {
        if (explicitResync) {
          emitToast(`No atmosphere bound to ${ZONE_LABELS[zone]}`, '🎭');
        }
        return;
      }

      const rt = getPluginRuntime();
      let sceneList = scenes;
      if (sceneList.length === 0) {
        try {
          sceneList = await rt.listScenes();
          setScenes(sceneList);
        } catch {
          sceneList = [];
        }
      }

      let sceneHasHa = false;
      if (binding.sceneId) {
        const foundScene = sceneList.find((s) => s.id === binding.sceneId);
        sceneHasHa = Boolean(foundScene?.haScene);
        try {
          await rt.activateScene(binding.sceneId, { skipHa: snapshot.dryRunHa });
        } catch (err) {
          emitToast(`Scene activation failed: ${err instanceof Error ? err.message : String(err)}`, '⚠️');
        }
      }

      if (binding.haCueId && (!binding.sceneId || !sceneHasHa)) {
        const cue = findCueByEntityId(binding.haCueId);
        if (cue) {
          if (snapshot.dryRunHa) {
            emitToast(`[Dry-Run HA] ${cue.label}`, '💡');
          } else if (rt.triggerHaScene) {
            try {
              await rt.triggerHaScene(cue.entity_id, cue.transition_s, cue.fx ?? undefined);
            } catch (err) {
              emitToast(`Lighting failed: ${err instanceof Error ? err.message : String(err)}`, '⚠️');
            }
          }
        }
      }

      if (explicitResync) {
        emitToast(`Atmosphere synced for ${ZONE_LABELS[zone]}`, '🎭');
      }
    },
    [scenes],
  );

  useEffect(() => {
    if (!hydrated || graphError) return;
    if (lastAppliedZoneRef.current === effectiveZone) return;
    lastAppliedZoneRef.current = effectiveZone;
    void applyAtmosphere(effectiveZone, state, false);
  }, [effectiveZone, hydrated, graphError, state, applyAtmosphere]);

  const currentRoom = RAVENLOFT_DATA.nodes[state.partyNode] ?? sortedRooms[0]!;
  const { partyExits, phaseExits } = useMemo(
    () => getEdgeExits(currentRoom.id),
    [currentRoom.id],
  );
  const displayNpcs = useMemo(() => sortNpcsForDisplay(state.npcs), [state.npcs]);
  const noteValue =
    state.roomNotesOverrides[currentRoom.id] ?? currentRoom.description;

  const handleExportDownload = () => {
    const json = exportSessionJson(state);
    setImportText(json);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ravenloft-tick-${state.tick}.json`;
    a.click();
    URL.revokeObjectURL(url);
    emitToast('Session JSON exported', '📤');
  };

  const handleImportJson = (rawText: string) => {
    try {
      const imported = importSessionJson(rawText, RAVENLOFT_DATA);
      setUndoStack((s) => pushUndo(s, state));
      lastAppliedZoneRef.current = null;
      commitState(imported, false);
      setImportText('');
      setModalOpen(false);
      emitToast(`Imported session at Tick #${imported.tick}`, '📥');
    } catch (e) {
      emitToast(`Import failed: ${e instanceof Error ? e.message : String(e)}`, '⚠️');
    }
  };

  return (
    <div className="page rl-page">
      {graphError && (
        <div className="rl-error-banner" role="alert">
          Graph validation error: {graphError}
        </div>
      )}

      {/* Top Tactical Bar */}
      <header className="rl-topbar">
        <div className="rl-title-group">
          <h1>Castle Ravenloft</h1>
          <span className="rl-tick-pill">Tick #{state.tick}</span>
          <span className="rl-badge ok" title="Ally traveling with the party">
            🗡️ Ezmerelda with party
          </span>
          {state.lastNoiseNode && (
            <span className="rl-noise-pill">
              🔊 Noise: {state.lastNoiseNode} ({state.noiseAge}/{RAVENLOFT_DATA.config.noiseDecayTicks})
            </span>
          )}
        </div>

        <div className="rl-topbar-controls">
          <button
            type="button"
            className="primary rl-btn"
            onClick={() => applyMutation((s) => stepSimulation(s, RAVENLOFT_DATA))}
          >
            +1 Tick
          </button>

          <button
            type="button"
            className="secondary rl-btn"
            disabled={undoStack.length === 0}
            onClick={handleUndo}
          >
            ↩ Undo ({undoStack.length})
          </button>

          <div className="rl-segmented" role="group" aria-label="Castle Alert Level">
            <span className="rl-seg-label">Alert</span>
            {([0, 1, 2, 3] as AlertLevel[]).map((lvl) => (
              <button
                key={lvl}
                type="button"
                className={`rl-seg-btn alert-${lvl} ${state.alertLevel === lvl ? 'active' : ''}`}
                onClick={() => applyMutation((s) => setAlertLevel(s, lvl))}
              >
                {lvl}
              </button>
            ))}
          </div>

          <button
            type="button"
            className="secondary rl-btn"
            onClick={() => applyMutation((s) => triggerLoudNoise(s, RAVENLOFT_DATA))}
            title="Emit noise at party room without advancing a tick"
          >
            🔊 Loud Noise
          </button>

          <button
            type="button"
            className={`rl-btn ${state.inCombat ? 'danger' : 'secondary'}`}
            onClick={() => applyMutation((s) => toggleCombat(s))}
          >
            ⚔️ {state.inCombat ? 'In Combat' : 'Combat'}
          </button>

          <button
            type="button"
            className="secondary rl-btn"
            onClick={() => {
              void refreshScenes();
              setConfirmReset(false);
              setModalOpen(true);
            }}
          >
            🎭 Atmosphere & Session
          </button>
        </div>
      </header>

      {/* Main 3-Zone Tablet Split */}
      <div className="rl-layout">
        {/* Left / Center Column: Interactive Map, Room Info & Party Movement */}
        <div className="rl-col">
          <CastleMap
            state={state}
            data={RAVENLOFT_DATA}
            onMoveParty={(to) => applyMutation((s) => moveParty(s, to, RAVENLOFT_DATA))}
            onQuickJump={(to) => applyMutation((s) => quickJumpParty(s, to, RAVENLOFT_DATA))}
          />

          <section className="rl-card">
            <div className="rl-room-header">
              <div>
                <div className="rl-room-title-row">
                  <span className="rl-room-id">{currentRoom.id}</span>
                  <h2 className="rl-room-name">{currentRoom.name}</h2>
                </div>
              </div>
              <div className="rl-badge-row">
                {currentRoom.floor.toLowerCase() !==
                  ZONE_LABELS[currentRoom.zone].toLowerCase() && (
                  <span className="rl-badge">{currentRoom.floor}</span>
                )}
                <span className="rl-badge accent">{ZONE_LABELS[currentRoom.zone]}</span>
                {state.inCombat && <span className="rl-badge danger">Combat Override</span>}
                {currentRoom.isFinale && (
                  <span className="rl-badge danger">Tarokka Finale</span>
                )}
              </div>
            </div>

            {phaseExits.length > 0 && (
              <div className="rl-phase-hint">
                <strong>👁️ DM Hint — Strahd Phase Exits:</strong>{' '}
                {phaseExits
                  .map((p) => `${p.to} (${RAVENLOFT_DATA.nodes[p.to]?.name ?? p.to})`)
                  .join(' · ')}
              </div>
            )}

            <label style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <span className="small muted">Room Notes (persisted)</span>
              <textarea
                className="rl-notes-input"
                value={noteValue}
                onChange={(e) =>
                  applyMutation((s) => setRoomNoteOverride(s, currentRoom.id, e.target.value), false)
                }
              />
            </label>
          </section>

          <section className="rl-card">
            <div className="rl-section-head">
              <h3>Move Party</h3>
              <label className="rl-toggle-label">
                <input
                  type="checkbox"
                  checked={state.autoTickOnMove}
                  onChange={(e) =>
                    applyMutation((s) => setAutoTickOnMove(s, e.target.checked), false)
                  }
                />
                <span>Auto-tick on move</span>
              </label>
            </div>

            <div className="rl-move-grid">
              {partyExits.map(({ to, type, edge }) => {
                const dest = RAVENLOFT_DATA.nodes[to];
                return (
                  <button
                    key={`${to}-${type}`}
                    type="button"
                    className="rl-move-btn"
                    onClick={() => applyMutation((s) => moveParty(s, to, RAVENLOFT_DATA))}
                    title={edge.label || dest?.name}
                  >
                    <div className="rl-move-btn-top">
                      <span>→ {to}</span>
                      <span className={`rl-edge-badge type-${type}`}>
                        {EDGE_BADGE_LABELS[type]}
                      </span>
                    </div>
                    <div className="rl-move-sub">{dest?.name ?? to}</div>
                  </button>
                );
              })}
            </div>

            <div className="rl-action-row" style={{ marginTop: '4px' }}>
              <button
                type="button"
                className="secondary rl-btn"
                onClick={() => applyMutation((s) => stayAndSearch(s, RAVENLOFT_DATA))}
              >
                🔍 Stay / Search (+1 Tick · Dwell {state.partyDwellTicks})
              </button>

              <select
                className="rl-select"
                aria-label="Quick Jump Party"
                value={state.partyNode}
                onChange={(e) => {
                  const dest = e.target.value;
                  if (dest && dest !== state.partyNode) {
                    applyMutation((s) => quickJumpParty(s, dest, RAVENLOFT_DATA));
                  }
                }}
              >
                {sortedRooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    Quick Jump: {r.id} — {r.name}
                  </option>
                ))}
              </select>
            </div>
          </section>
        </div>

        {/* Right Column: NPC Tactical Tracker & Tick Log */}
        <div className="rl-col">
          <div className="rl-npc-list">
            {displayNpcs.map((npc) => {
              const room = RAVENLOFT_DATA.nodes[npc.node];
              const guardBroken = Boolean(
                npc.guard && state.alertLevel === 3 && npc.guard.breakOnEndgame,
              );
              const proxClass = `prox-${npc.proximity}`;
              const proxBadgeClass =
                npc.proximity === 'INTERCEPT'
                  ? 'danger'
                  : npc.proximity === 'ADJACENT'
                    ? 'accent'
                    : '';

              return (
                <article key={npc.id} className={`rl-npc-card ${proxClass}`}>
                  <div className="rl-npc-head">
                    <div>
                      <div className="rl-npc-name">{npc.name}</div>
                      <div className="rl-npc-loc">
                        In <strong>{npc.node}</strong> · {room?.name ?? ''}
                        {npc.distanceToParty !== null && npc.hpState !== 'dead'
                          ? ` (${npc.distanceToParty} ${npc.distanceToParty === 1 ? 'hop' : 'hops'})`
                          : ''}
                      </div>
                    </div>

                    <div className="rl-badge-row">
                      <span className={`rl-badge ${proxBadgeClass}`}>{npc.proximity}</span>
                      <span className="rl-badge accent">{npc.state.replace('_', ' ')}</span>
                      {npc.guard && !guardBroken && (
                        <span className="rl-badge">
                          🛡️ GUARD {npc.guard.anchor} r={npc.guard.radius}
                        </span>
                      )}
                      {guardBroken && <span className="rl-badge danger">Unleashed (Alert 3)</span>}
                      {npc.cooldownTicks > 0 && (
                        <span className="rl-badge">⏱ CD {npc.cooldownTicks}</span>
                      )}
                      {npc.hpState !== 'full' && (
                        <span className="rl-badge danger">{npc.hpState}</span>
                      )}
                      {npc.pinned && <span className="rl-badge accent">📌 Pinned</span>}
                    </div>
                  </div>

                  <div className="rl-npc-actions">
                    <button
                      type="button"
                      className="secondary rl-npc-btn"
                      onClick={() => applyMutation((s) => hitAndRunNpc(s, npc.id, RAVENLOFT_DATA))}
                      disabled={npc.hpState === 'dead'}
                    >
                      💨 Hit & Run
                    </button>

                    <button
                      type="button"
                      className="secondary rl-npc-btn"
                      onClick={() =>
                        applyMutation(
                          (s) =>
                            setNpcHpState(
                              s,
                              npc.id,
                              npc.hpState === 'bloodied' ? 'full' : 'bloodied',
                              RAVENLOFT_DATA,
                            ),
                        )
                      }
                      disabled={npc.hpState === 'dead'}
                    >
                      {npc.hpState === 'bloodied' ? '💚 Full HP' : '🩸 Bloodied'}
                    </button>

                    {npc.hpState !== 'full' && npc.hpState !== 'dead' && (
                      <button
                        type="button"
                        className="secondary rl-npc-btn"
                        onClick={() =>
                          applyMutation((s) => setNpcHpState(s, npc.id, 'full', RAVENLOFT_DATA))
                        }
                      >
                        Full HP
                      </button>
                    )}

                    <button
                      type="button"
                      className="secondary rl-npc-btn"
                      onClick={() =>
                        applyMutation((s) => toggleNpcGuardHere(s, npc.id, RAVENLOFT_DATA))
                      }
                      disabled={npc.hpState === 'dead'}
                    >
                      {npc.guard ? '✖ Clear Guard' : '🛡️ Guard Here'}
                    </button>

                    {npc.guard && (
                      <button
                        type="button"
                        className="secondary rl-npc-btn"
                        onClick={() =>
                          applyMutation((s) => cycleNpcGuardRadius(s, npc.id, RAVENLOFT_DATA))
                        }
                        title="Cycle guard radius 0 -> 1 -> 2"
                      >
                        r={npc.guard.radius}
                      </button>
                    )}

                    <button
                      type="button"
                      className="secondary rl-npc-btn"
                      onClick={() =>
                        applyMutation((s) => toggleNpcPin(s, npc.id, RAVENLOFT_DATA))
                      }
                    >
                      {npc.pinned ? 'Unpin' : '📌 Pin'}
                    </button>

                    <button
                      type="button"
                      className={`rl-npc-btn ${npc.hpState === 'dead' ? 'secondary' : 'danger'}`}
                      onClick={() =>
                        applyMutation((s) =>
                          setNpcHpState(
                            s,
                            npc.id,
                            npc.hpState === 'dead' ? 'full' : 'dead',
                            RAVENLOFT_DATA,
                          ),
                        )
                      }
                    >
                      {npc.hpState === 'dead' ? 'Revive' : '💀 Dead'}
                    </button>

                    <select
                      className="rl-select"
                      aria-label={`Move ${npc.name}`}
                      value={npc.node}
                      onChange={(e) => {
                        const dest = e.target.value;
                        if (dest && dest !== npc.node) {
                          applyMutation((s) => moveNpcManual(s, npc.id, dest, RAVENLOFT_DATA));
                        }
                      }}
                    >
                      {sortedRooms.map((r) => (
                        <option key={r.id} value={r.id}>
                          Move: {r.id} — {r.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </article>
              );
            })}
          </div>

          <section className="rl-card">
            <div className="rl-section-head">
              <h3>Tick Log ({state.log.length})</h3>
              <button
                type="button"
                className="secondary rl-btn-compact"
                onClick={() => setLogExpanded((v) => !v)}
              >
                {logExpanded ? 'Collapse ▲' : 'Expand ▼'}
              </button>
            </div>
            {logExpanded && (
              <div className="rl-log-list">
                {[...state.log].reverse().map((entry) => (
                  <div key={entry.id} className="rl-log-item">
                    <span className="rl-log-tick">T{entry.tick}</span>
                    <span>{entry.text}</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Atmosphere, Zone Bindings & Session Modal */}
      {modalOpen && (
        <div className="rl-modal-backdrop" onClick={() => setModalOpen(false)}>
          <div
            className="rl-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Atmosphere and Session Settings"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="rl-modal-head">
              <h2>🎭 Zone Atmosphere & Session</h2>
              <button
                type="button"
                className="icon-btn"
                aria-label="Close"
                onClick={() => setModalOpen(false)}
              >
                ✕
              </button>
            </div>

            <div className="rl-action-row" style={{ justifyContent: 'space-between' }}>
              <label className="rl-toggle-label">
                <input
                  type="checkbox"
                  checked={state.dryRunHa}
                  onChange={(e) => applyMutation((s) => setDryRunHa(s, e.target.checked), false)}
                />
                <span>Dry-Run Lights (skip live HA calls)</span>
              </label>

              <button
                type="button"
                className="primary rl-btn"
                onClick={() => {
                  lastAppliedZoneRef.current = effectiveZone;
                  void applyAtmosphere(effectiveZone, state, true);
                }}
              >
                🔄 Resync Atmosphere ({ZONE_LABELS[effectiveZone]})
              </button>
            </div>

            <div>
              <h3 style={{ margin: '0 0 6px', fontSize: '14px' }}>Castle Zone Bindings</h3>
              <p className="small muted" style={{ margin: '0 0 8px' }}>
                Assign a host Scene (music filter + ambience + optional HA scene) and/or a fallback
                Home Assistant cue from <code>ttrpg_cues</code>. Changes fire once per zone transition.
              </p>

              {RAVENLOFT_DATA.zones.map((zone) => {
                const binding = state.zoneBindings[zone] ?? {};
                return (
                  <div key={zone} className="rl-zone-row">
                    <strong>{ZONE_LABELS[zone]}</strong>

                    <select
                      className="rl-select"
                      aria-label={`${ZONE_LABELS[zone]} Scene`}
                      value={binding.sceneId ?? ''}
                      onChange={(e) =>
                        applyMutation(
                          (s) =>
                            setZoneBinding(s, zone, {
                              ...binding,
                              sceneId: e.target.value || null,
                            }),
                          false,
                        )
                      }
                    >
                      <option value="">— No ttrpgapp Scene —</option>
                      {scenes.map((sc) => (
                        <option key={sc.id} value={sc.id}>
                          {sc.icon} {sc.name}
                        </option>
                      ))}
                    </select>

                    <select
                      className="rl-select"
                      aria-label={`${ZONE_LABELS[zone]} HA Cue`}
                      value={binding.haCueId ?? ''}
                      onChange={(e) =>
                        applyMutation(
                          (s) =>
                            setZoneBinding(s, zone, {
                              ...binding,
                              haCueId: e.target.value || null,
                            }),
                          false,
                        )
                      }
                    >
                      <option value="">— No fallback HA Cue —</option>
                      {sortedCues.map((cue) => (
                        <option key={cue.entity_id} value={cue.entity_id}>
                          {cue.label}
                        </option>
                      ))}
                    </select>
                  </div>
                );
              })}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <h3 style={{ margin: 0, fontSize: '14px' }}>Session Backup & Reset</h3>
              <div className="rl-action-row">
                <button type="button" className="secondary rl-btn" onClick={handleExportDownload}>
                  📤 Export JSON
                </button>
                <button
                  type="button"
                  className="secondary rl-btn"
                  onClick={() => fileInputRef.current?.click()}
                >
                  📥 Load JSON File
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json,.json"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (file) {
                      void file.text().then(handleImportJson);
                    }
                  }}
                />
                {!confirmReset ? (
                  <button
                    type="button"
                    className="danger rl-btn"
                    onClick={() => setConfirmReset(true)}
                  >
                    🗑️ Hard Reset
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      className="danger rl-btn"
                      onClick={() => {
                        const fresh = createInitialState(RAVENLOFT_DATA);
                        setUndoStack([]);
                        lastAppliedZoneRef.current = null;
                        commitState(fresh, false);
                        setConfirmReset(false);
                        setModalOpen(false);
                        emitToast('Ravenloft session reset', '🔄');
                      }}
                    >
                      Confirm Reset
                    </button>
                    <button
                      type="button"
                      className="secondary rl-btn"
                      onClick={() => setConfirmReset(false)}
                    >
                      Cancel
                    </button>
                  </>
                )}
              </div>

              <textarea
                className="rl-import-area"
                placeholder="Paste exported session JSON here and click Apply Import…"
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
              />
              {importText.trim() && (
                <div>
                  <button
                    type="button"
                    className="primary rl-btn"
                    onClick={() => handleImportJson(importText)}
                  >
                    Apply Import JSON
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
