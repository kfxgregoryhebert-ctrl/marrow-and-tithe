import { describe, expect, it } from 'vitest';
import { gloss, glossPage } from '../src/view/glossary';

describe('the glossary', () => {
  it('marks only the first appearance of a word on a page', () => {
    glossPage();
    const a = gloss('The Tithe is due. The Tithe is always due.');
    expect(a.match(/class="term"/g)).toHaveLength(1);
    glossPage();
    expect(gloss('The Tithe again.')).toContain('class="term"');
  });

  it('tells Lantern Gate from the Lanterns, and the Tithe from the Tithe-house', () => {
    glossPage();
    const html = gloss('At Lantern Gate the Tithe-house is lit.');
    expect(html).toContain('>Lantern Gate</span>');
    expect(html).not.toContain('>Tithe</span>');
    glossPage();
    gloss('Lantern Gate');
    expect(gloss('Lantern Gate')).not.toContain('class="term"');
  });

  it('escapes the text around the marks', () => {
    glossPage();
    expect(gloss('<b> & Ichor')).toContain('&#60;b&#62; &#38; ');
  });
});
