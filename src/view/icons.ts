// Small pixel icons for Lantern Gate: faction sigils, charter seals, an ichor drop.
// Same palette and Grid as the sprites, so the page and the board look like one game.
import { Grid, gridUrl } from './pixelArt';

function drop(): Grid {
  const g = new Grid(12, 12);
  // A drop of ichor: the Church's sigil and the game's money.
  for (let y = 1; y <= 10; y++) {
    const half = y < 5 ? (y - 1) * 0.7 : 3.6 - Math.max(0, y - 8) * 1.2;
    g.rect(Math.round(6 - half), y, Math.max(1, Math.round(half * 2)), 1, 'G');
  }
  g.shade();
  g.set(4, 6, 'Y', true).set(4, 7, 'Y', true);
  return g.outline();
}

function pike(): Grid {
  const g = new Grid(12, 12);
  // The Barons: an iron pike-head over a tapping hook.
  g.line(6, 3, 6, 11, 'L');
  g.rect(5, 0, 3, 4, 'I');
  g.line(3, 8, 9, 8, 'i');
  g.shade();
  g.set(6, 0, 'W', true);
  return g.outline();
}

function hand(): Grid {
  const g = new Grid(12, 12);
  // The Pilgrims: an open chalk hand, raised.
  g.rect(3, 5, 6, 5, 'C');
  for (const x of [3, 5, 7]) g.rect(x, 1, 1, 4, 'C');
  g.rect(9, 4, 1, 3, 'C');
  g.shade();
  g.set(6, 7, 'U', true);
  return g.outline();
}

function seal(state: 'held' | 'lost' | 'open'): () => Grid {
  return () => {
    const g = new Grid(14, 14);
    if (state === 'open') {
      // An empty place for a seal: a faint ring.
      for (let a = 0; a < 24; a += 2) {
        const t = (a / 24) * Math.PI * 2;
        g.set(Math.round(7 + Math.cos(t) * 5), Math.round(7 + Math.sin(t) * 5), 'E', true);
      }
      return g;
    }
    g.ellipse(7, 7, 5.6, 5.6, state === 'held' ? 'R' : 'e');
    g.shade();
    if (state === 'held') {
      g.ellipse(7, 7, 2, 2, 'G', true);
      g.set(7, 7, 'Y', true);
    } else g.line(3, 4, 11, 10, 'k', true).line(4, 10, 8, 6, 'k', true);
    return g.outline();
  };
}

export const ICONS = {
  ichor: () => gridUrl('icon-ichor', drop),
  church: () => gridUrl('icon-church', drop),
  barons: () => gridUrl('icon-barons', pike),
  pilgrims: () => gridUrl('icon-pilgrims', hand),
  sealHeld: () => gridUrl('icon-seal-held', seal('held')),
  sealLost: () => gridUrl('icon-seal-lost', seal('lost')),
  sealOpen: () => gridUrl('icon-seal-open', seal('open')),
};

export const ICON_GRIDS = { drop, pike, hand, sealHeld: seal('held'), sealLost: seal('lost'), sealOpen: seal('open') };
