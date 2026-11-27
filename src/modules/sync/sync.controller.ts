import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AuthUser } from '../auth/types/auth.types';
import { PullQueryDto } from './dto/pull-query.dto';
import { PushChangesDto } from './dto/push-changes.dto';
import { SyncService } from './sync.service';

@ApiTags('sync')
@ApiBearerAuth()
@Controller('sync')
export class SyncController {
  constructor(private readonly sync: SyncService) {}

  /** Đẩy các thay đổi cục bộ (outbox) lên server. Trả kết quả cho từng thay đổi. */
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  @Post('push')
  push(@CurrentUser() user: AuthUser, @Body() dto: PushChangesDto) {
    return this.sync.push(user.userId, dto.changes);
  }

  /** Kéo các thay đổi từ server về, theo con trỏ. Lặp lại tới khi hasMore = false. */
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  @Get('pull')
  pull(@CurrentUser() user: AuthUser, @Query() query: PullQueryDto) {
    return this.sync.pull(user.userId, query.cursor, query.limit);
  }
}
