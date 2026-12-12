import type { GraphEdge, NpcSeed, RavenloftData, RoomNode } from './types.js';

const NODES: Record<string, RoomNode> = {
  // --- Courtyard ---
  K1: {
    id: 'K1',
    name: 'Front Courtyard Gates',
    zone: 'courtyard',
    floor: 'Courtyard',
    description:
      'Shattered iron gates and wet drawbridge chains overlooking the mist-wrapped approach. Twin statues crouch atop the piers.',
  },
  K2: {
    id: 'K2',
    name: 'Gatehouse & Drawbridge Towers',
    zone: 'courtyard',
    floor: 'Courtyard',
    description:
      'Cramped guard slits flanking the castle entry above the drawbridge chains and portcullis winch.',
  },
  K3: {
    id: 'K3',
    name: 'Servants’ Courtyard',
    zone: 'courtyard',
    floor: 'Courtyard',
    description:
      'Rain-slick cobblestones bordered by black carriage ruts, looming gargoyles, and towering keep walls.',
  },
  K4: {
    id: 'K4',
    name: 'Chapel Garden Walk',
    zone: 'courtyard',
    floor: 'Courtyard',
    description:
      'Overgrown courtyard path hugging the Chapel buttresses toward the Overlook balcony.',
  },
  K6: {
    id: 'K6',
    name: 'Overlook Parapet',
    zone: 'courtyard',
    floor: 'Courtyard',
    description:
      'Low waist-high stone wall dropping a thousand feet straight down through cold fog to Barovia Village.',
  },

  // --- Main Floor ---
  K7: {
    id: 'K7',
    name: 'Main Entryway Vestibule',
    zone: 'main_floor',
    floor: 'Main Floor',
    description:
      'Ten-foot-tall bronze doors stand slightly ajar; cold torchlight flickers against damp plaster.',
  },
  K8: {
    id: 'K8',
    name: 'Great Entry / Gargoyle Hall',
    zone: 'main_floor',
    floor: 'Main Floor',
    description:
      'Vaulted marbled hall beneath eight crouched stone gargoyles watching every visitor from high ledges.',
  },
  K9: {
    id: 'K9',
    name: 'Guest & Servants’ Hall',
    zone: 'main_floor',
    floor: 'Main Floor',
    description:
      'Soot-darkened corridor beside the entry linking the carriage way, kitchens, and dining gallery.',
  },
  K10: {
    id: 'K10',
    name: 'Dining Hall',
    zone: 'main_floor',
    floor: 'Main Floor',
    description:
      'Magnificent arched hall with a feast set beneath crystal chandeliers and a black pipe organ humming faintly.',
  },
  K11: {
    id: 'K11',
    name: 'South Archers’ Post',
    zone: 'main_floor',
    floor: 'Main Floor',
    description:
      'Dusty arrow-slit post commanding views over the front gates and south stair landing.',
  },
  K14: {
    id: 'K14',
    name: 'Hall of Faith',
    zone: 'main_floor',
    floor: 'Main Floor',
    description:
      'Sober processional nave with faded Morninglord iconography cracked by creeping rot.',
  },
  K15: {
    id: 'K15',
    name: 'Chapel of Ravenloft',
    zone: 'main_floor',
    floor: 'Main Floor',
    description:
      'High stained-glass windows, splintered oak pews, and a blood-stained altar hiding a secret descent below.',
  },
  K18: {
    id: 'K18',
    name: 'High Tower Staircase',
    zone: 'main_floor',
    floor: 'Vertical Hub (1–5)',
    description:
      'Narrow spiral staircase ascending the High Tower from the chapel gallery up to the spires and down toward the larders.',
  },
  K19: {
    id: 'K19',
    name: 'Grand Landing',
    zone: 'main_floor',
    floor: 'Main Floor',
    description:
      'Broad red-carpeted landing branching into upper Audience Hall stairs, the Heart tower, and lower basement steps.',
  },
  K20: {
    id: 'K20',
    name: 'Heart of Sorrow Spine',
    zone: 'main_floor',
    floor: 'Vertical Hub (1–5)',
    description:
      'Dizzying hollow tower shaft coiled by slick stone stairs; crimson light pulses from the Crystal Heart high above.',
  },
  K21: {
    id: 'K21',
    name: 'South Tower Staircase',
    zone: 'main_floor',
    floor: 'Vertical Hub (B–4)',
    description:
      'Steep corkscrew stair threading between main floor halls, upper studies, castle roofs, and the dungeons below.',
  },

  // --- Upper Floors & Spires ---
  K23: {
    id: 'K23',
    name: 'Servants’ Quarters',
    zone: 'spires',
    floor: 'Court Floor (2)',
    description:
      'Threadbare straw mattresses and web-hung floorboards situated directly above the boiling larder below.',
  },
  K25: {
    id: 'K25',
    name: 'Audience Hall / Court of the Count',
    zone: 'spires',
    floor: 'Court Floor (2)',
    description:
      'High-backed crimson throne facing velvet curtains and an eerie mirror gallery above the main floor.',
  },
  K26: {
    id: 'K26',
    name: 'Guards’ Quarters',
    zone: 'spires',
    floor: 'Court Floor (2)',
    description:
      'Broken halberds, rusted breastplates, and stone bunks flanking the South Tower stairs.',
  },
  K27: {
    id: 'K27',
    name: 'King’s Hallway',
    zone: 'spires',
    floor: 'Court Floor (2)',
    description:
      'Gallery of Barovian noble portraits whose glass eyes follow movement along the crimson runner.',
  },
  K30: {
    id: 'K30',
    name: 'King’s Accountant’s Office',
    zone: 'spires',
    floor: 'Court Floor (2)',
    description:
      'Ledgers of centuries-old blood taxes stacked beside an iron strongbox and concealed upper stair.',
  },
  K35: {
    id: 'K35',
    name: 'King’s Gallery & Tapestry Hall',
    zone: 'spires',
    floor: 'Rooms of Weeping (3)',
    description:
      'Torn crimson tapestries masking arrow-slit balconies between the towers.',
  },
  K36: {
    id: 'K36',
    name: 'Escher’s Salon / Dining Alcove',
    zone: 'spires',
    floor: 'Rooms of Weeping (3)',
    description:
      'Velvet divans, half-empty crystal decanters, and tall lancet windows staring into the tempest.',
  },
  K37: {
    id: 'K37',
    name: 'Study & Master Bedroom',
    zone: 'spires',
    floor: 'Rooms of Weeping (3)',
    description:
      'Wall-to-wall arcane library with hearth portrait of Tatyana, fireplace secret door, and draped black silk bed.',
  },
  K47: {
    id: 'K47',
    name: 'Castle Roof Walkways',
    zone: 'spires',
    floor: 'Battlements (4)',
    description:
      'Gargoyle-lined slate roofs swept by freezing gale winds between the High and South spires.',
  },
  K48: {
    id: 'K48',
    name: 'North Tower Roof',
    zone: 'spires',
    floor: 'Battlements (4)',
    description:
      'Exposed crenellations overlooking the front gatehouse with cracked mortar and bat roosts.',
  },
  K49: {
    id: 'K49',
    name: 'South Tower Watch',
    zone: 'spires',
    floor: 'Battlements (4)',
    description:
      'High turret platform scanning the mountain pass and Svalich road below.',
  },
  K50: {
    id: 'K50',
    name: 'Turret Wall-Walk',
    zone: 'spires',
    floor: 'Battlements (4)',
    description:
      'Narrow stone bridge connecting the roof parapets directly to the South Tower stairs.',
  },
  K56: {
    id: 'K56',
    name: 'Pinnacle Ascent',
    zone: 'spires',
    floor: 'High Peaks (5)',
    description:
      'Steep exposed spiral wrapping around the upper shaft above the Heart of Sorrow.',
  },
  K57: {
    id: 'K57',
    name: 'Bridge of Chains',
    zone: 'spires',
    floor: 'High Peaks (5)',
    description:
      'Storm-tossed iron walkway spanning empty night sky between the central spire and north belfry.',
  },
  K58: {
    id: 'K58',
    name: 'North Tower Belfry',
    zone: 'spires',
    floor: 'High Peaks (5)',
    description:
      'Massive hairline-cracked bronze bell looming above rotting rafters and circling stirges.',
  },
  K59: {
    id: 'K59',
    name: 'High Tower Library Annex',
    zone: 'spires',
    floor: 'High Peaks (5)',
    description:
      'Frost-coated observatory shelves stacked with tarnished astrolabes and star charts.',
  },
  K60: {
    id: 'K60',
    name: 'High Tower Peak',
    zone: 'spires',
    floor: 'High Peaks (5)',
    description:
      'Highest lightning-split stone peak of Castle Ravenloft where cold clouds shred past the spire.',
  },

  // --- Larders & Dungeons ---
  K61: {
    id: 'K61',
    name: 'Elevator & Deep Stair Hub',
    zone: 'dungeons',
    floor: 'Larders & Dungeons (B1)',
    description:
      'Counterweight shaft trap junction and slick cellar steps linking the main keep to the kitchens, dungeons, and catacombs.',
  },
  K62: {
    id: 'K62',
    name: 'Witches’ Cauldron Larder',
    zone: 'dungeons',
    floor: 'Larders (B1)',
    description:
      'Thick green steam rises from an iron cauldron beside bundled herbs and scuttling shadows.',
  },
  K65: {
    id: 'K65',
    name: 'Cold Kitchen & Larder',
    zone: 'dungeons',
    floor: 'Larders (B1)',
    description:
      'Rusted cleavers, salt casks, and dumbwaiter shafts feeding up to the Dining Hall.',
  },
  K67: {
    id: 'K67',
    name: 'Hall of Bones',
    zone: 'dungeons',
    floor: 'Dungeons (B1)',
    description:
      'Ribbed vaults and flagstones inlaid with thousands of bleached skulls staring from the mortar.',
  },
  K71: {
    id: 'K71',
    name: 'Warden’s Iron Gate',
    zone: 'dungeons',
    floor: 'Dungeons (B1)',
    description:
      'Heavy barred gatehouse controlling passage from the Hall of Bones into Rahadin’s wing.',
  },
  K72: {
    id: 'K72',
    name: 'Rahadin’s Office',
    zone: 'dungeons',
    floor: 'Dungeons (B1)',
    description:
      'Austere ebony desk, wax seals, and meticulous campaign ledgers; faint wails of the dead drift behind him.',
  },
  K73: {
    id: 'K73',
    name: 'Flooded Dungeon & Cells',
    zone: 'dungeons',
    floor: 'Sub-Dungeon (B2)',
    description:
      'Black thigh-deep freezing water filling sunken prison rows beneath sagging rusted chains.',
  },
  K74: {
    id: 'K74',
    name: 'Flooded Torture Chamber',
    zone: 'dungeons',
    floor: 'Sub-Dungeon (B2)',
    description:
      'Submerged iron maiden and creaking wooden rack masking a hidden seam into the Brazier Room.',
  },
  K78: {
    id: 'K78',
    name: 'Brazier Room',
    zone: 'dungeons',
    floor: 'Sub-Dungeon (B2)',
    description:
      'Giant sand-filled hourglass ticking beside a glowing white-flame teleportation brazier and colored stones.',
  },

  // --- Crypts ---
  K84: {
    id: 'K84',
    name: 'Catacombs Hub',
    zone: 'crypts',
    floor: 'Crypts (B3)',
    description:
      'Choking floor mist swirling past dozens of sealed family vaults beneath dripping stone arches.',
  },
  K86: {
    id: 'K86',
    name: 'Strahd’s Tomb',
    zone: 'crypts',
    floor: 'Crypts (B3)',
    description:
      'Black marble sarcophagus packed with native earth; three consort alcoves wait silently in the dark.',
  },
  K87: {
    id: 'K87',
    name: 'King Barov & Queen Ravenovia’s Tomb',
    zone: 'crypts',
    floor: 'Crypts (B3)',
    description:
      'Solemn twin marble sarcophagi guarded by iron sconces just beside the black vault.',
  },
  K88: {
    id: 'K88',
    name: 'Sergei’s Tomb',
    zone: 'crypts',
    floor: 'Crypts (B3)',
    description:
      'Tarokka Finale: Warm ivory alcove where Sergei von Zarovich rests untouched by the creeping gloom.',
    isFinale: true,
  },
};

const EDGES: GraphEdge[] = [
  // Courtyard
  { from: 'K1', to: 'K2', type: 'normal', bidirectional: true, label: 'Gatehouse stair' },
  { from: 'K1', to: 'K3', type: 'normal', bidirectional: true, label: 'Main driveway' },
  { from: 'K2', to: 'K3', type: 'normal', bidirectional: true, label: 'Courtyard arch' },
  { from: 'K3', to: 'K4', type: 'normal', bidirectional: true, label: 'Chapel garden path' },
  { from: 'K4', to: 'K6', type: 'normal', bidirectional: true, label: 'Overlook arch' },

  // Courtyard <-> Main Floor
  { from: 'K3', to: 'K7', type: 'normal', bidirectional: true, label: 'Bronze main doors' },
  { from: 'K4', to: 'K14', type: 'locked', bidirectional: true, label: 'Side chapel doors' },

  // Main Floor
  { from: 'K7', to: 'K8', type: 'normal', bidirectional: true, label: 'Foyer archway' },
  { from: 'K7', to: 'K11', type: 'normal', bidirectional: true, label: 'South embrasure hall' },
  { from: 'K8', to: 'K9', type: 'normal', bidirectional: true, label: 'North service door' },
  { from: 'K8', to: 'K10', type: 'normal', bidirectional: true, label: 'Dining hall doors' },
  { from: 'K8', to: 'K14', type: 'normal', bidirectional: true, label: 'Faith corridor' },
  { from: 'K8', to: 'K19', type: 'normal', bidirectional: true, label: 'Grand archway' },
  { from: 'K9', to: 'K10', type: 'normal', bidirectional: true, label: 'Serving passage' },
  { from: 'K10', to: 'K21', type: 'stairs', bidirectional: true, label: 'South Tower access' },
  { from: 'K11', to: 'K21', type: 'stairs', bidirectional: true, label: 'Tower landing door' },
  { from: 'K14', to: 'K15', type: 'normal', bidirectional: true, label: 'Chapel doors' },
  { from: 'K15', to: 'K18', type: 'locked', bidirectional: true, label: 'High Tower door' },
  { from: 'K19', to: 'K18', type: 'stairs', bidirectional: true, label: 'High Tower landing' },
  { from: 'K19', to: 'K20', type: 'stairs', bidirectional: true, label: 'Heart Spire arch' },
  { from: 'K19', to: 'K21', type: 'stairs', bidirectional: true, label: 'South stair gallery' },

  // Upper Floor (Floor 2) & Vertical Stair Hubs
  { from: 'K18', to: 'K25', type: 'stairs', bidirectional: true, label: 'Court spiral exit' },
  { from: 'K20', to: 'K25', type: 'stairs', bidirectional: true, label: 'Throne gallery door' },
  { from: 'K21', to: 'K26', type: 'stairs', bidirectional: true, label: 'Guards’ landing' },
  { from: 'K25', to: 'K23', type: 'normal', bidirectional: true, label: 'Servants’ door' },
  { from: 'K25', to: 'K27', type: 'normal', bidirectional: true, label: 'Portrait gallery' },
  { from: 'K26', to: 'K27', type: 'normal', bidirectional: true, label: 'Corridor arch' },
  { from: 'K27', to: 'K30', type: 'locked', bidirectional: true, label: 'Vault ledger door' },
  { from: 'K30', to: 'K20', type: 'stairs', bidirectional: true, label: 'Secret spire landing' },

  // Floor 3 — Rooms of Weeping
  { from: 'K18', to: 'K35', type: 'stairs', bidirectional: true, label: 'Tapestry stair landing' },
  { from: 'K20', to: 'K35', type: 'stairs', bidirectional: true, label: 'Spire gallery exit' },
  { from: 'K35', to: 'K36', type: 'normal', bidirectional: true, label: 'Salon doors' },
  { from: 'K35', to: 'K37', type: 'normal', bidirectional: true, label: 'Master suite doors' },
  { from: 'K36', to: 'K37', type: 'normal', bidirectional: true, label: 'Private study arch' },
  { from: 'K37', to: 'K30', type: 'secret', bidirectional: true, label: 'Hearth secret drop' },
  { from: 'K37', to: 'K21', type: 'stairs', bidirectional: true, label: 'South stair passage' },

  // Floor 4 — Roof & Battlements
  { from: 'K20', to: 'K47', type: 'stairs', bidirectional: true, label: 'Roof hatchway' },
  { from: 'K18', to: 'K47', type: 'stairs', bidirectional: true, label: 'Upper parapet door' },
  { from: 'K21', to: 'K50', type: 'stairs', bidirectional: true, label: 'Turret stairs' },
  { from: 'K47', to: 'K48', type: 'normal', bidirectional: true, label: 'North wall-walk' },
  { from: 'K47', to: 'K49', type: 'normal', bidirectional: true, label: 'South wall-walk' },
  { from: 'K49', to: 'K50', type: 'normal', bidirectional: true, label: 'Battlement steps' },
  { from: 'K48', to: 'K2', type: 'stairs', bidirectional: true, label: 'Gate tower drop stair' },

  // Floor 5 — High Peaks
  { from: 'K20', to: 'K56', type: 'stairs', bidirectional: true, label: 'Pinnacle ascent' },
  { from: 'K18', to: 'K59', type: 'stairs', bidirectional: true, label: 'High Tower top' },
  { from: 'K56', to: 'K57', type: 'normal', bidirectional: true, label: 'Chain catwalk' },
  { from: 'K56', to: 'K60', type: 'stairs', bidirectional: true, label: 'Spire crest climb' },
  { from: 'K57', to: 'K58', type: 'normal', bidirectional: true, label: 'Belfry arch' },
  { from: 'K59', to: 'K60', type: 'normal', bidirectional: true, label: 'Observatory bridge' },

  // Basement / Larders & Dungeons
  { from: 'K19', to: 'K61', type: 'stairs', bidirectional: true, label: 'Lower keep descent' },
  { from: 'K18', to: 'K62', type: 'stairs', bidirectional: true, label: 'Kitchen spiral stair' },
  { from: 'K9', to: 'K65', type: 'stairs', bidirectional: true, label: 'Servants’ larder stair' },
  { from: 'K61', to: 'K62', type: 'normal', bidirectional: true, label: 'Larder passage' },
  { from: 'K61', to: 'K65', type: 'normal', bidirectional: true, label: 'Pantry corridor' },
  { from: 'K62', to: 'K65', type: 'normal', bidirectional: true, label: 'Dumbwaiter hall' },
  { from: 'K61', to: 'K67', type: 'stairs', bidirectional: true, label: 'Deep ossuary stairs' },
  { from: 'K21', to: 'K74', type: 'stairs', bidirectional: true, label: 'South stair bottom' },
  { from: 'K67', to: 'K71', type: 'normal', bidirectional: true, label: 'Dungeon gate corridor' },
  { from: 'K71', to: 'K72', type: 'locked', bidirectional: true, label: 'Rahadin’s iron door' },
  { from: 'K71', to: 'K73', type: 'stairs', bidirectional: true, label: 'Flooded steps' },
  { from: 'K73', to: 'K74', type: 'normal', bidirectional: true, label: 'Submerged hall' },
  { from: 'K74', to: 'K78', type: 'secret', bidirectional: true, label: 'Secret prison panel' },
  { from: 'K67', to: 'K78', type: 'locked', bidirectional: true, label: 'Brazier iron seal' },

  // Crypts
  { from: 'K61', to: 'K84', type: 'stairs', bidirectional: true, label: 'Slide / deep stair to crypts' },
  { from: 'K78', to: 'K84', type: 'stairs', bidirectional: true, label: 'Crypt side stair' },
  { from: 'K15', to: 'K84', type: 'secret', bidirectional: true, label: 'Altar secret spiral' },
  { from: 'K84', to: 'K86', type: 'locked', bidirectional: true, label: 'Sealed tomb doors' },
  { from: 'K84', to: 'K87', type: 'normal', bidirectional: true, label: 'Royal tomb archway' },
  { from: 'K84', to: 'K88', type: 'normal', bidirectional: true, label: 'Sergei’s vault arch' },
  { from: 'K86', to: 'K88', type: 'secret', bidirectional: true, label: 'Hidden crypt wall seam' },

  // Strahd Phasing Lair Actions (10 tactical cross-floor / crypt shortcuts)
  { from: 'K10', to: 'K86', type: 'phase', bidirectional: true, label: 'Phase floor drop to Tomb' },
  { from: 'K10', to: 'K37', type: 'phase', bidirectional: true, label: 'Phase wall up to Study' },
  { from: 'K14', to: 'K84', type: 'phase', bidirectional: true, label: 'Phase floor to Catacombs' },
  { from: 'K20', to: 'K86', type: 'phase', bidirectional: true, label: 'Phase shaft to Tomb' },
  { from: 'K25', to: 'K37', type: 'phase', bidirectional: true, label: 'Phase ceiling to Suite' },
  { from: 'K37', to: 'K86', type: 'phase', bidirectional: true, label: 'Phase keep down to Tomb' },
  { from: 'K47', to: 'K20', type: 'phase', bidirectional: true, label: 'Phase roof into Heart Spire' },
  { from: 'K60', to: 'K86', type: 'phase', bidirectional: true, label: 'Phase pinnacle down to Crypts' },
  { from: 'K72', to: 'K86', type: 'phase', bidirectional: true, label: 'Phase stone to Master’s Tomb' },
  { from: 'K78', to: 'K88', type: 'phase', bidirectional: true, label: 'Phase vault into Sergei’s Tomb' },
];

const NPCS: NpcSeed[] = [
  {
    id: 'strahd',
    name: 'Strahd von Zarovich',
    title: 'Master of Ravenloft',
    node: 'K10',
    homeNode: 'K86',
    lastStandNode: 'K88',
    speed: 2,
    capabilities: ['normal', 'stairs', 'locked', 'secret', 'phase'],
    patrolRoute: ['K10', 'K20', 'K37', 'K86'],
    guard: null,
  },
  {
    id: 'rahadin',
    name: 'Rahadin',
    title: 'Dusk Elf Chamberlain',
    node: 'K72',
    homeNode: 'K72',
    lastStandNode: null,
    speed: 1,
    capabilities: ['normal', 'stairs', 'locked', 'secret'],
    patrolRoute: ['K72', 'K67', 'K25', 'K10', 'K14'],
    guard: null,
  },
  {
    id: 'ludmilla',
    name: 'Ludmilla Vilisevic',
    title: 'Consort — Heart Guardian',
    node: 'K20',
    homeNode: 'K20',
    lastStandNode: null,
    speed: 1,
    capabilities: ['normal', 'stairs', 'locked', 'secret'],
    patrolRoute: ['K20', 'K19', 'K25'],
    guard: { anchor: 'K20', radius: 1, breakOnEndgame: false },
  },
  {
    id: 'volenta',
    name: 'Volenta Popofsky',
    title: 'Consort — Crypt Warden',
    node: 'K86',
    homeNode: 'K86',
    lastStandNode: null,
    speed: 1,
    capabilities: ['normal', 'stairs', 'locked', 'secret'],
    patrolRoute: ['K86', 'K84'],
    guard: { anchor: 'K86', radius: 1, breakOnEndgame: true },
  },
  {
    id: 'anastrasya',
    name: 'Anastrasya Karelova',
    title: 'Consort — Aristocrat Hunter',
    node: 'K25',
    homeNode: 'K84',
    lastStandNode: null,
    speed: 1,
    capabilities: ['normal', 'stairs', 'locked', 'secret'],
    patrolRoute: ['K25', 'K19', 'K10', 'K15'],
    guard: null,
  },
  {
    id: 'escher',
    name: 'Escher',
    title: 'Vampire Consort — Spire Watch',
    node: 'K49',
    homeNode: 'K36',
    lastStandNode: null,
    speed: 1,
    capabilities: ['normal', 'stairs', 'locked', 'secret'],
    patrolRoute: ['K49', 'K47', 'K36', 'K35'],
    guard: null,
  },
];

export const RAVENLOFT_DATA: RavenloftData = {
  config: {
    noiseDecayTicks: 3,
    defaultCooldownTicks: 2,
  },
  zones: ['courtyard', 'main_floor', 'spires', 'dungeons', 'crypts', 'combat'],
  nodes: NODES,
  edges: EDGES,
  npcs: NPCS,
};
