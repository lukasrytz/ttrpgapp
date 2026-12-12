import { RAVENLOFT_DATA } from './ravenloftData.js';
import type { RoomZoneId } from './types.js';

export const MAP_WIDTH = 1040;
export const MAP_HEIGHT = 960;
export const MAP_NODE_WIDTH = 86;
export const MAP_NODE_HEIGHT = 38;

export interface FloorBand {
  id: string;
  label: string;
  y: number;
  height: number;
  zone: RoomZoneId;
}

export const FLOOR_BANDS: readonly FloorBand[] = [
  { id: 'peaks', label: 'HIGH PEAKS (5)', y: 14, height: 112, zone: 'spires' },
  { id: 'roof', label: 'BATTLEMENTS (4)', y: 128, height: 108, zone: 'spires' },
  { id: 'weeping', label: 'WEEPING (3)', y: 238, height: 108, zone: 'spires' },
  { id: 'court', label: 'COURT (2)', y: 348, height: 108, zone: 'spires' },
  {
    id: 'main',
    label: 'COURTYARD & MAIN FLOOR (1)',
    y: 458,
    height: 208,
    zone: 'main_floor',
  },
  { id: 'dungeons', label: 'LARDERS & DUNGEONS (B1–B2)', y: 668, height: 186, zone: 'dungeons' },
  { id: 'crypts', label: 'CATACOMBS & CRYPTS (B3)', y: 856, height: 96, zone: 'crypts' },
];

export interface MapNodeCoord {
  x: number;
  y: number;
  shortLabel: string;
}

export interface ViewBoxRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Hand-spaced vertical cross-section coordinates for all 46 Castle Ravenloft rooms.
 * Hubs (K18, K20, K21, K61) sit along consistent columns to minimize vertical crossing.
 */
export const MAP_NODE_COORDS: Record<string, MapNodeCoord> = {
  // High Peaks (Floor 5, y = 76)
  K58: { x: 185, y: 76, shortLabel: 'Belfry' },
  K57: { x: 355, y: 76, shortLabel: 'Chain Bridge' },
  K56: { x: 525, y: 76, shortLabel: 'Pinnacle' },
  K60: { x: 705, y: 76, shortLabel: 'Tower Peak' },
  K59: { x: 885, y: 76, shortLabel: 'Star Annex' },

  // Battlements & Roof (Floor 4, y = 186)
  K48: { x: 205, y: 186, shortLabel: 'North Roof' },
  K47: { x: 425, y: 186, shortLabel: 'Slate Roof' },
  K49: { x: 640, y: 186, shortLabel: 'South Watch' },
  K50: { x: 855, y: 186, shortLabel: 'Wall-Walk' },

  // Rooms of Weeping (Floor 3, y = 296)
  K35: { x: 335, y: 296, shortLabel: 'Tapestry Hall' },
  K36: { x: 545, y: 296, shortLabel: 'Escher Salon' },
  K37: { x: 760, y: 296, shortLabel: 'Study & Bed' },

  // Court of the Count (Floor 2, y = 406)
  K23: { x: 165, y: 406, shortLabel: 'Servants' },
  K25: { x: 355, y: 406, shortLabel: 'Audience' },
  K27: { x: 545, y: 406, shortLabel: 'Gallery' },
  K26: { x: 730, y: 406, shortLabel: 'Guards' },
  K30: { x: 905, y: 406, shortLabel: 'Accountant' },

  // Courtyard & Main Floor — Row 1 (y = 516)
  K2: { x: 110, y: 516, shortLabel: 'Gate Towers' },
  K1: { x: 230, y: 516, shortLabel: 'Front Gates' },
  K7: { x: 360, y: 516, shortLabel: 'Entryway' },
  K8: { x: 485, y: 516, shortLabel: 'Gargoyles' },
  K19: { x: 610, y: 516, shortLabel: 'Grand Land.' },
  K18: { x: 735, y: 516, shortLabel: 'High Stair' },
  K20: { x: 860, y: 516, shortLabel: 'Heart Spine' },
  K21: { x: 978, y: 516, shortLabel: 'South Stair' },

  // Courtyard & Main Floor — Row 2 (y = 616)
  K6: { x: 110, y: 616, shortLabel: 'Overlook' },
  K4: { x: 230, y: 616, shortLabel: 'Chapel Walk' },
  K3: { x: 350, y: 616, shortLabel: 'Courtyard' },
  K11: { x: 470, y: 616, shortLabel: 'Archers' },
  K9: { x: 590, y: 616, shortLabel: 'Servant Hall' },
  K10: { x: 710, y: 616, shortLabel: 'Dining Hall' },
  K14: { x: 830, y: 616, shortLabel: 'Hall of Faith' },
  K15: { x: 955, y: 616, shortLabel: 'Chapel' },

  // Larders & Dungeons — B1 (y = 724) & B2 (y = 814)
  K62: { x: 165, y: 724, shortLabel: 'Cauldron' },
  K65: { x: 320, y: 724, shortLabel: 'Kitchen' },
  K61: { x: 480, y: 724, shortLabel: 'Deep Hub' },
  K67: { x: 640, y: 724, shortLabel: 'Hall of Bones' },
  K71: { x: 795, y: 724, shortLabel: 'Iron Gate' },
  K72: { x: 950, y: 724, shortLabel: 'Rahadin' },

  K73: { x: 340, y: 814, shortLabel: 'Flooded Cells' },
  K74: { x: 540, y: 814, shortLabel: 'Torture' },
  K78: { x: 740, y: 814, shortLabel: 'Brazier Rm' },

  // Catacombs & Crypts — B3 (y = 910)
  K84: { x: 275, y: 910, shortLabel: 'Catacombs' },
  K87: { x: 480, y: 910, shortLabel: 'Royal Tomb' },
  K86: { x: 685, y: 910, shortLabel: 'Strahd Tomb' },
  K88: { x: 895, y: 910, shortLabel: 'Sergei ★' },
};

function clampViewBox(vb: ViewBoxRect): ViewBoxRect {
  const w = Math.max(240, Math.min(MAP_WIDTH, vb.w));
  const h = Math.max(200, Math.min(MAP_HEIGHT, vb.h));
  const x = Math.max(0, Math.min(MAP_WIDTH - w, vb.x));
  const y = Math.max(0, Math.min(MAP_HEIGHT - h, vb.y));
  return {
    x: Math.round(x),
    y: Math.round(y),
    w: Math.round(w),
    h: Math.round(h),
  };
}

/** Computes a padded SVG viewBox around a zone (or the full castle for 'all'). */
export function computeZoneViewBox(
  zoneFilter: 'all' | RoomZoneId,
  padding = 72,
): ViewBoxRect {
  if (zoneFilter === 'all') {
    return { x: 0, y: 0, w: MAP_WIDTH, h: MAP_HEIGHT };
  }

  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;

  for (const [id, node] of Object.entries(RAVENLOFT_DATA.nodes)) {
    if (node.zone !== zoneFilter) continue;
    const pt = MAP_NODE_COORDS[id];
    if (!pt) continue;
    minX = Math.min(minX, pt.x - MAP_NODE_WIDTH / 2);
    maxX = Math.max(maxX, pt.x + MAP_NODE_WIDTH / 2);
    minY = Math.min(minY, pt.y - MAP_NODE_HEIGHT / 2);
    maxY = Math.max(maxY, pt.y + MAP_NODE_HEIGHT / 2);
  }

  if (!Number.isFinite(minX)) {
    return { x: 0, y: 0, w: MAP_WIDTH, h: MAP_HEIGHT };
  }

  return clampViewBox({
    x: minX - padding,
    y: minY - padding,
    w: maxX - minX + padding * 2,
    h: maxY - minY + padding * 2,
  });
}

/** Computes a centered SVG viewBox zooming smoothly onto `partyNode`. */
export function computePartyFocusViewBox(
  partyNode: string,
  radiusX = 240,
  radiusY = 200,
): ViewBoxRect {
  const pt = MAP_NODE_COORDS[partyNode];
  if (!pt) return { x: 0, y: 0, w: MAP_WIDTH, h: MAP_HEIGHT };
  return clampViewBox({
    x: pt.x - radiusX,
    y: pt.y - radiusY,
    w: radiusX * 2,
    h: radiusY * 2,
  });
}
