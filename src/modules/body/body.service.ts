import {
  Injectable,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { UpdateBodyMeasurementDto } from './dto/update-body-measurement';
import { CreateBodyMeasurementDto } from './dto/create-body-measurement';
import { InjectRepository } from '@nestjs/typeorm';
import { BodyMeasurement } from './entities/body-measurement.entity';
import { Repository } from 'typeorm';
import { BodyMeasurementView } from './body-view';
import { randomUUID } from 'crypto';
import { isUniqueViolation } from '../../common/database/unique-violation';

@Injectable()
export class BodyService {
  constructor(
    @InjectRepository(BodyMeasurement)
    private readonly repo: Repository<BodyMeasurement>,
  ) {}

  /** B12: list (hiện trước đó trả 1 row). */
  async listMeasurements(userId: string): Promise<BodyMeasurementView[]> {
    const rows = await this.repo.find({
      where: { userId },
      order: { date: 'DESC' },
    });
    return rows.map((row) => this.toView(row));
  }

  async getMeasurement(userId: string, id: string): Promise<BodyMeasurementView> {
    const row = await this.repo.findOneBy({ userId, id });
    if (!row)
      throw new NotFoundException('Không tìm thấy dữ liệu đo lường cơ thể');
    return this.toView(row);
  }

  async createMeasurement(
    userId: string,
    dto: CreateBodyMeasurementDto,
  ): Promise<BodyMeasurementView> {
    const id = dto.id ?? randomUUID();
    try {
      await this.repo.insert(Object.assign({}, dto, { id, userId }));
    } catch (error) {
      this.rethrowConflict(error);
    }
    return this.getMeasurement(userId, id);
  }

  async updateMeasurement(
    userId: string,
    id: string,
    dto: UpdateBodyMeasurementDto,
  ): Promise<BodyMeasurementView> {
    const row = await this.repo.findOneBy({ userId, id });
    if (!row)
      throw new NotFoundException('Không tìm thấy dữ liệu đo lường cơ thể');
    try {
      await this.repo.update({ userId, id }, dto);
    } catch (error) {
      this.rethrowConflict(error);
    }
    return this.getMeasurement(userId, id);
  }

  async deleteMeasurement(userId: string, id: string) {
    const row = await this.repo.findOneBy({ userId, id });
    if (!row)
      throw new NotFoundException('Không tìm thấy dữ liệu đo lường cơ thể');
    await this.repo.softDelete({ userId, id });
  }

  private toView(row: BodyMeasurement): BodyMeasurementView {
    return {
      id: row.id,
      userId: row.userId,
      weight: row.weight,
      height: row.height,
      bodyFat: row.bodyFat,
      chest: row.chest,
      waist: row.waist,
      arm: row.arm,
      thigh: row.thigh,
      shoulder: row.shoulder,
      hip: row.hip,
      notes: row.notes,
      date: row.date,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }

  private rethrowConflict(error: unknown): never {
    if (isUniqueViolation(error)) {
      throw new ConflictException('Bài tập đã tồn tại (trùng id hoặc tên)');
    }
    throw error;
  }
}
