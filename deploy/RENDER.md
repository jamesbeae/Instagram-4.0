# Deploy trên Render Free

Trong Render Dashboard, chọn **New → Blueprint**, kết nối repo GitHub và chọn nhánh có `render.yaml`. Kiểm tra Web Service và PostgreSQL đều hiển thị gói **Free** trước khi triển khai. Blueprint tạo một Web Service cho React, API và Socket.IO cùng địa chỉ HTTPS do Render cấp, đồng thời tạo một PostgreSQL riêng. Backend tự chạy migrations khi khởi động.

Sau khi deploy, mở `/health` trên tên miền do Render cấp và xác nhận `database: connected`. Kiểm tra đăng ký, đăng nhập, tải lại trang và nhắn tin giữa hai tài khoản.

Trong **Environment** của Web Service, thêm `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` và `CLOUDINARY_API_SECRET` để bật upload ảnh/video. Thêm `RESEND_API_KEY` và `MAIL_FROM` nếu cần email khôi phục. Đặt các giá trị này trực tiếp trên Render.

Database khởi tạo trống, bạn có thể đăng ký tài khoản demo trong ứng dụng. Gói Web Service Free có thể ngủ sau 15 phút không có lưu lượng và PostgreSQL Free hết hạn sau 30 ngày. Xem [giới hạn gói Free](https://render.com/docs/free).
