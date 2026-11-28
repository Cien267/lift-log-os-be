---
description: Kiểm tra remote/branch/status rồi push origin/main sau khi xác nhận
agent: build
---

Dùng skill `git-commit` trong repo này.

Trước khi push, kiểm tra và báo cáo:

```sh
git remote -v
git branch --show-current
git status --short
git log origin/main..HEAD --oneline
```

Chỉ push khi working tree sạch và commit đã được người dùng xác nhận. Không force push, không amend.

Yêu cầu bổ sung: $ARGUMENTS

Nếu mọi thứ đúng, chờ xác nhận cuối cùng rồi chạy `git push origin main` (hoặc `git push -u origin main` nếu branch chưa tracking).
