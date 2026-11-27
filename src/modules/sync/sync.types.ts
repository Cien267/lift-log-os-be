import { RejectionCode } from './sync-rejection';

export interface ChangeResult {
  table: string | null;
  id: string | null;
  /** applied = đã áp dụng (kể cả khi không có gì đổi); superseded = bị thay bởi thay đổi sau trong cùng lô */
  status: 'applied' | 'superseded' | 'rejected';
  code?: RejectionCode;
  message?: string;
}

export interface PushResponse {
  results: ChangeResult[];
  serverTime: string;
}
