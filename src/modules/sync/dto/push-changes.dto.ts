import { ApiProperty } from '@nestjs/swagger';
import { ArrayMaxSize, ArrayMinSize, IsArray } from 'class-validator';
import { MAX_PUSH_CHANGES } from '../constants/sync.constants';

export class PushChangesDto {
  @ApiProperty({
    description:
      'Mỗi phần tử: { table, op: "upsert" | "delete", id?, data? }. upsert gửi cả dòng Dexie trong `data`; delete gửi `id`.',
    type: [Object],
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_PUSH_CHANGES)
  // Từng phần tử được validate riêng ở SyncService để một dòng sai không làm hỏng cả lô.
  changes: unknown[];
}
