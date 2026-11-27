import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  DEFAULT_PULL_LIMIT,
  MAX_PULL_LIMIT,
} from '../constants/sync.constants';

export class PullQueryDto {
  @ApiPropertyOptional({
    description: 'Con trỏ nhận được từ lần kéo trước. Bỏ trống để kéo từ đầu.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  cursor?: string;

  @ApiPropertyOptional({
    default: DEFAULT_PULL_LIMIT,
    minimum: 1,
    maximum: MAX_PULL_LIMIT,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_PULL_LIMIT)
  limit: number = DEFAULT_PULL_LIMIT;
}
