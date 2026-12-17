// The march: between Lantern Gate and a battle, the map of the Limb fills the window and the Tally's
// banner walks the road there (or home again) while the days tick on, under a line or two about the
// walk. A click or a key shows it arrived; a second one goes on. Reduce motion shows it arrived.
import { sound } from '../audio';
import { MAP_H, MAP_W, PLACES, type PlaceId } from '../core/atlas';
import { Grid, gridUrl } from './pixelArt';
import { paintLimb } from './limbMap';

export interface March {
  from: PlaceId;
  to: PlaceId;
  /** Places the company has already fought at, in order, drawn as the road behind it. */
  behind: PlaceId[];
  dayFrom: number;
  dayTo: number;
  heading: string;
  line: string;
}

/** The Tally's banner on its pole (10×16): a red flag with tally marks. */
function bannerSprite(): Grid {
  const g = new Grid(10, 16);
  g.line(1, 1, 1, 15, 'd', true).set(1, 0, 'Y', true);
  g.rect(2, 1, 7, 6, 'r', true).rect(2, 1, 7, 1, 'R', true);
  g.set(8, 7, 'r', true).set(6, 7, 'r', true).set(4, 7, 'r', true);
  for (const x of [3, 4, 5, 6]) g.line(x, 2, x, 5, 'W', true);
  g.line(2, 5, 7, 2, 'W', true);
  return g;
}

const esc = (t: string) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const pct = (x: number, y: number) => `left:${((x / MAP_W) * 100).toFixed(2)}%;top:${((y / MAP_H) * 100).toFixed(2)}%`;

export function playMarch(m: March): Promise<void> {
  const a = PLACES[m.from];
  const b = PLACES[m.to];
  const road = ['gate' as PlaceId, ...m.behind].map((id) => PLACES[id]);
  const root = document.createElement('div');
  root.className = 'march';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', `${m.heading}. ${m.line}`);
  root.innerHTML = `
    <p class="mh-head"><span class="mh-day">Day ${m.dayFrom}</span>${esc(m.heading)}</p>
    <div class="mh-map">
      <img class="mh-art" src="${gridUrl('limb-map', paintLimb)}" alt="">
      <svg class="mh-lines" viewBox="0 0 ${MAP_W} ${MAP_H}" preserveAspectRatio="none" aria-hidden="true">
        ${road.length > 1 ? `<polyline class="behind" points="${road.map((p) => `${p.x},${p.y}`).join(' ')}"/>` : ''}
        <line class="way" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"/>
        <line class="walked" x1="${a.x}" y1="${a.y}" x2="${a.x}" y2="${a.y}"/>
      </svg>
      <span class="mh-place from" style="${pct(a.x, a.y)}"><i></i>${esc(a.name)}</span>
      <span class="mh-place to" style="${pct(b.x, b.y)}"><i></i>${esc(b.name)}</span>
      <img class="mh-banner" src="${gridUrl('tally-banner', bannerSprite)}" alt="" style="${pct(a.x, a.y)}">
    </div>
    <p class="mh-line">${esc(m.line)}</p>
    <p class="sg-skip">Click or press any key</p>`;
  document.body.append(root);
  const banner = root.querySelector<HTMLElement>('.mh-banner')!;
  const walked = root.querySelector<SVGLineElement>('.walked')!;
  const day = root.querySelector<HTMLElement>('.mh-day')!;

  let hurry = document.body.classList.contains('reduce-motion');
  let leave: (() => void) | null = null;
  const onPress = (e: Event) => {
    if (e instanceof KeyboardEvent && ['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (leave) return leave();
    hurry = true;
  };
  const eat = (e: Event) => (e.preventDefault(), e.stopImmediatePropagation());
  window.addEventListener('pointerdown', onPress, true);
  window.addEventListener('keydown', onPress, true);
  window.addEventListener('click', eat, true);

  const place = (t: number) => {
    // Eased, with a little sway as it walks.
    const k = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
    const x = a.x + (b.x - a.x) * k;
    const y = a.y + (b.y - a.y) * k + (t > 0 && t < 1 ? Math.sin(t * 40) * 0.6 : 0);
    banner.setAttribute('style', pct(x, y));
    walked.setAttribute('x2', String(x));
    walked.setAttribute('y2', String(a.y + (b.y - a.y) * k));
    const d = Math.min(m.dayTo, m.dayFrom + Math.floor(k * (m.dayTo - m.dayFrom + 1)));
    day.textContent = `Day ${d}`;
  };

  return (async () => {
    requestAnimationFrame(() => root.classList.add('in'));
    await new Promise((r) => setTimeout(r, hurry ? 0 : 450));
    const ms = 2600;
    const start = performance.now();
    let lastStep = 0;
    await new Promise<void>((res) => {
      const step = (now: number) => {
        const t = hurry ? 1 : Math.min(1, (now - start) / ms);
        place(t);
        if (!hurry && now - lastStep > 420 && t < 1) {
          sound.play('march');
          lastStep = now;
        }
        if (t < 1) requestAnimationFrame(step);
        else res();
      };
      requestAnimationFrame(step);
    });
    place(1);
    root.classList.add('done');
    await new Promise<void>((res) => {
      leave = res;
      setTimeout(res, hurry ? 1400 : 2600);
    });
    window.removeEventListener('pointerdown', onPress, true);
    window.removeEventListener('keydown', onPress, true);
    root.classList.remove('in');
    root.classList.add('out');
    await new Promise((r) => setTimeout(r, 400));
    window.removeEventListener('click', eat, true);
    root.remove();
  })();
}
