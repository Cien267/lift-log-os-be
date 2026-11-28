---
description: Rà soát diff thật trong repo, tách nhiễu CRLF và đề xuất nhóm commit
agent: build
---

Dùng skill `git-commit` trong repo này.

Rà soát công việc đang có trong working tree theo đúng quy trình của skill:

1. Chạy `git status --short`, `git -c core.safecrlf=false diff --stat`, `git -c core.safecrlf=false diff --name-status`, `git diff --cached --stat`, `git log -5 --oneline`.
2. Phân biệt rõ: file đổi nội dung thật vs dòng ` M` chỉ do nhiễu LF/CRLF; file mới; file bị xóa.
3. Đọc `AGENTS.md` để đối chiếu quy ước và verification.
4. Đề xuất 1–3 nhóm commit logic, mỗi nhóm kèm message Conventional Commits cụ thể và danh sách file tương ứng.

$ARGUMENTS

**Không** stage, commit, push hay sửa file nào. Chỉ báo cáo và chờ xác nhận.
