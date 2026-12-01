<!-- Feature/fix: PR vào dev. Release: dev -> main, title release: vX.Y.Z.
Hotfix: hotfix/<name> từ main, PR vào main và PR cùng HEAD vào dev.
Xem GIT-FLOW.md. Các mục Changelog/Deployment/QA sign-off bắt buộc cho main. -->

## Why

<!-- Vấn đề, người dùng bị ảnh hưởng và lý do cần thay đổi. -->

## What changes

<!-- Hành vi thay đổi, phạm vi và issue/PR liên quan. -->

## Testing

<!-- Lệnh, kết quả build/test, UI, phần chưa kiểm tra và người xác minh. -->

## Risks

<!-- Migration, dữ liệu, quyền truy cập, biến môi trường và đường đi có thể bị ảnh hưởng. -->

## Rollback

<!-- Commit live trước, cách quay lại, backup và giới hạn rollback database. -->

## Changelog

<!-- PR main: version tăng trong VERSION, mục CHANGELOG.md và tóm tắt cho người dùng. -->

## Deployment

<!-- PR main: Render service/URL, branch main, Auto-Deploy, commit live trước,
candidate/tree, migration/env và người xác nhận health/smoke sau deploy. -->

## QA sign-off

<!-- PR main: reviewer ghi SHA HEAD đầy đủ đã kiểm tra, bằng chứng và giới hạn.
Không cần approval độc lập; QA sign-off và check Main release policy vẫn bắt buộc.
Chỉ merge bằng quyền chủ repo đã ủy quyền, không giả lập review. -->
