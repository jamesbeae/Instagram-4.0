# Quy định nhánh và release lên Render

## Luồng làm việc

`feature/fix/codex/... → PR → dev → PR release → main → Render`

- `dev` là nhánh tích hợp, vẫn là nhánh mặc định. Thành viên làm việc trên nhánh riêng và mở PR vào `dev`.
- `main` chỉ chứa bản được duyệt để chạy live trên Render. Không phát triển tính năng trực tiếp trên `main`.
- PR release vào `main` chỉ được lấy từ nhánh `dev` **của chính repo này**, không nhận fork đặt tên `dev`.
- Sửa lỗi live khẩn cấp: tạo `hotfix/<ten-loi>` từ `main`, mở một PR vào `main` và một PR từ đúng nhánh/commit đó vào `dev`. Giữ PR đồng bộ mở đến khi merge hotfix vào `main`, sau đó hoàn tất PR vào `dev`.
- Trước release, đưa thay đổi chỉ có trên `main` về nhánh tích hợp bằng PR thích hợp, xử lý conflict và kiểm tra bản kết hợp. Không ghi đè lịch sử để làm hai nhánh giống nhau.

## Điều kiện bắt buộc để merge vào main

1. Đúng đường đi release hoặc hotfix ở trên. Không merge thẳng nhánh feature vào `main`.
2. Tiêu đề release: `release: vX.Y.Z`. Hotfix: `hotfix: vX.Y.Z - mo-ta-loi`.
3. File `VERSION` chứa `X.Y.Z`, lớn hơn version hiện tại của `main`, khớp tiêu đề. `CHANGELOG.md` có mục `## X.Y.Z` ghi thay đổi thực tế của bản đó.
4. Mô tả PR có đủ `Why`, `What changes`, `Testing`, `Risks`, `Rollback`, `Changelog`, `Deployment`, `QA sign-off`; mỗi mục phải có nội dung cụ thể, không để checklist trống hoặc chỉ ghi TBD/N/A.
5. `QA sign-off` phải ghi commit SHA đầy đủ đã kiểm tra, đúng HEAD hiện tại của PR. Push mới phải kiểm tra và duyệt lại. Không coi lời tự khai trong PR là kiểm thử tự động đã chạy.
6. Không bắt buộc approval độc lập hoặc approval của người khác cho lần push mới nhất (chủ repo xác nhận ngày 01/12/2026). Người thực hiện QA có thể kiểm tra và merge khi chủ repo đã ủy quyền, có QA sign-off đúng HEAD và mọi trao đổi được resolve. Quyền merge `main` qua PR vẫn giới hạn ở `jamesbeae`; thành viên giữ Write để làm việc trên nhánh riêng. Không giả lập review hoặc ghi nhận approval chưa xảy ra.
7. Check bắt buộc `Main release policy` thành công. Đây là kiểm tra metadata/version/changelog, **không phải** pipeline build/test/deploy. Không thêm yêu cầu Backend/Frontend CI cho `main` khi workflow đó chưa được bật.
8. HEAD phải cập nhật với `main`, không có conflict. Ngay trước merge phải đối chiếu lại SHA, review và tree của bản tích hợp đã kiểm tra. Giữ merge commit để lần release sau từ `dev` nhận diện đúng các commit đã tích hợp.

GitHub chặn push thẳng, force-push và xóa `main`, áp dụng cả Admin. Không tạm tắt bảo vệ để bỏ qua một release không đạt; sửa PR hoặc bổ sung QA/check còn thiếu. Check và QA sign-off vẫn bắt buộc dù không cần approval độc lập.

## Kiểm tra trước khi release

Trong `Testing`, ghi lệnh, kết quả và giới hạn kiểm tra:

- Frontend: `npm run build` và `npx vitest run` tại `Source_Code/frontend`.
- Backend: `npm test` tại `Source_Code/backend`, dùng PostgreSQL test tạm có quyền tạo/xóa database; không dùng dữ liệu live.
- UI: các luồng bị ảnh hưởng, desktop/mobile và sáng/tối nếu thay đổi giao diện.
- Migration: danh sách migration mới, thử upgrade trên dữ liệu mẫu, khả năng rollback hoặc phương án forward-fix; backup trước thay đổi dữ liệu live. Không chạy demo seeder trên live.
- Bảo mật/cấu hình: không commit `.env`, token, mật khẩu, dữ liệu người dùng. Ghi tên biến Render cần thêm, không ghi giá trị.
- Khi một phần không thể kiểm tra, ghi rõ phần đó và người chịu trách nhiệm xác minh trước merge.

## Deploy và rollback

- Trong Render, source branch của Web Service phải là `main`; không dùng nhánh mặc định `dev`. Kiểm tra thiết lập Dashboard thực tế, không suy ra từ file trong repo.
- Ghi trong `Deployment` tên service/URL live, chế độ Auto-Deploy, commit đang live, commit/tree ứng viên, migration/env cần đổi và người xác minh sau deploy. Merge `main` có thể kích hoạt deploy nếu Auto-Deploy đang bật.
- Sau deploy: đối chiếu commit Render với merge SHA của `main`; `/health` phải báo database kết nối, thử đăng nhập, nội dung/media, tải lại trang và nhắn tin phù hợp phạm vi thay đổi. Ghi kết quả vào PR release hoặc bản ghi vận hành.
- Giữ commit live trước đó và backup dữ liệu. Nếu lỗi, rollback service về đúng commit đã chạy tốt trên Render hoặc thực hiện hotfix qua PR. Không reset/force-push `main`; rollback ứng dụng không tự rollback database.
- Không tự downgrade migration có thể mất dữ liệu; thực hiện kế hoạch khôi phục/forward-fix đã ghi trong PR.

## Khởi tạo quy định lần đầu

PR cài đặt quy định ngày 30/11/2026 được lấy từ `main` hiện tại để không đưa các thay đổi đang chờ ở `dev` lên live. Đây là bước bootstrap trước khi bật gate, không có ngoại lệ vĩnh viễn trong script. Các file quy định được đồng bộ riêng về `dev`; PR #38/#39 và PR #7 không được merge kèm.

Tham khảo cách tổ chức của [Lumise](https://github.com/lumisecom/lumise-neo-woo/blob/main/docs/team/branch-and-deploy-policy.md) và [workflow kiểm tra PR](https://github.com/lumisecom/lumise-neo-woo/blob/main/.github/workflows/pr-route-policy.yml). Áp dụng cho React/Express/Render, không sao chép quy trình đóng gói WordPress.
