import { describe, expect, it } from 'vitest';
import { newCampaign } from '../src/core/campaign';
import { SAVE_FORMAT, readSaveFile, saveFileName, saveFileText } from '../src/saveFile';

describe('a company saved to a file', () => {
  it('reads back exactly what was written', () => {
    const c = newCampaign(42);
    c.founder = 'Hester Vane';
    const text = saveFileText({ campaign: c });
    const back = readSaveFile(text);
    expect(back.ok).toBe(true);
    if (back.ok) expect(back.data.campaign).toEqual(JSON.parse(JSON.stringify(c)));
    expect(saveFileName({ campaign: c })).toBe(`Marrow and Tithe - Hester Vane - day ${c.day}.json`);
  });

  it('refuses files that are not saves, saves from another build, and damaged saves, with a reason', () => {
    expect(readSaveFile('not json').ok).toBe(false);
    expect(readSaveFile(JSON.stringify({ hello: 1 })).ok).toBe(false);
    const c = newCampaign(1);
    const old = readSaveFile(JSON.stringify({ format: SAVE_FORMAT, version: 4, save: { campaign: c } }));
    expect(old).toEqual({ ok: false, why: expect.stringContaining('older build') });
    const broken = { ...JSON.parse(JSON.stringify(c)), members: undefined };
    expect(readSaveFile(JSON.stringify({ format: SAVE_FORMAT, version: 5, save: { campaign: broken } })).ok).toBe(false);
    const midBattle = { ...JSON.parse(JSON.stringify(c)), phase: 'battle' };
    expect(readSaveFile(JSON.stringify({ format: SAVE_FORMAT, version: 5, save: { campaign: midBattle } })).ok).toBe(false);
  });

  it('keeps the file name to plain characters', () => {
    const c = newCampaign(3);
    c.founder = 'Ash <script> & "Co"';
    expect(saveFileName({ campaign: c })).toBe(`Marrow and Tithe - Ash script Co - day ${c.day}.json`);
  });
});
