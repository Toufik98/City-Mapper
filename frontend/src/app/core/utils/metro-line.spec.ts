import { METRO_LINE_COLORS } from '../constants/metro-lines';
import { METRO_LINE_COLORS_ACCESSIBLE } from '../constants/metro-lines-accessible';
import { compareLines, lineLabel } from './metro-line';

describe('metro lines', () => {
  it('sorts lines in network order, not alphabetically', () => {
    expect(['1', '11', '14', '4', '7B', '7'].sort(compareLines)).toEqual(['1', '4', '7', '7B', '11', '14']);
  });

  it('shows 3B and 7B as riders know them', () => {
    expect(['3B', '7B', '13'].map(lineLabel)).toEqual(['3bis', '7bis', '13']);
  });

  it('has a color for the ids the engine really sends', () => {
    for (const id of ['3B', '7B']) {
      expect(METRO_LINE_COLORS[id]).toBeDefined();
      expect(METRO_LINE_COLORS_ACCESSIBLE[id]).toBeDefined();
    }
  });
});
