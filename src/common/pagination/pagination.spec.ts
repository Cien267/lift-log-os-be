import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { paginated, PaginationQueryDto } from './pagination';

describe('pagination', () => {
  describe('paginated', () => {
    it('computes totalPages with ceil', () => {
      expect(paginated([1, 2], 5, 1, 2)).toEqual({
        items: [1, 2],
        meta: { page: 1, limit: 2, total: 5, totalPages: 3 },
      });
    });

    it('total 0 -> totalPages 0', () => {
      expect(paginated([], 0, 1, 20).meta.totalPages).toBe(0);
    });

    it('exact multiple', () => {
      expect(paginated([1, 2], 4, 1, 2).meta.totalPages).toBe(2);
    });

    it('returns items + meta unchanged page/limit', () => {
      const out = paginated(['a'], 1, 3, 7);
      expect(out.items).toEqual(['a']);
      expect(out.meta).toEqual({ page: 3, limit: 7, total: 1, totalPages: 1 });
    });
  });

  describe('PaginationQueryDto', () => {
    it('defaults page=1 limit=20', () => {
      const dto = plainToInstance(PaginationQueryDto, {});
      expect(dto.page).toBe(1);
      expect(dto.limit).toBe(20);
      expect(validateSync(dto)).toEqual([]);
    });

    it('coerces strings to numbers', () => {
      const dto = plainToInstance(PaginationQueryDto, {
        page: '2',
        limit: '5',
      });
      expect(dto.page).toBe(2);
      expect(dto.limit).toBe(5);
      expect(validateSync(dto)).toEqual([]);
    });

    it('rejects page < 1', () => {
      const dto = plainToInstance(PaginationQueryDto, { page: 0 });
      expect(validateSync(dto).length).toBeGreaterThan(0);
    });

    it('rejects limit > 100', () => {
      const dto = plainToInstance(PaginationQueryDto, { limit: 101 });
      expect(validateSync(dto).length).toBeGreaterThan(0);
    });

    it('rejects non-integer', () => {
      const dto = plainToInstance(PaginationQueryDto, { page: 1.5 });
      expect(validateSync(dto).length).toBeGreaterThan(0);
    });
  });
});
