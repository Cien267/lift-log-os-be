import type { EntityManager } from 'typeorm';
import { RecoveryLog } from '../../recovery/entities/recovery-log.entity';
import { RecoveryHandler } from './recovery.handler';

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

describe('RecoveryHandler', () => {
  const handler = new RecoveryHandler();
  it('table', () => expect(handler.table).toBe('recovery'));

  it('invalid calendar date -> invalid', async () => {
    await expect(
      handler.upsert(manager() as unknown as EntityManager, userId, {
        id,
        date: '2026-02-30',
      }),
    ).rejects.toMatchObject({ code: 'invalid' });
  });

  it('rounds sleep + nulls + inserts', async () => {
    const m = manager();
    await handler.upsert(m as unknown as EntityManager, userId, {
      id,
      date: '2026-01-02',
      sleepHours: 7.26,
      sleepQuality: 4.4,
      fatigue: 3.5,
      sorenessByGroup: null,
      notes: null,
    });
    expect(m.insert).toHaveBeenCalledWith(
      RecoveryLog,
      expect.objectContaining({
        id,
        userId,
        date: '2026-01-02',
        sleepHours: 7.3,
        sleepQuality: 4,
        fatigue: 4,
        sorenessByGroup: null,
        notes: null,
      }),
    );
  });

  it('toData', () => {
    const h = handler as unknown as {
      toData(r: unknown): Record<string, unknown>;
    };
    expect(
      h.toData({
        id,
        date: '2026-01-02',
        sleepHours: null,
        notes: null,
        sorenessByGroup: null,
      }),
    ).toMatchObject({ id, date: '2026-01-02' });
  });
});
