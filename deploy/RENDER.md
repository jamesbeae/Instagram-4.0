# Deploy trên Render Free

## Cập nhật Web Service hiện có

Mở **Settings** của Web Service hiện có trên Render và kiểm tra các giá trị sau.

| Cài đặt | Giá trị |
| --- | --- |
| Branch | `main` theo [quy trình release của nhóm](../GIT-FLOW.md) |
| Runtime | Docker |
| Root Directory | Để trống để dùng thư mục gốc của repo |
| Dockerfile Path | `./deploy/Render.Dockerfile` |
| Docker Build Context Directory | `.` |
| Docker Command | Để trống để dùng lệnh khởi động trong image |
| Health Check Path | `/health` |

Giữ `DATABASE_URL`, `ACCESS_TOKEN_CODE` và `REFRESH_TOKEN_CODE` hiện có trong **Environment**. Docker image đã cấu hình Python và các biến môi trường cho mô hình. Backend tự chạy migration trên PostgreSQL của Web Service khi khởi động.

Nếu runtime hiện là Node, chọn Docker trong **Settings → Build → Source → Edit**. [Đổi runtime của Web Service](https://render.com/docs/native-runtimes#changing-a-services-runtime)

Đưa thay đổi lên `main` theo quy trình release. Nếu **Auto-Deploy** là **On Commit**, Render sẽ tự build commit mới. Nếu deploy thủ công, chọn **Manual Deploy → Deploy latest commit** trên Web Service hiện có. [Tài liệu deploy của Render](https://render.com/docs/deploys)

Khi dựng một môi trường mới, có thể tạo Blueprint từ `render.yaml` để cấp Web Service và PostgreSQL. Kiểm tra gói của cả hai tài nguyên trước khi triển khai.

## Home → For you trên Render

Docker build tải encoder E5 và tokenizer theo phiên bản, kiểm tra SHA-256 rồi đưa vào image. Web Service khởi động cả backend Node.js và dịch vụ Python trên loopback. Phần code suy luận, cấu hình mô hình và danh sách dependency đi cùng repo. Các file nhị phân được lấy lúc build.

Sau khi deploy, mở `/health` trên tên miền Render. `database` có giá trị `connected` khi PostgreSQL kết nối được. `recommendation.status` có giá trị `ready` khi dịch vụ Python sẵn sàng. `recommendation.als` hiển thị `waiting_for_checkpoint` trong lúc chờ khởi tạo ALS và `ready` khi đã nạp checkpoint. Người dùng thích từ 3 bài trở lên có thể dùng embedding trong lúc chờ ALS. Lần đầu có yêu cầu For you đủ điều kiện và database có lượt thích bài công khai, backend fit checkpoint ALS theo ID của web và lưu vào PostgreSQL. Các lần restart hoặc redeploy sẽ nạp lại checkpoint đó.

Image mặc định xếp hạng tối đa **60 ứng viên** và dùng một luồng suy luận với lô nhỏ cho Render Free. `RECOMMENDATION_CANDIDATE_LIMIT` có thể điều chỉnh từ 10 đến giới hạn của bundle. Gói Free có hệ thống file tạm, nên PostgreSQL giữ checkpoint qua các lần khởi động. [Giới hạn gói Free của Render](https://render.com/docs/free)

Để kiểm tra For you, mở tab bằng một tài khoản mới, rồi thích 3 bài công khai khác nhau và mở lại. Khi có đủ ứng viên, dùng **Load more** để kiểm tra trang tiếp theo. Kiểm tra thêm đăng ký, đăng nhập, tải lại trang và nhắn tin giữa hai tài khoản.

Trong **Environment** của Web Service, thêm `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` và `CLOUDINARY_API_SECRET` để bật upload ảnh/video. Thêm `RESEND_API_KEY` và `MAIL_FROM` nếu cần email khôi phục. Đặt các giá trị này trực tiếp trên Render.
