---
description: Kiểm tra diff + verification + stage + đề xuất message, commit sau khi duyệt
agent: build
---

Dùng skill `git-commit` trong repo này.

Thực hiện theo thứ tự:

1. Kiểm tra diff thật (bỏ nhiễu CRLF) và trạng thái staged như skill mô tả.
2. Chạy verification theo `AGENTS.md`: `npm run build`, `npm run lint`, `npm test` (và `npm run test:e2e` nếu có DB test). Báo lỗi nếu đỏ.
3. Stage có chọn lọc các file thuộc ý định commit; tuyệt đối không stage `.env`, secret, `dist/`, `coverage/`.
4. Soạn message Conventional Commits, trình bày để người dùng duyệt.

Yêu cầu bổ sung: $ARGUMENTS

**Chờ người dùng xác nhận message rồi mới chạy `git commit`.** Không push.
