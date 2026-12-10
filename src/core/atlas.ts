// Where Act 1's places lie on the Limb, the Sleeper's foreleg, and the road the company has taken
// across it. The geography is recorded in the World Bible ("The map of the Limb"); positions are on
// a 240×128 map, Lantern Gate at the top of the Long Wound and the way down to the Gut at its foot.
import { ACT_1, BRANCHES, STORY, type StoryId } from './act1';
import type { CampaignState } from './campaign';

export type PlaceId =
  | 'gate'
  | 'ledges'
  | 'steps'
  | 'holdfast'
  | 'hollow'
  | 'lines'
  | 'lowerLines'
  | 'lanternRoad'
  | 'gallery'
  | 'shrine'
  | 'limbRoad'
  | 'split';

export interface Place {
  name: string;
  x: number;
  y: number;
  /** Which side of the marker its label sits. */
  label: 'left' | 'right' | 'above' | 'below';
  /** Where the label sits on a narrow screen, if somewhere else. */
  labelNarrow?: 'left' | 'right' | 'above' | 'below';
  /** One line for the map's tooltip. */
  blurb: string;
}

export const MAP_W = 240;
export const MAP_H = 128;

export const PLACES: Record<PlaceId, Place> = {
  gate: { name: 'Lantern Gate', x: 24, y: 18, label: 'right', blurb: 'The Church\'s Tithe-house at the top of the Wound, lit day and night. The Ledger is kept here, and Ness waits here.' },
  ledges: { name: 'The Tapping Ledges', x: 54, y: 37, label: 'below', blurb: 'Coyle\'s terraces cut into the upper Wound, pits along every edge.' },
  steps: { name: 'The Bleeding Steps', x: 34, y: 54, label: 'left', blurb: 'Old terraces below the gate, worked out and left to scab over.' },
  holdfast: { name: 'Coyle\'s holdfast', x: 96, y: 14, label: 'right', blurb: 'Baron Coyle\'s walled house on the north rim, his barrels in the cellars.' },
  hollow: { name: 'Rib Hollow', x: 92, y: 52, label: 'below', blurb: 'A hollow under an arching rib, on the road to the shrine.' },
  lines: { name: 'The tapping lines', x: 122, y: 40, label: 'above', blurb: 'Scaffolds and valves where Coyle\'s men bleed the Wound.' },
  lowerLines: { name: 'The lower lines', x: 140, y: 62, label: 'left', blurb: 'The deepest terraces Coyle\'s tappers still work.' },
  lanternRoad: { name: 'The Lantern road', x: 70, y: 100, label: 'right', blurb: 'The cart road along the south rim, through scrub that grows on scar.' },
  gallery: { name: 'The Quieted gallery', x: 152, y: 96, label: 'below', blurb: 'A passage below the shrine, lined with pilgrims gone to chalk.' },
  shrine: { name: 'The Pilgrim shrine', x: 176, y: 70, label: 'right', labelNarrow: 'below', blurb: 'Where the Chalk Mother sang the Quiet into the tapping lines.' },
  limbRoad: { name: 'The Limb road', x: 206, y: 108, label: 'left', blurb: 'The road off the Limb, the only way out that isn\'t down.' },
  split: { name: 'The Spasm split', x: 214, y: 84, label: 'above', blurb: 'Where the great Spasm tore the Limb open, and the way down to the Gut.' },
};

/** Which place each battle map stands for. */
export const MAP_PLACE: Record<string, PlaceId> = {
  'tapping-ledges': 'ledges',
  'bleeding-steps': 'steps',
  'rib-hollow': 'hollow',
  'coyles-holdfast': 'holdfast',
  'lantern-road': 'lanternRoad',
  'tapping-lines': 'lines',
  'tapping-lines-lower': 'lowerLines',
  'quieted-gallery': 'gallery',
  'pilgrim-shrine': 'shrine',
  'limb-road': 'limbRoad',
  'spasm-split': 'split',
};

/** The Long Wound's course across the map, from the gate down to the way into the Gut. */
export const WOUND: [number, number][] = [
  [22, 22],
  [40, 30],
  [58, 40],
  [80, 48],
  [104, 50],
  [126, 54],
  [150, 64],
  [176, 72],
  [200, 80],
  [218, 92],
  [230, 112],
  [236, 128],
];

/** One battle on the company's road. */
export interface TrailStop {
  place: PlaceId;
  title: string;
  day: number;
  story?: StoryId;
}

export const placeOfMap = (mapId: string): PlaceId => MAP_PLACE[mapId] ?? 'steps';
export const placeOfStory = (id: StoryId): PlaceId => placeOfMap(STORY[id].mapId);

/**
 * The battles the company has fought, in order. Recorded as they happen; for a save from before
 * the trail was kept, worked out from the script and the roads chosen (optional work is left out).
 */
export function trailOf(c: CampaignState): TrailStop[] {
  if (c.trail) return c.trail;
  const out: TrailStop[] = [];
  ACT_1.forEach((st, i) => {
    if (i >= c.step) return;
    if (st.kind === 'story' && (!st.when || st.when(c.flags))) out.push({ place: placeOfStory(st.id), title: STORY[st.id].title, day: 0, story: st.id });
    if (st.kind === 'branch') {
      const road = BRANCHES[st.id].roads.find((r) => c.flags[r.flag]);
      if (road?.story) out.push({ place: placeOfStory(road.story), title: STORY[road.story].title, day: 0, story: road.story });
    }
  });
  return out;
}

export type PlaceState = 'visited' | 'next' | 'ahead' | 'passed';

/**
 * What each place means to the company now: been there, going there next, somewhere the act may
 * still lead, or a road it passed by. Places off the company's script stay unmarked.
 */
export function placeStates(c: CampaignState): Partial<Record<PlaceId, PlaceState>> {
  const out: Partial<Record<PlaceId, PlaceState>> = { gate: 'visited' };
  const rank: Record<PlaceState, number> = { passed: 0, ahead: 1, next: 2, visited: 3 };
  const mark = (p: PlaceId, s: PlaceState) => {
    const cur = out[p];
    if (!cur || rank[s] > rank[cur]) out[p] = s;
  };
  for (const t of trailOf(c)) mark(t.place, 'visited');
  // The contracts on offer right now are where the company may go next.
  if (c.phase === 'gate') for (const o of c.offers) mark(placeOfMap(o.mapId), 'next');
  ACT_1.forEach((st, i) => {
    if (st.when && !st.when(c.flags)) return;
    const future = i > c.step || (i === c.step && c.phase !== 'gate');
    if (st.kind === 'story') {
      if (future) mark(placeOfStory(st.id), 'ahead');
    } else if (st.kind === 'branch') {
      for (const r of BRANCHES[st.id].roads) {
        if (!r.story) continue;
        if (future) mark(placeOfStory(r.story), 'ahead');
        else if (i < c.step && !c.flags[r.flag]) mark(placeOfStory(r.story), 'passed');
      }
    }
  });
  return out;
}
