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

Giữ `DATABASE_URL`, `ACCESS_TOKEN_CODE` và `REFRESH_TOKEN_CODE` hiện có. Web Service tự chạy migration PostgreSQL và chỉ chạy Node.js. Web vẫn phục vụ bảng tin công khai theo thời gian khi chưa cấu hình model, model đang khởi động hoặc suy luận thất bại.

Đưa thay đổi lên `main` theo quy trình release và đồng bộ Blueprint từ `render.yaml`. Giữ nguyên tên web service và PostgreSQL hiện tại. Blueprint tạo nhóm biến môi trường `instagram-recommendation-auth` có `RECOMMENDATION_SERVICE_TOKEN` chung.

Để chạy mô hình trên máy của thành viên và dùng bảng tin dự phòng khi máy tắt, xem [Chạy mô hình bằng Docker và ngrok](RECOMMENDATION-LOCAL.md). Nếu nhóm cấp tài nguyên Render riêng cho mô hình, dùng cấu hình bên dưới.

## Kết nối Recommendation Service

```mermaid
flowchart LR
    Client -->|HTTPS và WebSocket| Web
    Web --> PostgreSQL
    Web --> Cloudinary
    Web -->|HTTP với bearer token| Recommendation
    Recommendation -->|Đọc lượt thích để huấn luyện ALS| PostgreSQL
```

| Cài đặt model | Giá trị |
| --- | --- |
| Source | Repo hiện tại, branch `main`, runtime Docker, region Singapore để dùng cùng PostgreSQL |
| Dockerfile | `./deploy/Recommendation.Dockerfile`, build context `.`, Docker Command mặc định |
| Environment | Liên kết nhóm `instagram-recommendation-auth`. Đặt `DATABASE_URL` bằng URL nội bộ của PostgreSQL hiện tại |
| Health Check | TCP mặc định. Python mở cổng sau khi nạp encoder |
| RAM | Khuyến nghị bắt đầu từ 1 GiB và đo với dữ liệu thật trước khi phục vụ người dùng |

Nếu chạy model dạng Web Service, dùng URL HTTPS của model cho `RECOMMENDATION_SERVICE_URL` trong **Environment** của web chính. Nếu chạy dạng Private Service, dùng địa chỉ HTTP nội bộ trên tab **Connect**. Cả hai chế độ yêu cầu bearer token ở `/health` và `/rank`. Web dùng `/health` kiểm tra database và báo model đã được cấu hình mà không chờ model. Khi xếp hạng, web giới hạn kiểm tra model trong 1,5 giây và gọi rank trong 8 giây. Khi cần phục hồi site, giữ biến URL trống để tiếp tục dùng bảng tin dự phòng.

## Checkpoint ALS và bộ nhớ

### Release 0.1.10: phối hợp schema và hai service

Release này đổi bảng `posts` thành `content`. Trước deploy, sao lưu database và kiểm tra/sao lưu các bảng sẽ bị xóa: `password_resets`, `recommendation_als_checkpoints`, `group_members_follow_cleanup_backup`. Migration down chỉ tạo lại ba bảng rỗng; không khôi phục dữ liệu đã xóa. Link reset đã gửi trước nâng cấp hết hiệu lực, người dùng cần yêu cầu lại.

Chọn cùng commit release cho Web và Recommendation Service. Trong cửa sổ bảo trì, ngừng model cũ truy vấn database, deploy Web để chạy migration một lần, rồi deploy Recommendation Service mới và xác minh `/health` cùng kết quả For you. Không giữ model cũ đọc `posts` sau khi bảng đã đổi tên. Khi fit ALS chưa xong hoặc model chưa sẵn sàng, kiểm tra Web vẫn dùng fallback feed. Không chạy demo seeder trên live.

Nếu cần rollback, phối hợp dừng cả hai service, đưa schema và ứng dụng về cùng phiên bản. Đổi `content` về `posts` có thể giữ nội dung, nhưng muốn khôi phục các bảng bị xóa phải dùng bản backup đã xác minh. Không tự động chạy undo-all hoặc chỉ rollback một service trong lúc service còn lại dùng schema khác.

Recommendation Service lưu checkpoint UUID dạng file tại `RECOMMENDATION_ALS_DIR`, không lưu trong PostgreSQL. Khi khởi động, dịch vụ dùng lại file có sẵn. Nếu chưa có file, dịch vụ đọc lượt thích bài công khai từ PostgreSQL và fit checkpoint mới (`RECOMMENDATION_FIT_ON_START=true`, mặc định trong image). Bước fit có giới hạn hai phút và chạy trước khi nạp E5. Nếu chưa có lượt thích hoặc fit lỗi, dịch vụ dùng E5. Ổ đĩa mặc định của Render không giữ file qua các lần deploy nên mỗi lần deploy sẽ fit lại. Gắn Persistent Disk và trỏ `RECOMMENDATION_ALS_DIR` vào một thư mục con chưa tồn tại trên ổ đó nếu muốn giữ checkpoint. Trong lúc chạy, dịch vụ không tự fit lại khi có thêm lượt thích. Khởi động lại web không khởi động model hoặc fit.

Image model mặc định dùng 1 luồng, lô suy luận nhỏ và giới hạn 60 ứng viên. Khi kiểm thử live, thích 3 bài công khai, mở For you và theo dõi đỉnh Memory trong Render lúc suy luận. Nếu cần đo fit, dùng database thử hoặc tạo checkpoint trong lần triển khai đã được lên lịch và theo dõi Memory trước khi nạp E5. Hai service có quota RAM riêng. Nếu model sát 512 MiB hoặc bị restart, giữ web trên Free và để bảng tin dùng fallback trong lúc đánh giá cấu hình model lớn hơn. [Giới hạn Render Free](https://render.com/docs/free)

Đo ngày 01/12/2026 trong Docker Linux với giới hạn cgroup và không cấp swap. Web dùng khoảng 39 MiB khi khởi động và trả trang/health trên cấu hình thử. Model bị OOM ở 512 MiB khi nạp E5, còn ở giới hạn 1 GiB, xếp hạng 60 ứng viên bằng E5 có đỉnh khoảng 550 MiB và mất 6 giây. Fit ALS riêng trên 10.000 lượt thích giả lập đạt đỉnh khoảng 42 MiB. Số đo phụ thuộc dữ liệu và không đại diện cho tải đồng thời hoặc dung lượng checkpoint production.

Trong **Environment** của Web Service, thêm `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` và `CLOUDINARY_API_SECRET` để bật upload ảnh/video. Thêm `RESEND_API_KEY` và `MAIL_FROM` nếu cần email khôi phục. Đặt các giá trị này trực tiếp trên Render.
