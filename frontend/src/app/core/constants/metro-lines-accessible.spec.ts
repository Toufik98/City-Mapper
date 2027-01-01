import { METRO_LINE_COLORS_ACCESSIBLE, METRO_LINE_DASH_PATTERNS } from './metro-lines-accessible';

describe('colour-blind palette', () => {
  it('gives each line its own pair of colour and pattern', () => {
    const lines = Object.keys(METRO_LINE_COLORS_ACCESSIBLE);
    const looks = lines.map((line) => `${METRO_LINE_COLORS_ACCESSIBLE[line]} ${METRO_LINE_DASH_PATTERNS[line]}`);
    expect(lines).toHaveLength(16);
    expect(new Set(looks).size).toBe(16);
  });
});
