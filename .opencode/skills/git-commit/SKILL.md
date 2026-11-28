---
name: Git Commit (lift-log-os-be)
description: Quy trình git chuẩn cho repo lift-log-os-be — kiểm tra diff thật (bỏ nhiễu CRLF), stage có chọn lọc, soạn commit message Conventional Commits, verification theo AGENTS.md, rồi push origin/main sau khi người dùng duyệt. Dùng khi người dùng nhờ check diff, git add, commit, push hoặc viết commit message trong repo này.
---

# Git Commit — lift-log-os-be

## Thông tin repo

- Remote: `git@github.com:Cien267/lift-log-os-be.git` (`origin`, SSH đã xác thực).
- Branch mặc định: `main`, tracking `origin/main`.
- Quy ước dự án: đọc `AGENTS.md` trước khi quyết định type/scope và verification.
- Không đọc, in, hay commit `.env`. `dist/`, `coverage/`, `node_modules/`, `*.tsbuildinfo` đã được gitignore.

## 1. Quan sát — phân biệt diff thật và nhiễu

```sh
git status --short
git -c core.safecrlf=false diff --stat
git -c core.safecrlf=false diff --name-status
git diff --cached --stat
git log -5 --oneline
```

Repo có `core.autocrlf` nên **rất nhiều dòng ` M` chỉ là nhiễu LF/CRLF**. Chỉ tin vào `git diff --name-status` để liệt kê file đổi nội dung thật. Không dùng `git add -A` khi chưa lọc.

## 2. Verification (bắt buộc theo AGENTS.md)

```sh
npm run build
npm run lint
npm test
```

Chạy `npm run test:e2e` khi có PostgreSQL test. Không sửa yếu assertion hay chỉnh test để cho qua. Nếu verification đỏ, báo lỗi trước khi đề xuất commit.

## 3. Stage có chọn lọc

- Chỉ `git add <file>` theo danh sách `git diff --name-status` cộng với file mới thuộc ý định commit.
- Xem lại sau khi stage:

  ```sh
  git diff --cached --stat
  git diff --cached
  ```

- Tuyệt đối không stage `.env`, secret, `dist/`, `coverage/`, `node_modules/`.

## 4. Commit message — Conventional Commits

Định dạng:

```text
<type>(<scope>): <subject>

<body: giải thích WHY>

<footer: BREAKING CHANGE: ... | Refs: #...>
```

- Tiếng Anh, thì hiện tại, subject ≤ 72 ký tự, không chấm cuối.
- `type`: `feat`, `fix`, `test`, `refactor`, `perf`, `docs`, `style`, `build`, `ci`, `chore`, `revert`.
- `scope` gợi ý cho repo này: `test`, `config`, `app`, `auth`, `sync`, `workouts`, `db`, `ci`, `docs`, `lint`.
- breaking change: `feat(config)!: ...`.
- Luôn trình bày message để người dùng duyệt **trước khi** chạy `git commit`.

Ví dụ sát với công việc hiện tại:

```text
test: migrate vitest configs to ESM and add unit/e2e suites
chore: extract configureApp and add CI workflow with agent guidance
refactor(db): normalize migration imports and lint fixes
```

## 5. Commit và push

- Chỉ commit sau khi người dùng xác nhận message.
- Không `push`, `force push`, `amend`, `reset --hard` khi chưa được yêu cầu rõ.
- Trước push: `git remote -v`, `git branch --show-current`, `git status --short` phải sạch phần đã stage.
- Push lần đầu của branch: `git push -u origin main`; các lần sau `git push origin main`.
