# Triển khai website

Stack production chạy Caddy, React/Nginx, Express/Socket.IO và PostgreSQL bằng Docker Compose. Caddy phục vụ HTTPS và chuyển tiếp API, WebSocket và media trên cùng tên miền. Chỉ Caddy mở cổng ra ngoài. PostgreSQL, tệp upload và chứng chỉ TLS có volume riêng.

## Chuẩn bị

1. Chuẩn bị VPS Ubuntu có IP công khai. Cài [Docker Engine và Compose](https://docs.docker.com/engine/install/ubuntu/).
2. Tạo bản ghi DNS `A` cho tên miền hoặc tên miền con trỏ tới IPv4 của VPS. Chỉ thêm bản ghi `AAAA` nếu VPS có IPv6 hoạt động. Cho phép kết nối TCP tới cổng 80 và 443.
3. Đưa checkout chứa cấu hình production lên VPS. Các lệnh dưới đây chạy từ thư mục gốc checkout.

## Cấu hình và khởi chạy

```bash
umask 077
cp -n deploy/production.env.example .env.production
chmod 600 .env.production
```

Điền `SITE_DOMAIN` bằng tên miền, không gồm giao thức hoặc đường dẫn. Chạy `openssl rand -hex 32` ba lần để tạo giá trị riêng cho `POSTGRES_PASSWORD`, `ACCESS_TOKEN_CODE` và `REFRESH_TOKEN_CODE`. Chuỗi hex dùng được trong URL PostgreSQL của Compose. Thêm ba giá trị Cloudinary cho upload ảnh/video. Nếu bật khôi phục mật khẩu qua email, điền `RESEND_API_KEY` và `MAIL_FROM` từ người gửi đã xác minh.

```bash
docker compose --env-file .env.production -f compose.production.yml config -q
docker compose --env-file .env.production -f compose.production.yml up -d --build
docker compose --env-file .env.production -f compose.production.yml ps
```

Backend tự chạy migrations khi khởi động. Dùng URL HTTPS của tên miền để mở `/health`. Kết quả phải có `database: connected`. Sau đó kiểm tra đăng ký, đăng nhập và tải lại trang, đăng bài có ảnh, nhắn tin giữa hai trình duyệt và mở một liên kết trực tiếp đến bài viết. Nếu site chưa lên, xem log bằng lệnh sau.

```bash
docker compose --env-file .env.production -f compose.production.yml logs --tail=100 caddy backend
```

## Tài khoản quản trị và sao lưu

Database production khởi tạo riêng. Khi cần tài khoản Admin đầu tiên, chạy lệnh từ Bash, thay email bằng địa chỉ của quản trị viên và nhập mật khẩu tối thiểu 12 ký tự.

```bash
read -rsp 'Mật khẩu Admin: ' admin_password
printf '\n'
printf '%s\n' "$admin_password" |
  docker compose --env-file .env.production -f compose.production.yml exec -T backend \
    node scripts/bootstrap-admin.cjs --username admin --email admin@example.com --full-name "Quản trị viên"
unset admin_password
```

Mở `/admin/login` qua HTTPS. Trước khi cập nhật phiên bản, sao lưu PostgreSQL và lưu bản sao ngoài VPS. Giữ cả volume upload nếu site có media cục bộ. Sau khi cập nhật code, chạy lại lệnh `up -d --build` ở trên.

```bash
umask 077
mkdir -p "$HOME/instagram-backups"
docker compose --env-file .env.production -f compose.production.yml exec -T postgres \
  pg_dump -U postgres -d Instagram -Fc > "$HOME/instagram-backups/instagram-$(date +%F).dump"
```
