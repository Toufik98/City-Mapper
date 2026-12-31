import { ConnectionType, RouteSegment, SegmentStation } from '../models/segment.model';
import { buildItinerary } from './itinerary';

const { RIDE, TRANSFER, WALK, REVERSAL } = ConnectionType;
const at = (id: number, name: string, lineId: string): SegmentStation => ({ id, name, lineId, latitude: 48.8, longitude: 2.3 });
const hop = (type: ConnectionType, fromStation: SegmentStation, toStation: SegmentStation, durationSeconds: number, direction: string[] = []): RouteSegment =>
  ({ type, fromStation, toStation, durationSeconds, direction });

// Shapes and values below come from answers of the engine.
describe('buildItinerary', () => {
  it('groups the stops of a line into one ride, headed where the last hop leads', () => {
    const steps = buildItinerary([
      hop(RIDE, at(1, 'Liège', '13'), at(2, 'Place de Clichy', '13'), 118, ['Asnières-Gennevilliers Les Courtilles', 'Saint-Denis-Université']),
      hop(RIDE, at(2, 'Place de Clichy', '13'), at(3, 'La Fourche', '13'), 70, ['Asnières-Gennevilliers Les Courtilles', 'Saint-Denis-Université']),
      hop(RIDE, at(3, 'La Fourche', '13'), at(4, 'Guy-Môquet', '13'), 145, ['Saint-Denis-Université']),
    ]);
    expect(steps).toHaveLength(1);
    expect(steps[0]).toMatchObject({
      kind: 'ride',
      lineId: '13',
      directions: ['Saint-Denis-Université'],
      from: { name: 'Liège' },
      to: { name: 'Guy-Môquet' },
      stops: [{ name: 'Place de Clichy' }, { name: 'La Fourche' }, { name: 'Guy-Môquet' }],
      durationSeconds: 333,
    });
  });

  it('merges a change with the crossing to the opposite platform', () => {
    const steps = buildItinerary([
      hop(TRANSFER, at(1, 'Barbès-Rochechouart', '2'), at(2, 'Barbès-Rochechouart', '4'), 91),
      hop(TRANSFER, at(2, 'Barbès-Rochechouart', '4'), at(3, 'Barbès-Rochechouart', '4'), 0),
    ]);
    expect(steps).toEqual([expect.objectContaining({ kind: 'change', onFoot: false, durationSeconds: 91 })]);
  });

  it('tells a walk to another station apart from a change', () => {
    const [step] = buildItinerary([hop(WALK, at(1, 'Saint-Augustin', '9'), at(2, 'Saint-Lazare', '14'), 140)]);
    expect(step).toMatchObject({ kind: 'change', onFoot: true, to: { name: 'Saint-Lazare' }, durationSeconds: 140 });
  });

  it('cuts the ride when the train is left for the other direction', () => {
    const steps = buildItinerary([
      hop(RIDE, at(1, 'Brochant', '13'), at(2, 'La Fourche', '13'), 118, ['Châtillon Montrouge']),
      hop(REVERSAL, at(2, 'La Fourche', '13'), at(3, 'La Fourche', '13'), 0),
      hop(RIDE, at(3, 'La Fourche', '13'), at(4, 'Guy-Môquet', '13'), 145, ['Saint-Denis-Université']),
    ]);
    expect(steps.map((s) => s.kind)).toEqual(['ride', 'reversal', 'ride']);
    expect(steps[1]).toEqual({ kind: 'reversal', at: at(3, 'La Fourche', '13'), mayStayOnBoard: false });
  });

  it('does not decide whether the train is left at Pré-Saint-Gervais', () => {
    const [step] = buildItinerary([hop(REVERSAL, at(2434, 'Pré-Saint-Gervais', '7B'), at(1756, 'Pré-Saint-Gervais', '7B'), 0)]);
    expect(step).toMatchObject({ kind: 'reversal', mayStayOnBoard: true });
  });

  it('has no doubt elsewhere on line 7bis: from Danube, the train goes on to Louis Blanc', () => {
    const [step] = buildItinerary([hop(REVERSAL, at(2002, 'Botzaris', '7B'), at(2191, 'Botzaris', '7B'), 0)]);
    expect(step).toMatchObject({ kind: 'reversal', mayStayOnBoard: false });
  });
});
