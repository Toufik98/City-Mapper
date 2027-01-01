import { METRO_LINE_COLORS } from '../constants/metro-lines';
import { METRO_LINE_COLORS_ACCESSIBLE } from '../constants/metro-lines-accessible';
import { readableOn } from './accessibility.service';

describe('readableOn', () => {
  it('picks black on light lines and white on dark ones', () => {
    expect(readableOn('#FFCD00')).toBe('#000000');
    expect(readableOn('#003CA6')).toBe('#FFFFFF');
  });

  // White numbers on the pink and orange of the colorblind palette were at 3:1.
  it('knows every color of both palettes', () => {
    for (const color of [...Object.values(METRO_LINE_COLORS), ...Object.values(METRO_LINE_COLORS_ACCESSIBLE)]) {
      expect(['#000000', '#FFFFFF']).toContain(readableOn(color));
    }
    expect(readableOn(METRO_LINE_COLORS_ACCESSIBLE['14'])).toBe('#000000');
  });
});
