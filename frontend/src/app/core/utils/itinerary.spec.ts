import { StationConnection } from '../models/connection.model';
import { ConnectionType, RouteSegment, SegmentStation } from '../models/segment.model';
import { buildItinerary, rideCount } from './itinerary';

const at = (id: number, name: string, lineId: string): SegmentStation => ({ id, name, lineId, latitude: 48.8, longitude: 2.3 });
const hop = (fromStation: SegmentStation, toStation: SegmentStation, durationSeconds: number, type = ConnectionType.RIDE): RouteSegment =>
  ({ fromStation, toStation, durationSeconds, type });
const edge = (fromId: number, toId: number, lineId: string) => ({ fromId, toId, lineId }) as StationConnection;

const chatelet14 = at(1, 'Châtelet', '14');
const lyon14 = at(2, 'Gare de Lyon', '14');
const bercy14 = at(3, 'Bercy', '14');
const lyon1 = at(4, 'Gare de Lyon', '1');
const reuilly1 = at(5, 'Reuilly-Diderot', '1');
const nation1 = at(6, 'Nation', '1');
const vincennes1 = at(7, 'Château de Vincennes', '1');
const edges = [edge(1, 2, '14'), edge(2, 3, '14'), edge(4, 5, '1'), edge(5, 6, '1'), edge(6, 7, '1')];
const names = new Map([bercy14, vincennes1].map((s) => [s.id, s.name]));

describe('buildItinerary', () => {
  it('groups consecutive stops of a line into one ride', () => {
    const steps = buildItinerary(
      [
        hop(chatelet14, lyon14, 226),
        hop(lyon14, lyon1, 240, ConnectionType.TRANSFER),
        hop(lyon1, reuilly1, 123),
        hop(reuilly1, nation1, 136),
      ],
      edges,
      names,
    );
    expect(steps.map((s) => s.kind)).toEqual(['ride', 'change', 'ride']);
    expect(steps[2]).toMatchObject({
      lineId: '1',
      from: { name: 'Gare de Lyon' },
      to: { name: 'Nation' },
      stops: [{ name: 'Reuilly-Diderot' }, { name: 'Nation' }],
      durationSeconds: 259,
    });
    expect(steps[1]).toMatchObject({ durationSeconds: 240, onFoot: false, sameLine: false });
    expect(rideCount(steps)).toBe(2);
  });

  it('takes the direction from the end of the line after the last stop', () => {
    const [ride] = buildItinerary([hop(lyon1, reuilly1, 123)], edges, names);
    expect(ride).toMatchObject({ directions: ['Château de Vincennes'] });
  });

  it('names every end of the line while the branches are still ahead', () => {
    const fork = at(10, 'La Fourche', '13');
    const clichy = at(9, 'Place de Clichy', '13');
    const [ride] = buildItinerary(
      [hop(clichy, fork, 90)],
      [edge(9, 10, '13'), edge(10, 11, '13'), edge(10, 12, '13')],
      new Map([[11, 'Saint-Denis-Université'], [12, 'Les Courtilles']]),
    );
    expect(ride).toMatchObject({ directions: ['Saint-Denis-Université', 'Les Courtilles'] });
  });

  it('gives no direction rather than a guess when the network is unknown', () => {
    const [ride] = buildItinerary([hop(lyon1, reuilly1, 123)], [], new Map());
    expect(ride).toMatchObject({ directions: [] });
  });

  // The engine labels the Saint-Augustin / Saint-Lazare corridor "RIDE".
  it('treats a link between two lines as a change on foot, even when typed RIDE', () => {
    const [step] = buildItinerary([hop(at(20, 'Saint-Augustin', '9'), at(21, 'Saint-Lazare', '3'), 480)], [], new Map());
    expect(step).toMatchObject({ kind: 'change', onFoot: true, durationSeconds: 480 });
  });

  it('merges the hops of a single change', () => {
    const steps = buildItinerary(
      [
        hop(at(30, 'Villiers', '2'), at(31, 'Villiers', '2'), 0, ConnectionType.TRANSFER),
        hop(at(31, 'Villiers', '2'), at(32, 'Villiers', '3'), 72, ConnectionType.TRANSFER),
      ],
      [],
      new Map(),
    );
    expect(steps).toHaveLength(1);
    expect(steps[0]).toMatchObject({ kind: 'change', durationSeconds: 72, sameLine: false });
  });

  it('reports a change of direction on the same line', () => {
    const [step] = buildItinerary(
      [hop(at(40, 'La Fourche', '13'), at(41, 'La Fourche', '13'), 0, ConnectionType.TRANSFER)], [], new Map());
    expect(step).toMatchObject({ kind: 'change', sameLine: true, onFoot: false });
  });
});
