// Head-and-shoulders portraits (24×24) of the people in Act 1's scenes, shown on the scene cards.
// Same method as the unit sprites: shapes, shade(), fixed details, outline().
import { Grid } from './pixelArt';

/** A blank portrait; the card gives it a dark frame. */
function frame(): Grid {
  return new Grid(24, 24);
}

function shoulders(g: Grid, c: string) {
  g.ellipse(12, 23, 10, 6, c);
}

function penn(): Grid {
  const g = frame();
  // A clerk's grey robe, a tonsured head, wire spectacles, a quill behind the ear.
  shoulders(g, 'e');
  g.ellipse(12, 10, 5, 6, 'S');
  g.shade();
  g.line(7, 8, 8, 13, 'c', true).line(17, 8, 16, 13, 'c', true);
  g.rect(9, 10, 2, 1, 'I', true).rect(13, 10, 2, 1, 'I', true).set(11, 10, 'i', true);
  g.set(9, 11, 'k', true).set(14, 11, 'k', true);
  g.line(10, 14, 13, 14, 't', true);
  g.line(17, 5, 19, 11, 'W', true);
  g.line(10, 18, 14, 18, 'E', true);
  return g.outline();
}

function ness(): Grid {
  const g = frame();
  // Nine years old: short dark hair, a rust dress, chalk on her fingers from drawing.
  shoulders(g, 'R');
  g.ellipse(12, 11, 4.4, 5, 'S');
  g.ellipse(12, 7.5, 5, 3.2, 'm');
  g.shade();
  g.rect(7, 8, 1, 5, 'm', true).rect(16, 8, 1, 5, 'm', true);
  g.set(10, 11, 'k', true).set(14, 11, 'k', true);
  g.line(11, 14, 13, 14, 't', true);
  g.rect(4, 20, 3, 2, 'C', true).set(5, 19, 'C', true);
  return g.outline();
}

function mother(): Grid {
  const g = frame();
  // The founder's mother, as you remember her: an old woman with grey hair pinned back under a dark
  // kerchief tied at the nape, a rust shawl crossed at the throat, lines at the eyes and mouth.
  shoulders(g, 'r');
  g.ellipse(12, 11.6, 4.3, 5.2, 'S');
  g.ellipse(12, 6.4, 6, 3.4, 'x');
  g.shade();
  // The kerchief's knot at the side.
  g.rect(17, 7, 2, 2, 'r', true);
  // Grey hair showing at the temples, below the kerchief.
  g.rect(7, 8, 1, 5, 'c', true).rect(16, 9, 1, 4, 'c', true).line(8, 8, 9, 8, 'c', true).line(14, 8, 16, 8, 'c', true);
  g.set(10, 11, 'k', true).set(14, 11, 'k', true);
  g.set(9, 10, 's', true).set(15, 10, 's', true);
  g.line(11, 15, 13, 15, 's', true);
  // The shawl crossed at the throat.
  g.line(9, 18, 12, 21, 'x', true).line(15, 18, 12, 21, 'x', true);
  return g.outline();
}

function wren(): Grid {
  const g = frame();
  // Fourteen, a grey shawl, chalk at the throat, her father's jaw.
  shoulders(g, 'e');
  g.ellipse(12, 10.5, 4.6, 5.6, 'S');
  g.ellipse(12, 6.5, 5.6, 3.4, 'm');
  g.shade();
  g.rect(6, 7, 2, 9, 'm', true).rect(16, 7, 2, 9, 'm', true);
  g.set(10, 10, 'k', true).set(14, 10, 'k', true);
  g.line(11, 14, 13, 14, 't', true);
  g.rect(11, 16, 3, 2, 'C', true).set(12, 15, 'c', true);
  return g.outline();
}

function tam(): Grid {
  const g = frame();
  // A young tapper: hood down, a tapping hook over one shoulder.
  shoulders(g, 'L');
  g.ellipse(12, 10.5, 4.6, 5.4, 'S');
  g.ellipse(12, 6.5, 4.8, 2.6, 'L');
  g.shade();
  g.set(10, 10, 'k', true).set(14, 10, 'k', true);
  g.line(11, 14, 13, 14, 't', true);
  g.line(19, 22, 21, 9, 'i', true).line(21, 9, 19, 7, 'I', true);
  g.set(13, 19, 'G', true);
  return g.outline();
}

function brannoc(): Grid {
  const g = frame();
  // A big man in a dark Lantern coat, a beard, a pale square where the badge was cut off.
  g.ellipse(12, 23, 11, 7, 'x');
  g.ellipse(12, 10, 5.2, 6, 'S');
  g.ellipse(12, 14, 4.6, 3, 'm');
  g.shade();
  g.set(10, 9, 'k', true).set(14, 9, 'k', true);
  g.line(8, 7, 16, 7, 'm', true);
  g.rect(15, 19, 3, 3, 'r', true);
  return g.outline();
}

function odile(): Grid {
  const g = frame();
  // Ser Odile Vell: pale hair cropped short, an iron gorget, the Lanterns' gold lamp.
  g.ellipse(12, 23, 10, 6, 'x');
  g.rect(8, 16, 8, 3, 'I');
  g.ellipse(12, 10, 4.4, 5.4, 'S');
  g.ellipse(12, 6.2, 4.8, 2.6, 'B');
  g.shade();
  g.set(10, 10, 'k', true).set(14, 10, 'k', true);
  g.line(11, 13, 13, 13, 't', true);
  g.rect(15, 20, 2, 3, 'G', true).set(15, 19, 'Y', true);
  return g.outline();
}

export const PORTRAITS: Record<string, () => Grid> = { penn, ness, mother, wren, tam, brannoc, odile };

/** Who appears on each scene card. */
export const EVENT_PORTRAIT: Record<string, string> = {
  origin: 'mother',
  keepsake: 'mother',
  arrival: 'penn',
  foundling: 'ness',
  tamAsk: 'tam',
  skim: 'wren',
  deserter: 'brannoc',
  lanternsFirst: 'odile',
  leak: 'brannoc',
  brannocFate: 'brannoc',
  pennLedger: 'penn',
};

export const PORTRAIT_NAMES: Record<string, string> = {
  penn: 'Brother Mattias Penn',
  ness: 'Ness, your daughter',
  mother: 'Your mother, two days buried',
  wren: 'Wren Coyle',
  tam: 'Tam Coyle',
  brannoc: 'Brannoc Reede',
  odile: 'Ser Odile Vell',
};
