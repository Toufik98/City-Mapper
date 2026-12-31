import { Station } from '../models/station.model';
import { groupStations } from './station-group';

const platform = (id: number, name: string, lineId: string, latitude: number | null = 48.8): Station => ({
  id, name, lineId, lineName: '', address: '', latitude, longitude: latitude && 2.3, lines: [lineId],
});

describe('groupStations', () => {
  it('keeps one entry per station, whatever the number of platforms', () => {
    const [nation, ...others] = groupStations([
      platform(2371, 'Nation', '1'),
      platform(1832, 'Nation', '1'),
      platform(1834, 'Nation', '9'),
      platform(1833, 'Nation', '2'),
    ]);
    expect(others).toEqual([]);
    expect(nation).toMatchObject({ id: 1832, name: 'Nation', lines: ['1', '2', '9'] });
  });

  it('gives the same id whatever the order of the platforms', () => {
    const platforms = [platform(3, 'Bir-Hakeim', '6'), platform(2, 'Bir-Hakeim', '6')];
    expect(groupStations(platforms)[0].id).toBe(groupStations([...platforms].reverse())[0].id);
  });

  it('ignores platforms without coordinates when placing the station', () => {
    const [station] = groupStations([platform(1, 'A', '1', null), platform(2, 'A', '2', 48.9)]);
    expect(station.latitude).toBe(48.9);
  });
});
