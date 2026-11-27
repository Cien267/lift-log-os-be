export type RejectionCode =
  | 'invalid' // dữ liệu sai định dạng / ngoài giới hạn
  | 'id_taken' // id đã thuộc về dữ liệu khác (của người khác, hoặc bài hệ thống)
  | 'parent_missing' // bản ghi cha chưa có hoặc đã bị xóa
  | 'reference_missing' // tham chiếu tới bài tập / template / buổi tập không tồn tại
  | 'duplicate' // vi phạm ràng buộc duy nhất (tên bài tập, ngày hồi phục...)
  | 'quota' // vượt hạn mức
  | 'forbidden' // thao tác không được phép
  | 'error'; // lỗi không lường trước (đã ghi log)

/** Một thay đổi bị từ chối. Chỉ ảnh hưởng đúng thay đổi đó, không làm hỏng cả lô. */
export class SyncRejection extends Error {
  constructor(
    readonly code: RejectionCode,
    message: string,
  ) {
    super(message);
  }
}
