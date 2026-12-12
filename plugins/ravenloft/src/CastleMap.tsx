import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import {
  FLOOR_BANDS,
  MAP_HEIGHT,
  MAP_NODE_COORDS,
  MAP_NODE_HEIGHT,
  MAP_NODE_WIDTH,
  MAP_WIDTH,
  computePartyFocusViewBox,
  computeZoneViewBox,
  type EdgeType,
  type GraphEdge,
  type NpcRuntime,
  type RavenloftData,
  type RoomZoneId,
  type SimState,
  type ViewBoxRect,
} from './sim';

export interface CastleMapProps {
  state: SimState;
  data: RavenloftData;
  onMoveParty: (nodeId: string) => void;
  onQuickJump: (nodeId: string) => void;
}

const ZONE_FILTERS: { id: 'all' | RoomZoneId; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'courtyard', label: 'Courtyard' },
  { id: 'main_floor', label: 'Main' },
  { id: 'spires', label: 'Spires' },
  { id: 'dungeons', label: 'Dungeons' },
  { id: 'crypts', label: 'Crypts' },
];

const NPC_STYLES: Record<string, { initial: string; fill: string; stroke: string; text: string }> = {
  strahd: { initial: 'S', fill: '#b91c1c', stroke: '#fbbf24', text: '#ffffff' },
  rahadin: { initial: 'R', fill: '#334155', stroke: '#e2e8f0', text: '#ffffff' },
  ludmilla: { initial: 'L', fill: '#1d4ed8', stroke: '#93c5fd', text: '#ffffff' },
  volenta: { initial: 'V', fill: '#7c2d12', stroke: '#fdba74', text: '#ffffff' },
  anastrasya: { initial: 'A', fill: '#7e22ce', stroke: '#e9d5ff', text: '#ffffff' },
  escher: { initial: 'E', fill: '#0f766e', stroke: '#99f6e4', text: '#ffffff' },
};

function getEdgeStyle(
  type: EdgeType,
  touchesParty: boolean,
): { stroke: string; dash?: string; width: number; opacity: number } {
  switch (type) {
    case 'phase':
      return { stroke: '#c084fc', dash: '6 5', width: 2, opacity: 0.72 };
    case 'secret':
      return { stroke: '#10b981', dash: '3 4', width: touchesParty ? 2.6 : 1.7, opacity: 0.9 };
    case 'locked':
      return { stroke: '#ef4444', dash: '8 4', width: touchesParty ? 2.8 : 1.8, opacity: 0.9 };
    case 'stairs':
      return {
        stroke: touchesParty ? '#f59e0b' : '#cbd5e1',
        dash: '5 3',
        width: touchesParty ? 2.8 : 1.5,
        opacity: touchesParty ? 0.95 : 0.48,
      };
    case 'normal':
    default:
      return {
        stroke: touchesParty ? '#f59e0b' : '#94a3b8',
        width: touchesParty ? 3 : 1.5,
        opacity: touchesParty ? 0.95 : 0.45,
      };
  }
}

/** Checks if another node sits near the segment `(a -> b)` so same-row/col edges curve around it. */
function buildEdgePathD(
  edge: GraphEdge,
  index: number,
  coords: Record<string, { x: number; y: number }>,
): string {
  const a = coords[edge.from];
  const b = coords[edge.to];
  if (!a || !b) return '';

  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;

  if (edge.type === 'phase') {
    const dist = Math.hypot(dx, dy) || 1;
    const offset = (index % 2 === 0 ? 1 : -1) * Math.min(54, Math.max(26, dist * 0.16));
    const nx = -dy / dist;
    const ny = dx / dist;
    const cx = mx + nx * offset;
    const cy = my + ny * offset;
    return `M ${a.x} ${a.y} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${b.x} ${b.y}`;
  }

  // Arch edges that would pass through an intermediate node box
  const lenSq = dx * dx + dy * dy;
  if (lenSq > 0) {
    let blocked = false;
    for (const [id, pt] of Object.entries(coords)) {
      if (id === edge.from || id === edge.to) continue;
      const t = ((pt.x - a.x) * dx + (pt.y - a.y) * dy) / lenSq;
      if (t <= 0.08 || t >= 0.92) continue;
      const projX = a.x + t * dx;
      const projY = a.y + t * dy;
      if (Math.abs(pt.x - projX) < MAP_NODE_WIDTH * 0.56 && Math.abs(pt.y - projY) < MAP_NODE_HEIGHT * 0.72) {
        blocked = true;
        break;
      }
    }
    if (blocked) {
      const dist = Math.hypot(dx, dy) || 1;
      const arc = (index % 2 === 0 ? -1 : 1) * 32;
      const cx = mx + (-dy / dist) * arc;
      const cy = my + (dx / dist) * arc;
      return `M ${a.x} ${a.y} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${b.x} ${b.y}`;
    }
  }

  return `M ${a.x} ${a.y} L ${b.x} ${b.y}`;
}

export default function CastleMap({ state, data, onMoveParty, onQuickJump }: CastleMapProps) {
  const [zoneFilter, setZoneFilter] = useState<'all' | RoomZoneId>('all');
  const [viewBox, setViewBox] = useState<ViewBoxRect>(() => computeZoneViewBox('all'));
  const [showPhase, setShowPhase] = useState(false);
  const [showSecrets, setShowSecrets] = useState(true);
  const [showGuards, setShowGuards] = useState(true);
  const [expanded, setExpanded] = useState(false);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragRef = useRef<{
    active: boolean;
    pointerId: number;
    startClientX: number;
    startClientY: number;
    startVb: ViewBoxRect;
    movedPx: number;
  }>({
    active: false,
    pointerId: -1,
    startClientX: 0,
    startClientY: 0,
    startVb: viewBox,
    movedPx: 0,
  });
  const suppressNextClickRef = useRef(false);

  const clampAndSetViewBox = useCallback((next: ViewBoxRect) => {
    const w = Math.max(220, Math.min(MAP_WIDTH, next.w));
    const h = Math.max(190, Math.min(MAP_HEIGHT, next.h));
    const x = Math.max(0, Math.min(MAP_WIDTH - w, next.x));
    const y = Math.max(0, Math.min(MAP_HEIGHT - h, next.y));
    setViewBox({ x, y, w, h });
  }, []);

  const handleZoneChange = (nextZone: 'all' | RoomZoneId) => {
    setZoneFilter(nextZone);
    setViewBox(computeZoneViewBox(nextZone));
  };

  const zoomBy = useCallback(
    (factor: number, focusRatioX = 0.5, focusRatioY = 0.5) => {
      setViewBox((prev) => {
        const nextW = Math.max(220, Math.min(MAP_WIDTH, prev.w * factor));
        const nextH = Math.max(190, Math.min(MAP_HEIGHT, prev.h * factor));
        const anchorX = prev.x + prev.w * focusRatioX;
        const anchorY = prev.y + prev.h * focusRatioY;
        const nextX = Math.max(0, Math.min(MAP_WIDTH - nextW, anchorX - nextW * focusRatioX));
        const nextY = Math.max(0, Math.min(MAP_HEIGHT - nextH, anchorY - nextH * focusRatioY));
        return { x: nextX, y: nextY, w: nextW, h: nextH };
      });
    },
    [],
  );

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = svg.getBoundingClientRect();
      const rx = rect.width > 0 ? (e.clientX - rect.left) / rect.width : 0.5;
      const ry = rect.height > 0 ? (e.clientY - rect.top) / rect.height : 0.5;
      zoomBy(e.deltaY > 0 ? 1.15 : 0.87, rx, ry);
    };
    svg.addEventListener('wheel', onWheel, { passive: false });
    return () => svg.removeEventListener('wheel', onWheel);
  }, [zoomBy, expanded]);

  useEffect(() => {
    if (!expanded) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExpanded(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [expanded]);

  // Direct non-phase exits from current partyNode
  const directExits = useMemo(() => {
    const out = new Set<string>();
    for (const edge of data.edges) {
      if (edge.type === 'phase') continue;
      if (edge.from === state.partyNode) out.add(edge.to);
      else if (edge.bidirectional && edge.to === state.partyNode) out.add(edge.from);
    }
    return out;
  }, [data.edges, state.partyNode]);

  // Group living NPCs by room ID
  const npcsByRoom = useMemo(() => {
    const map = new Map<string, NpcRuntime[]>();
    for (const npc of state.npcs) {
      if (npc.hpState === 'dead') continue;
      const list = map.get(npc.node);
      if (list) list.push(npc);
      else map.set(npc.node, [npc]);
    }
    return map;
  }, [state.npcs]);

  // Active guard anchors
  const activeGuardAnchors = useMemo(() => {
    const anchors = new Set<string>();
    for (const npc of state.npcs) {
      if (npc.hpState === 'dead' || !npc.guard || npc.guardReleased) continue;
      if (state.alertLevel === 3 && npc.guard.breakOnEndgame) continue;
      anchors.add(npc.guard.anchor);
    }
    return anchors;
  }, [state.npcs, state.alertLevel]);

  const visibleEdges = useMemo(
    () =>
      data.edges.filter((e) => {
        if (e.type === 'phase') return showPhase;
        if (e.type === 'secret') return showSecrets;
        return true;
      }),
    [data.edges, showPhase, showSecrets],
  );

  const handlePointerDown = (e: PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startVb: viewBox,
      movedPx: 0,
    };
    suppressNextClickRef.current = false;
  };

  const handlePointerMove = (e: PointerEvent<SVGSVGElement>) => {
    const d = dragRef.current;
    if (!d.active || d.pointerId !== e.pointerId) return;
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const dxPx = e.clientX - d.startClientX;
    const dyPx = e.clientY - d.startClientY;
    d.movedPx = Math.max(d.movedPx, Math.hypot(dxPx, dyPx));
    if (d.movedPx >= 6) {
      suppressNextClickRef.current = true;
      const dxSvg = (dxPx / rect.width) * d.startVb.w;
      const dySvg = (dyPx / rect.height) * d.startVb.h;
      clampAndSetViewBox({
        x: d.startVb.x - dxSvg,
        y: d.startVb.y - dySvg,
        w: d.startVb.w,
        h: d.startVb.h,
      });
    }
  };

  const handlePointerUp = (e: PointerEvent<SVGSVGElement>) => {
    if (dragRef.current.pointerId === e.pointerId) {
      dragRef.current.active = false;
    }
  };

  const handleNodeTap = (nodeId: string) => {
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
      return;
    }
    if (nodeId === state.partyNode) {
      setSelectedNodeId(null);
      return;
    }
    if (directExits.has(nodeId)) {
      setSelectedNodeId(null);
      onMoveParty(nodeId);
      return;
    }
    setSelectedNodeId((prev) => (prev === nodeId ? null : nodeId));
  };

  const selectedRoom = selectedNodeId ? data.nodes[selectedNodeId] ?? null : null;
  const selectedNpcs = selectedNodeId ? npcsByRoom.get(selectedNodeId) ?? [] : [];

  const mapContent = (
    <section className={`rl-card rl-map-card ${expanded ? 'rl-map-expanded-card' : ''}`}>
      {/* Toolbar */}
      <div className="rl-map-toolbar">
        <div className="rl-map-chip-group" role="group" aria-label="Filter map zone">
          {ZONE_FILTERS.map((zf) => (
            <button
              key={zf.id}
              type="button"
              className={`rl-map-chip ${zoneFilter === zf.id ? 'active' : ''}`}
              onClick={() => handleZoneChange(zf.id)}
            >
              {zf.label}
            </button>
          ))}
        </div>

        <div className="rl-map-chip-group">
          <button
            type="button"
            className={`rl-map-chip phase-toggle ${showPhase ? 'active' : ''}`}
            onClick={() => setShowPhase((v) => !v)}
            aria-pressed={showPhase}
            title="Show Strahd phase-through-walls shortcuts"
          >
            🦇 Phase
          </button>
          <button
            type="button"
            className={`rl-map-chip ${showSecrets ? 'active' : ''}`}
            onClick={() => setShowSecrets((v) => !v)}
            aria-pressed={showSecrets}
            title="Show secret passages"
          >
            👁️ Secrets
          </button>
          <button
            type="button"
            className={`rl-map-chip ${showGuards ? 'active' : ''}`}
            onClick={() => setShowGuards((v) => !v)}
            aria-pressed={showGuards}
            title="Show active guard anchors"
          >
            🛡️ Guards
          </button>
        </div>

        <div className="rl-map-chip-group">
          <button
            type="button"
            className="rl-map-chip"
            onClick={() => zoomBy(0.8)}
            aria-label="Zoom in"
            title="Zoom in"
          >
            +
          </button>
          <button
            type="button"
            className="rl-map-chip"
            onClick={() => zoomBy(1.25)}
            aria-label="Zoom out"
            title="Zoom out"
          >
            −
          </button>
          <button
            type="button"
            className="rl-map-chip"
            onClick={() => {
              setZoneFilter('all');
              setViewBox(computePartyFocusViewBox(state.partyNode));
            }}
            title="Center map on party location"
          >
            🎯 Party
          </button>
          <button
            type="button"
            className="rl-map-chip"
            onClick={() => setExpanded((v) => !v)}
            title={expanded ? 'Exit expanded map' : 'Expand map fullscreen'}
          >
            {expanded ? '✕ Close' : '⤢ Expand'}
          </button>
        </div>
      </div>

      {/* Interactive Architectural Cross-Section SVG */}
      <div className={`rl-map-viewport ${expanded ? 'expanded' : ''}`}>
        <svg
          ref={svgRef}
          className="rl-map-svg"
          viewBox={`${viewBox.x} ${viewBox.y} ${viewBox.w} ${viewBox.h}`}
          role="img"
          aria-label="Castle Ravenloft Interactive Room Map"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
        >
          {/* Elevation Bands */}
          {FLOOR_BANDS.map((band, idx) => (
            <g key={band.id} className="rl-map-band">
              <rect
                x={8}
                y={band.y}
                width={MAP_WIDTH - 16}
                height={band.height}
                rx={10}
                fill={idx % 2 === 0 ? 'rgba(255,255,255,0.028)' : 'rgba(255,255,255,0.01)'}
                stroke="rgba(255,255,255,0.06)"
                strokeWidth={1}
              />
              <text x={20} y={band.y + 18} className="rl-map-band-label">
                {band.label}
              </text>
            </g>
          ))}

          {/* Graph Edges */}
          <g className="rl-map-edges">
            {visibleEdges.map((edge, idx) => {
              const d = buildEdgePathD(edge, idx, MAP_NODE_COORDS);
              if (!d) return null;
              const touchesParty =
                edge.type !== 'phase' &&
                (edge.from === state.partyNode ||
                  (edge.bidirectional && edge.to === state.partyNode));
              const st = getEdgeStyle(edge.type, touchesParty);
              return (
                <path
                  key={`${edge.from}-${edge.to}-${edge.type}-${idx}`}
                  d={d}
                  fill="none"
                  stroke={st.stroke}
                  strokeWidth={st.width}
                  strokeDasharray={st.dash}
                  strokeOpacity={st.opacity}
                  strokeLinecap="round"
                >
                  <title>
                    {edge.from} → {edge.to} ({edge.type}
                    {edge.label ? `: ${edge.label}` : ''})
                  </title>
                </path>
              );
            })}
          </g>

          {/* Room Nodes & Live NPC Tokens */}
          <g className="rl-map-nodes">
            {Object.entries(data.nodes).map(([id, room]) => {
              const pt = MAP_NODE_COORDS[id];
              if (!pt) return null;
              const isParty = id === state.partyNode;
              const isAdjacent = directExits.has(id);
              const isSelected = id === selectedNodeId;
              const isNoise = id === state.lastNoiseNode;
              const isGuard = showGuards && activeGuardAnchors.has(id);
              const roomNpcs = npcsByRoom.get(id) ?? [];

              const rectX = pt.x - MAP_NODE_WIDTH / 2;
              const rectY = pt.y - MAP_NODE_HEIGHT / 2;

              let fill = '#161624';
              let stroke = 'rgba(148, 163, 184, 0.36)';
              let strokeW = 1.4;

              if (isParty) {
                fill = state.inCombat ? 'rgba(239, 68, 68, 0.24)' : 'rgba(245, 158, 11, 0.22)';
                stroke = state.inCombat ? '#ef4444' : '#f59e0b';
                strokeW = 3;
              } else if (isSelected) {
                fill = 'rgba(245, 158, 11, 0.14)';
                stroke = '#38bdf8';
                strokeW = 2.6;
              } else if (isAdjacent) {
                fill = 'rgba(245, 158, 11, 0.08)';
                stroke = 'rgba(245, 158, 11, 0.72)';
                strokeW = 2;
              }

              const titleLines = [
                `${room.id} — ${room.name} (${room.floor})`,
                isParty ? 'PARTY HERE' : isAdjacent ? 'Click to move party here' : 'Click to inspect / Quick Jump',
                ...roomNpcs.map((n) => `${n.name}: ${n.state}`),
              ];

              return (
                <g
                  key={id}
                  data-node-id={id}
                  className={`rl-map-node ${isParty ? 'is-party' : ''} ${isAdjacent ? 'is-adjacent' : ''}`}
                  style={{ cursor: isParty ? 'default' : 'pointer' }}
                  onClick={() => handleNodeTap(id)}
                >
                  <title>{titleLines.join('\n')}</title>

                  {isParty && (
                    <rect
                      x={rectX - 5}
                      y={rectY - 5}
                      width={MAP_NODE_WIDTH + 10}
                      height={MAP_NODE_HEIGHT + 10}
                      rx={11}
                      fill="none"
                      stroke={state.inCombat ? '#ef4444' : '#f59e0b'}
                      strokeWidth={2}
                      strokeOpacity={0.55}
                    />
                  )}

                  {isGuard && (
                    <rect
                      x={rectX - 3}
                      y={rectY - 3}
                      width={MAP_NODE_WIDTH + 6}
                      height={MAP_NODE_HEIGHT + 6}
                      rx={9}
                      fill="none"
                      stroke="#60a5fa"
                      strokeWidth={1.6}
                      strokeDasharray="4 3"
                    />
                  )}

                  {isNoise && (
                    <ellipse
                      cx={pt.x}
                      cy={pt.y}
                      rx={MAP_NODE_WIDTH / 2 + 9}
                      ry={MAP_NODE_HEIGHT / 2 + 8}
                      fill="none"
                      stroke="#fb923c"
                      strokeWidth={2}
                      strokeDasharray="4 4"
                    />
                  )}

                  <rect
                    x={rectX}
                    y={rectY}
                    width={MAP_NODE_WIDTH}
                    height={MAP_NODE_HEIGHT}
                    rx={7}
                    fill={fill}
                    stroke={stroke}
                    strokeWidth={strokeW}
                  />

                  <text
                    x={pt.x}
                    y={pt.y - 3}
                    textAnchor="middle"
                    className={`rl-map-node-id ${isParty ? 'party' : ''}`}
                  >
                    {room.isFinale ? `★ ${id}` : id}
                  </text>
                  <text x={pt.x} y={pt.y + 12} textAnchor="middle" className="rl-map-node-label">
                    {pt.shortLabel}
                  </text>

                  {/* Live NPC Tokens */}
                  {roomNpcs.map((npc, nIdx) => {
                    const st = NPC_STYLES[npc.id] ?? {
                      initial: npc.name.charAt(0).toUpperCase(),
                      fill: '#475569',
                      stroke: '#cbd5e1',
                      text: '#ffffff',
                    };
                    const cx = pt.x + MAP_NODE_WIDTH / 2 - 4 - nIdx * 18;
                    const cy = pt.y - MAP_NODE_HEIGHT / 2 + 1;
                    const hotState =
                      npc.state === 'AMBUSH' ||
                      npc.state === 'LAST_STAND' ||
                      npc.proximity === 'INTERCEPT';
                    return (
                      <g key={npc.id}>
                        <title>{`${npc.name} — ${npc.state}`}</title>
                        <circle
                          cx={cx}
                          cy={cy}
                          r={8.5}
                          fill={st.fill}
                          stroke={hotState ? '#fbbf24' : st.stroke}
                          strokeWidth={hotState ? 2.2 : 1.4}
                        />
                        <text
                          x={cx}
                          y={cy + 3.4}
                          textAnchor="middle"
                          fontSize="10"
                          fontWeight="800"
                          fill={st.text}
                        >
                          {st.initial}
                        </text>
                      </g>
                    );
                  })}
                </g>
              );
            })}
          </g>
        </svg>
      </div>

      {/* Selected Distant Room Action Strip */}
      {selectedRoom && (
        <div className="rl-map-selection-bar">
          <div style={{ minWidth: 0, flex: 1 }}>
            <strong>
              {selectedRoom.id} · {selectedRoom.name}
            </strong>{' '}
            <span className="small muted">({selectedRoom.floor})</span>
            {selectedNpcs.length > 0 && (
              <span className="small" style={{ marginLeft: '8px', color: 'var(--accent)' }}>
                · NPCs: {selectedNpcs.map((n) => `${n.name} (${n.state})`).join(', ')}
              </span>
            )}
          </div>
          <button
            type="button"
            className="primary rl-btn-compact"
            onClick={() => {
              onQuickJump(selectedRoom.id);
              setSelectedNodeId(null);
            }}
          >
            🚀 Quick Jump Party Here
          </button>
          <button
            type="button"
            className="secondary rl-btn-compact"
            onClick={() => setSelectedNodeId(null)}
            aria-label="Dismiss selection"
          >
            ✕
          </button>
        </div>
      )}

      {/* Legend */}
      <div className="rl-map-legend">
        <span>
          <i className="rl-leg-dot" style={{ background: '#f59e0b' }} /> Party / Exit
        </span>
        <span>
          <i className="rl-leg-line" style={{ borderColor: '#cbd5e1', borderStyle: 'dashed' }} /> Stairs
        </span>
        <span>
          <i className="rl-leg-line" style={{ borderColor: '#ef4444', borderStyle: 'dashed' }} /> Locked
        </span>
        <span>
          <i className="rl-leg-line" style={{ borderColor: '#10b981', borderStyle: 'dotted' }} /> Secret
        </span>
        <span>
          <i className="rl-leg-line" style={{ borderColor: '#c084fc', borderStyle: 'dashed' }} /> Phase
        </span>
        <span className="muted">
          Tokens: <strong>S</strong> Strahd · <strong>R</strong> Rahadin · <strong>L</strong> Ludmilla ·{' '}
          <strong>V</strong> Volenta · <strong>A</strong> Anastrasya · <strong>E</strong> Escher
        </span>
      </div>
    </section>
  );

  if (expanded) {
    return (
      <div className="rl-map-modal-backdrop" onClick={() => setExpanded(false)}>
        <div className="rl-map-modal-inner" onClick={(e) => e.stopPropagation()}>
          {mapContent}
        </div>
      </div>
    );
  }

  return mapContent;
}
