import { describe, expect, it } from 'vitest';
import {
  MAP_HEIGHT,
  MAP_NODE_COORDS,
  MAP_NODE_HEIGHT,
  MAP_NODE_WIDTH,
  MAP_WIDTH,
  MAX_UNDO_STEPS,
  RAVENLOFT_DATA,
  bfsDistances,
  buildAdjacency,
  computePartyFocusViewBox,
  computeZoneViewBox,
  createInitialState,
  exportSessionJson,
  hitAndRunNpc,
  importSessionJson,
  moveNpcManual,
  moveParty,
  popUndo,
  pushUndo,
  recomputeProximities,
  setAlertLevel,
  setNpcHpState,
  setRoomNoteOverride,
  setZoneBinding,
  shortestPath,
  sortNpcsForDisplay,
  stayAndSearch,
  stepSimulation,
  toggleNpcPin,
  triggerLoudNoise,
  validateGraph,
  type RavenloftData,
  type SimState,
} from '../src/sim/index.js';

function npc(state: SimState, id: string) {
  const found = state.npcs.find((n) => n.id === id);
  if (!found) throw new Error(`missing npc ${id}`);
  return found;
}

describe('Ravenloft graph & data integrity', () => {
  it('validates the canonical Ravenloft dataset with ~40+ rooms and K88 Tarokka Finale', () => {
    expect(() => validateGraph(RAVENLOFT_DATA)).not.toThrow();
    const roomIds = Object.keys(RAVENLOFT_DATA.nodes);
    expect(roomIds.length).toBeGreaterThanOrEqual(40);
    expect(RAVENLOFT_DATA.nodes['K88']?.isFinale).toBe(true);

    const nonPhaseAdj = buildAdjacency(RAVENLOFT_DATA.nodes, RAVENLOFT_DATA.edges, [
      'normal',
      'stairs',
      'locked',
      'secret',
    ]);
    const dists = bfsDistances(nonPhaseAdj, 'K1');
    for (const id of roomIds) {
      expect(dists.has(id)).toBe(true);
    }
  });

  it('throws explicit validation errors for broken endpoints, zones, NPC anchors, or bad guard radius', () => {
    const broken: RavenloftData = {
      ...RAVENLOFT_DATA,
      nodes: {
        ...RAVENLOFT_DATA.nodes,
        K1: { ...RAVENLOFT_DATA.nodes['K1']!, zone: 'outer_space' as never },
      },
      edges: [
        ...RAVENLOFT_DATA.edges,
        { from: 'K1', to: 'NO_SUCH_ROOM', type: 'normal', bidirectional: true },
      ],
      npcs: [
        ...RAVENLOFT_DATA.npcs.map((n) =>
          n.id === 'ludmilla'
            ? {
                ...n,
                homeNode: 'NO_HOME',
                guard: { anchor: 'NO_ANCHOR', radius: -1, breakOnEndgame: false },
              }
            : n,
        ),
      ],
    };

    expect(() => validateGraph(broken)).toThrow(/outer_space/);
    expect(() => validateGraph(broken)).toThrow(/NO_SUCH_ROOM/);
    expect(() => validateGraph(broken)).toThrow(/NO_HOME/);
    expect(() => validateGraph(broken)).toThrow(/NO_ANCHOR/);
    expect(() => validateGraph(broken)).toThrow(/non-negative integer/);
  });

  it('respects directed edges and isolates phase edges from non-phasing NPCs', () => {
    const nonPhaseAdj = buildAdjacency(RAVENLOFT_DATA.nodes, RAVENLOFT_DATA.edges, [
      'normal',
      'stairs',
      'locked',
      'secret',
    ]);
    const phaseAdj = buildAdjacency(RAVENLOFT_DATA.nodes, RAVENLOFT_DATA.edges, [
      'normal',
      'stairs',
      'locked',
      'secret',
      'phase',
    ]);

    const strahdPath = shortestPath(phaseAdj, 'K10', 'K86', { preferTypes: ['phase'] });
    const mortalPath = shortestPath(nonPhaseAdj, 'K10', 'K86');

    expect(strahdPath).toEqual(['K10', 'K86']);
    expect(mortalPath).not.toBeNull();
    expect(mortalPath!.length).toBeGreaterThan(2);

    // One-way edge verification
    const oneWayAdj = buildAdjacency(
      { A: RAVENLOFT_DATA.nodes['K1']!, B: RAVENLOFT_DATA.nodes['K2']! },
      [{ from: 'A', to: 'B', type: 'normal', bidirectional: false }],
      ['normal'],
    );
    expect(shortestPath(oneWayAdj, 'A', 'B')).toEqual(['A', 'B']);
    expect(shortestPath(oneWayAdj, 'B', 'A')).toBeNull();
  });
});

describe('GUARD tether & breakOnEndgame', () => {
  it('keeps Ludmilla strictly inside guardZone (anchor K20 r=1) even at alert 3', () => {
    let s = createInitialState(RAVENLOFT_DATA);
    s = { ...s, autoTickOnMove: false };
    s = setAlertLevel(s, 3);
    s = moveParty(s, 'K1');

    for (let i = 0; i < 6; i++) {
      s = stepSimulation(s, RAVENLOFT_DATA);
      const ludmilla = npc(s, 'ludmilla');
      const ludAdj = buildAdjacency(
        RAVENLOFT_DATA.nodes,
        RAVENLOFT_DATA.edges,
        ludmilla.capabilities,
      );
      const distFromAnchor = bfsDistances(ludAdj, 'K20').get(ludmilla.node);
      expect(distFromAnchor).toBeDefined();
      expect(distFromAnchor!).toBeLessThanOrEqual(1);
      expect(['GUARD', 'AMBUSH', 'INVESTIGATE']).toContain(ludmilla.state);
    }

    // Moves toward party if party enters her guardZone (K19) without leaving radius 1
    s = moveParty(s, 'K19');
    s = stepSimulation(s, RAVENLOFT_DATA);
    expect(npc(s, 'ludmilla').state).toBe('AMBUSH');
    expect(npc(s, 'ludmilla').node).toBe('K19');
  });

  it('keeps Volenta tethered at alert 2 but breaks her tether at alert 3 (breakOnEndgame)', () => {
    let s = createInitialState(RAVENLOFT_DATA);
    s = { ...s, autoTickOnMove: false };
    s = setAlertLevel(s, 2);
    s = moveParty(s, 'K10');

    for (let i = 0; i < 3; i++) {
      s = stepSimulation(s, RAVENLOFT_DATA);
    }
    const vAdj = buildAdjacency(
      RAVENLOFT_DATA.nodes,
      RAVENLOFT_DATA.edges,
      npc(s, 'volenta').capabilities,
    );
    expect(bfsDistances(vAdj, 'K86').get(npc(s, 'volenta').node)!).toBeLessThanOrEqual(1);

    // Alert 3 breaks Volenta's endgame tether so she pursues the party outside crypts
    s = setAlertLevel(s, 3);
    for (let i = 0; i < 5; i++) {
      s = stepSimulation(s, RAVENLOFT_DATA);
    }
    expect(bfsDistances(vAdj, 'K86').get(npc(s, 'volenta').node)!).toBeGreaterThan(1);
    expect(['FLANK', 'AMBUSH']).toContain(npc(s, 'volenta').state);
  });
});

describe('K88 LAST_STAND behavior', () => {
  it('locks Strahd into LAST_STAND at K88, resists bloodied/cooldown, and clears on manual move', () => {
    let s = createInitialState(RAVENLOFT_DATA);
    s = { ...s, autoTickOnMove: false };
    s = moveNpcManual(s, 'strahd', 'K88');
    s = moveParty(s, 'K88');

    s = stepSimulation(s, RAVENLOFT_DATA);
    expect(npc(s, 'strahd').state).toBe('LAST_STAND');
    expect(npc(s, 'strahd').node).toBe('K88');

    // Attempt hit-and-run and bloodied: LAST_STAND ignores retreat & cooldowns
    s = hitAndRunNpc(s, 'strahd');
    s = setNpcHpState(s, 'strahd', 'bloodied');
    for (let i = 0; i < 3; i++) {
      s = stepSimulation(s, RAVENLOFT_DATA);
      expect(npc(s, 'strahd').state).toBe('LAST_STAND');
      expect(npc(s, 'strahd').node).toBe('K88');
    }

    // Manual DM relocation clears LAST_STAND
    s = moveNpcManual(s, 'strahd', 'K86');
    expect(npc(s, 'strahd').node).toBe('K86');
    expect(npc(s, 'strahd').state).not.toBe('LAST_STAND');
  });
});

describe('Noise decay, investigation hold, alert de-escalation & edge cases', () => {
  it('sets noise without ticking, pulls nearby patrol to investigate & hold 1 tick, and decays after 3 ticks', () => {
    let s = createInitialState(RAVENLOFT_DATA);
    s = { ...s, autoTickOnMove: false };
    s = setAlertLevel(s, 1);
    s = moveNpcManual(s, 'rahadin', 'K72');
    s = moveParty(s, 'K67');

    // Loud noise must NOT advance tick
    s = triggerLoudNoise(s);
    expect(s.tick).toBe(0);
    expect(s.lastNoiseNode).toBe('K67');
    expect(s.noiseAge).toBe(0);

    // Tick 1: K72 -> K71
    s = stepSimulation(s, RAVENLOFT_DATA);
    expect(npc(s, 'rahadin').state).toBe('INVESTIGATE');
    expect(npc(s, 'rahadin').node).toBe('K71');
    expect(s.noiseAge).toBe(1);

    // Tick 2: K71 -> K67 (arrives, sets investigateHold = 1)
    s = stepSimulation(s, RAVENLOFT_DATA);
    expect(npc(s, 'rahadin').state).toBe('INVESTIGATE');
    expect(npc(s, 'rahadin').node).toBe('K67');
    expect(npc(s, 'rahadin').investigateHold).toBe(1);

    // Tick 3: holds 1 tick at K67 and returns to PATROL
    s = stepSimulation(s, RAVENLOFT_DATA);
    expect(npc(s, 'rahadin').node).toBe('K67');
    expect(npc(s, 'rahadin').state).toBe('PATROL');
    expect(npc(s, 'rahadin').investigateHold).toBe(0);
    expect(s.noiseAge).toBe(3);

    // Tick 4: noiseAge (4) > noiseDecayTicks (3) clears lastNoiseNode
    s = stepSimulation(s, RAVENLOFT_DATA);
    expect(s.lastNoiseNode).toBeNull();
    expect(s.noiseAge).toBe(0);
  });

  it('de-escalates FLANK/AMBUSH back to PATROL when alert drops below 2', () => {
    let s = createInitialState(RAVENLOFT_DATA);
    s = { ...s, autoTickOnMove: false };
    s = setAlertLevel(s, 2);
    s = moveParty(s, 'K3');

    s = stepSimulation(s, RAVENLOFT_DATA);
    expect(npc(s, 'strahd').state).toBe('AMBUSH');
    expect(['FLANK', 'AMBUSH']).toContain(npc(s, 'anastrasya').state);

    s = setAlertLevel(s, 1);
    s = stepSimulation(s, RAVENLOFT_DATA);
    expect(npc(s, 'strahd').state).toBe('PATROL');
    expect(npc(s, 'anastrasya').state).toBe('PATROL');
  });

  it('holds adjacent on AMBUSH until partyDwellTicks >= 2 or alertLevel === 3', () => {
    let s = createInitialState(RAVENLOFT_DATA);
    s = { ...s, autoTickOnMove: false };
    s = setAlertLevel(s, 2);
    s = moveParty(s, 'K8'); // Adjacent to K10 where Strahd starts
    s = moveNpcManual(s, 'strahd', 'K10');

    // Dwell 0 -> Strahd holds adjacent at K10
    s = stepSimulation(s, RAVENLOFT_DATA);
    expect(npc(s, 'strahd').state).toBe('AMBUSH');
    expect(npc(s, 'strahd').node).toBe('K10');
    expect(npc(s, 'strahd').proximity).toBe('ADJACENT');

    // Stay/Search twice reaches dwell 2 -> Strahd steps onto partyNode (K8)
    s = stayAndSearch(s, RAVENLOFT_DATA); // dwell = 1
    expect(npc(s, 'strahd').node).toBe('K10');
    s = stayAndSearch(s, RAVENLOFT_DATA); // dwell = 2 -> intercept!
    expect(npc(s, 'strahd').node).toBe('K8');
    expect(npc(s, 'strahd').proximity).toBe('INTERCEPT');
  });

  it('handles empty patrolRoute cleanly without crashing or moving', () => {
    const customData: RavenloftData = {
      ...RAVENLOFT_DATA,
      npcs: [
        {
          id: 'custom_idler',
          name: 'Gargoyle Sentry',
          title: 'Sentinel',
          node: 'K8',
          homeNode: 'K8',
          lastStandNode: null,
          speed: 1,
          capabilities: ['normal'],
          patrolRoute: [],
          guard: null,
        },
      ],
    };

    let s = createInitialState(customData);
    s = stepSimulation(s, customData);
    expect(npc(s, 'custom_idler').state).toBe('PATROL');
    expect(npc(s, 'custom_idler').node).toBe('K8');
  });
});

describe('Hit & Run retreat/regen loop, pinning, sorting, undo & serialization', () => {
  it('completes Hit & Run -> retreat via phase -> REGEN -> cooldown decay -> resume AMBUSH', () => {
    let s = createInitialState(RAVENLOFT_DATA);
    s = { ...s, autoTickOnMove: false };
    s = setAlertLevel(s, 2);
    s = moveNpcManual(s, 'strahd', 'K10');
    s = moveParty(s, 'K3');

    s = hitAndRunNpc(s, 'strahd');
    expect(npc(s, 'strahd').cooldownTicks).toBe(2);
    expect(npc(s, 'strahd').state).toBe('RETREAT');

    // Tick 1: Phases directly K10 -> K86 (homeNode), enters REGEN
    s = stepSimulation(s, RAVENLOFT_DATA);
    expect(npc(s, 'strahd').node).toBe('K86');
    expect(npc(s, 'strahd').state).toBe('REGEN');
    expect(npc(s, 'strahd').cooldownTicks).toBe(2);

    // Tick 2: REGEN decrements cooldown to 1
    s = stepSimulation(s, RAVENLOFT_DATA);
    expect(npc(s, 'strahd').state).toBe('REGEN');
    expect(npc(s, 'strahd').cooldownTicks).toBe(1);

    // Tick 3: REGEN decrements cooldown to 0 and resumes AMBUSH
    s = stepSimulation(s, RAVENLOFT_DATA);
    expect(npc(s, 'strahd').cooldownTicks).toBe(0);
    expect(npc(s, 'strahd').state).toBe('AMBUSH');
  });

  it('keeps pinned NPC immobile while updating its live proximity badge & sorts cards properly', () => {
    let s = createInitialState(RAVENLOFT_DATA);
    s = { ...s, autoTickOnMove: false };
    s = moveNpcManual(s, 'escher', 'K8');
    s = toggleNpcPin(s, 'escher');
    s = setAlertLevel(s, 3);
    s = moveParty(s, 'K8');

    expect(npc(s, 'escher').proximity).toBe('INTERCEPT');

    // Party moves away -> pinned Escher stays in K8, proximity updates to ADJACENT
    s = moveParty(s, 'K7');
    s = stepSimulation(s, RAVENLOFT_DATA);
    expect(npc(s, 'escher').node).toBe('K8');
    expect(npc(s, 'escher').proximity).toBe('ADJACENT');

    // Mark Rahadin DEAD -> always sorted to the bottom
    s = setNpcHpState(s, 'rahadin', 'dead');
    const sorted = sortNpcsForDisplay(recomputeProximities(s.npcs, s.partyNode, RAVENLOFT_DATA));
    expect(sorted[sorted.length - 1]?.id).toBe('rahadin');
    expect(sorted[sorted.length - 1]?.proximity).toBe('DEAD');
  });

  it('caps undo stack at 15 steps and round-trips JSON export/import cleanly', () => {
    let s = createInitialState(RAVENLOFT_DATA);
    let stack: SimState[] = [];

    for (let i = 0; i < MAX_UNDO_STEPS + 3; i++) {
      stack = pushUndo(stack, s);
      s = stepSimulation(s, RAVENLOFT_DATA);
    }

    expect(stack).toHaveLength(MAX_UNDO_STEPS);
    expect(s.tick).toBe(18);

    const { previous, stack: poppedStack } = popUndo(stack);
    expect(previous?.tick).toBe(17);
    expect(poppedStack).toHaveLength(MAX_UNDO_STEPS - 1);

    // Export / Import round-trip
    s = setRoomNoteOverride(s, 'K88', 'Sunblade hidden beneath Sergei.');
    s = setZoneBinding(s, 'crypts', {
      sceneId: 'scene-crypt',
      haCueId: 'scene.ttrpg_dnd5e_crypt_tense',
    });
    const json = exportSessionJson(s);
    const restored = importSessionJson(json, RAVENLOFT_DATA);

    expect(restored.tick).toBe(18);
    expect(restored.roomNotesOverrides['K88']).toBe('Sunblade hidden beneath Sergei.');
    expect(restored.zoneBindings.crypts).toEqual({
      sceneId: 'scene-crypt',
      haCueId: 'scene.ttrpg_dnd5e_crypt_tense',
    });
  });
});

describe('Castle Ravenloft visual map layout', () => {
  it('assigns non-overlapping coordinates within canvas bounds for every room in RAVENLOFT_DATA', () => {
    const dataIds = Object.keys(RAVENLOFT_DATA.nodes).sort();
    const mapIds = Object.keys(MAP_NODE_COORDS).sort();
    expect(mapIds).toEqual(dataIds);

    for (const id of dataIds) {
      const pt = MAP_NODE_COORDS[id]!;
      expect(pt.x - MAP_NODE_WIDTH / 2).toBeGreaterThanOrEqual(0);
      expect(pt.x + MAP_NODE_WIDTH / 2).toBeLessThanOrEqual(MAP_WIDTH);
      expect(pt.y - MAP_NODE_HEIGHT / 2).toBeGreaterThanOrEqual(0);
      expect(pt.y + MAP_NODE_HEIGHT / 2).toBeLessThanOrEqual(MAP_HEIGHT);
      expect(pt.shortLabel.length).toBeGreaterThan(0);
    }

    for (let i = 0; i < dataIds.length; i++) {
      for (let j = i + 1; j < dataIds.length; j++) {
        const a = MAP_NODE_COORDS[dataIds[i]!]!;
        const b = MAP_NODE_COORDS[dataIds[j]!]!;
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        expect(dist).toBeGreaterThanOrEqual(70);
      }
    }
  });

  it('computes bounded positive viewBoxes for zones and party focus', () => {
    for (const zone of ['all', 'courtyard', 'main_floor', 'spires', 'dungeons', 'crypts'] as const) {
      const vb = computeZoneViewBox(zone);
      expect(vb.w).toBeGreaterThan(0);
      expect(vb.h).toBeGreaterThan(0);
      expect(vb.x).toBeGreaterThanOrEqual(0);
      expect(vb.y).toBeGreaterThanOrEqual(0);
      expect(vb.x + vb.w).toBeLessThanOrEqual(MAP_WIDTH);
      expect(vb.y + vb.h).toBeLessThanOrEqual(MAP_HEIGHT);
    }

    const focusVb = computePartyFocusViewBox('K88');
    expect(focusVb.w).toBeGreaterThan(0);
    expect(focusVb.h).toBeGreaterThan(0);
    expect(focusVb.x + focusVb.w).toBeLessThanOrEqual(MAP_WIDTH);
    expect(focusVb.y + focusVb.h).toBeLessThanOrEqual(MAP_HEIGHT);
  });
});
