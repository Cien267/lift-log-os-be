import type { EntityManager } from 'typeorm';
import { BodyMeasurement } from '../../body/entities/body-measurement.entity';
import { MeasurementsHandler } from './measurements.handler';

const userId = '00000000-0000-4000-8000-000000000001';
const id = '00000000-0000-4000-8000-000000000010';

function qb(existing: unknown = null) {
  const q: Record<string, unknown> = {
    where: vi.fn(() => q),
    withDeleted: vi.fn(() => q),
    getOne: vi.fn(async () => existing),
    getMany: vi.fn(async () => []),
  };
  return q;
}
function manager() {
  return {
    createQueryBuilder: vi.fn(() => qb(null)),
    insert: vi.fn(async () => undefined),
    update: vi.fn(async () => undefined),
    softDelete: vi.fn(async () => undefined),
  };
}

describe('MeasurementsHandler', () => {
  const handler = new MeasurementsHandler();
  it('table', () => expect(handler.table).toBe('measurements'));

  it('invalid calendar date', async () => {
    await expect(
      handler.upsert(manager() as unknown as EntityManager, userId, {
        id,
        date: 'nope',
      }),
    ).rejects.toMatchObject({ code: 'invalid' });
  });

  it('rounds weight 2 / others 1 + nulls + inserts', async () => {
    const m = manager();
    await handler.upsert(m as unknown as EntityManager, userId, {
      id,
      date: '2026-01-02',
      weight: 80.006,
      height: 180.26,
      bodyFat: 15.16,
      chest: null,
      notes: null,
    });
    expect(m.insert).toHaveBeenCalledWith(
      BodyMeasurement,
      expect.objectContaining({
        id,
        userId,
        weight: 80.01,
        height: 180.3,
        bodyFat: 15.2,
        chest: null,
        notes: null,
      }),
    );
  });

  it('toData', () => {
    const h = handler as unknown as {
      toData(m: unknown): Record<string, unknown>;
    };
    expect(
      h.toData({ id, date: '2026-01-02', weight: null, notes: null }),
    ).toMatchObject({ id, date: '2026-01-02' });
  });
});
