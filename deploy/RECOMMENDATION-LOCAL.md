# Chạy mô hình cho web Render bằng Docker trên máy nhóm

Web và PostgreSQL chạy trên Render. Docker Desktop trên máy thành viên chạy `ranker` và `tunnel`. Render gọi địa chỉ HTTPS của ngrok, sau đó ngrok chuyển yêu cầu đến `http://ranker:10000` trong mạng Docker. Khi ranker hoặc tunnel mất kết nối, **Home → For you** hiển thị bài công khai mới nhất.

## 1. Chuẩn bị tài khoản và token

1. Tạo tài khoản ngrok Free và sao chép giá trị ở mục **Your Authtoken**. Trong **Domains**, xem địa chỉ **Dev Domain** của tài khoản. Ngrok tự dùng địa chỉ này khi container kết nối. Địa chỉ được giữ sau khi khởi động lại với cùng tài khoản. [Your Authtoken](https://dashboard.ngrok.com/get-started/your-authtoken) · [Domains](https://dashboard.ngrok.com/domains) · [Gói ngrok Free](https://ngrok.com/docs/pricing-limits/free-plan-limits#domains)
2. Mở Render Dashboard, chọn web service `instagram-4-0-demo` và vào **Environment** để lấy `RECOMMENDATION_SERVICE_TOKEN`. Nếu biến đến từ Blueprint, xem trong nhóm `instagram-recommendation-auth`. Nếu web chưa có biến này, tạo token ngẫu nhiên bằng trình quản lý mật khẩu rồi dùng cùng một giá trị cho Render và file local ở bước tiếp theo.
3. Mở PowerShell tại thư mục gốc repo và chuẩn bị file cấu hình. Lệnh dưới đây giữ lại file nếu đã có.

   ```powershell
   if (-not (Test-Path .env.recommendation-live)) {
       Copy-Item .env.recommendation-live.example .env.recommendation-live
   }
   notepad .env.recommendation-live
   ```

4. Điền hai biến dưới đây bằng giá trị thật. Nếu file cũ có dòng `TUNNEL_TOKEN`, thay tên dòng đó bằng `NGROK_AUTHTOKEN` và điền token ngrok. Giữ hai token trong file local và Render Dashboard theo bảng bên dưới. Repo bỏ qua file `.env.recommendation-live`.

   | Biến | Nơi cấu hình |
   | --- | --- |
   | `NGROK_AUTHTOKEN` | File `.env.recommendation-live` trên máy chạy Docker |
   | `RECOMMENDATION_SERVICE_TOKEN` | File `.env.recommendation-live` và web service trên Render, cùng một giá trị |
   | `RECOMMENDATION_SERVICE_URL` | Web service trên Render, điền ở bước 3 sau khi Docker chạy |

## 2. Khởi động và kiểm tra Docker

Mở Docker Desktop ở chế độ Linux containers. Chạy từ thư mục gốc của repo.

```powershell
docker compose --env-file .env.recommendation-live -f deploy/compose.recommendation.yml up -d --build
docker compose --env-file .env.recommendation-live -f deploy/compose.recommendation.yml ps
docker compose --env-file .env.recommendation-live -f deploy/compose.recommendation.yml logs --tail 30 tunnel
```

Lần đầu Docker tải image ngrok và tải encoder E5 khi build ranker. Khi `ranker` báo `healthy`, Compose khởi động `tunnel`. Dòng log `started tunnel` có URL HTTPS, trùng với Dev Domain trong ngrok Dashboard.

Thay giá trị ví dụ của `$url` bằng URL thật. Lệnh đầu tiên phải trả HTTP `401` vì chưa gửi token. Lệnh thứ hai hỏi token ở chế độ ẩn và phải trả JSON có `status: ok` cùng `model_version`. `als_ready` có thể là `false` ở lần thiết lập đầu tiên.

```powershell
$url = 'https://ten-duoc-cap.ngrok-free.app'
curl.exe -i "$url/health"
$secret = Read-Host 'RECOMMENDATION_SERVICE_TOKEN' -AsSecureString
$token = [pscredential]::new('ranker', $secret).GetNetworkCredential().Password
try {
    Invoke-RestMethod -Uri "$url/health" -Headers @{ Authorization = "Bearer $token" } |
        Select-Object status, als_ready, model_version, als_weight, embedding_weight
} finally {
    Remove-Variable token, secret
}
```

Nếu ngrok hiện trang cảnh báo khi mở URL trực tiếp bằng trình duyệt, dùng kiểm tra PowerShell ở trên. Backend Render gọi model trực tiếp từ máy chủ. [Cảnh báo trình duyệt của ngrok](https://ngrok.com/docs/faq/browser-warning)

## 3. Kết nối web Render

1. Trong Render Dashboard, vào **instagram-4-0-demo → Environment**. Thêm hoặc sửa `RECOMMENDATION_SERVICE_URL` bằng URL gốc từ bước 2, ví dụ `https://ten-duoc-cap.ngrok-free.app`. Bỏ phần `/health` khi điền giá trị.
2. Nếu ở bước 1 phải tạo token mới, thêm `RECOMMENDATION_SERVICE_TOKEN` bằng giá trị đã điền trong Docker. Chọn **Save and deploy** và đợi Render báo deploy thành công. Bản web đã hỗ trợ hai biến này có thể dùng ngay bản build hiện tại của Render. [Cập nhật biến môi trường trên Render](https://render.com/docs/configure-environment-variables#in-the-render-dashboard)
3. Mở `/health` trên website Render. `recommendation.status` bằng `external_configured` xác nhận web đã đọc URL. Kiểm tra **For you** ở bước 4 để xác nhận web thực sự gọi được model.

## Tạo checkpoint ALS cho dữ liệu của web

Docker chạy E5 ngay khi encoder sẵn sàng. Để bật ALS, quản trị viên xuất lượt thích đang tồn tại trên bài công khai từ database live. Thực hiện bước này một lần khi web đã có dữ liệu lượt thích. Lệnh chỉ xuất cặp UUID người dùng và bài viết.

Chạy các lệnh sau từ thư mục gốc repo với dependencies backend đã cài (`npm ci` trong `Source_Code/backend`). Đặt `DATABASE_URL` của database live trong phiên PowerShell dùng để xuất. Nếu xuất từ máy cá nhân, dùng **External Database URL** của Render và bảo đảm IP của máy đã được cấp quyền. Blueprint của repo đặt danh sách IP truy cập ngoài trống. Quản trị viên có thể xuất qua một kết nối đã được cấp quyền rồi chuyển file `likes.json` đến máy chạy Docker. [Kết nối PostgreSQL trên Render](https://render.com/docs/postgresql-creating-connecting#external-connections)

```powershell
New-Item -ItemType Directory -Force .recommendation-live | Out-Null
Push-Location .\Source_Code\backend
try {
    $likes = node .\scripts\fit-recommendation-als.cjs --export-likes
    if ($LASTEXITCODE -ne 0) { throw 'Unable to export ALS likes' }
} finally {
    Pop-Location
}
$likes | Set-Content -LiteralPath .recommendation-live\likes.json -Encoding ascii
```

Đưa `likes.json` vào `.recommendation-live/` trên máy chạy Docker. Sau đó chạy lệnh dưới đây để tạo checkpoint một lần. Container fit tạm thời có quyền ghi vào thư mục `als`. Container phục vụ web đọc checkpoint và nhận lượt thích mới từ backend theo từng yêu cầu.

```powershell
$alsRoot = (New-Item -ItemType Directory -Force .recommendation-live\als).FullName
Get-Content -Raw -LiteralPath .recommendation-live\likes.json |
    docker compose --env-file .env.recommendation-live -f deploy/compose.recommendation.yml `
        run --rm --no-deps -T --volume "${alsRoot}:/fit-output" ranker `
        fit --als-dir /fit-output/checkpoint --threads 1
```

### Xác nhận Docker đã nạp ALS

Lần đầu, ranker tự nạp checkpoint khi kiểm tra `/health`. Chạy lệnh sau từ thư mục gốc repo để đọc cấu hình đang phục vụ. Token được đọc trong container và không xuất ra màn hình.

```powershell
@'
(async () => {
  const r = await fetch('http://127.0.0.1:10000/health', {
    headers: { Authorization: 'Bearer ' + process.env.RECOMMENDATION_SERVICE_TOKEN },
    signal: AbortSignal.timeout(5000)
  });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const { status, als_ready, embedding_weight, als_weight, model_version, anchor_ids } = await r.json();
  console.log({ status, als_ready, embedding_weight, als_weight, model_version, anchors: anchor_ids?.length });
  if (!als_ready || embedding_weight !== 0.8 || als_weight !== 0.2) process.exitCode = 1;
})().catch(e => { console.error(e.message); process.exitCode = 1; });
'@ | docker compose --env-file .env.recommendation-live -f deploy/compose.recommendation.yml exec -T ranker node
```

Khi `als_ready` là `true`, trọng số E5 là 0,80 và ALS là 0,20. Kiểm tra thêm qua ngrok ở bước 2. Với bài chưa có đủ tín hiệu cộng tác, `recommendation.alsAvailable` có thể là `false` dù mô hình đã nạp. Tài khoản có lịch sử LIKE dưới ba bài khác nhau còn quyền xem sẽ dùng bảng tin công khai mới nhất.

Docker đọc `als.npz`, `id_maps.npz` và `anchors.npy` từ `.recommendation-live/als/checkpoint` theo cấu hình mặc định. Thư mục này được giữ trên máy qua các lần khởi động. Dữ liệu thích mới được gửi kèm yêu cầu xếp hạng. Việc huấn luyện lại toàn bộ ma trận cần chạy riêng. Khi muốn cập nhật, fit vào thư mục mới, giữ bản cũ để có thể khôi phục, đổi thư mục mới thành `checkpoint` sau khi fit thành công rồi khởi động lại riêng `ranker`. Kiểm tra lại `model_version` và trọng số. Giữ bản sao SQL, tệp `likes.json` và checkpoint ngoài Git.

## 4. Kiểm tra trên web và thử bảng tin dự phòng

1. Đăng nhập trên web Render bằng tài khoản đã thích ít nhất ba bài công khai khác nhau. Chuẩn bị thêm vài bài của tài khoản khác, có caption và chưa được tài khoản kiểm thử thích.
2. Mở **Home → For you**. Trong DevTools (**F12 → Network**), chọn yêu cầu có đường dẫn `/post/recommended` và xem **Response**. Trường `algorithm` kết thúc bằng `-embedding` khi chạy E5 và chứa `-uuid-` khi checkpoint ALS đã nạp.
3. Dừng Docker Compose bằng lệnh dưới đây, sau đó tải lại trang và mở **For you**. Kiểm tra `algorithm` trở về `newest-public`. Tải lại trang giúp tạo yêu cầu trang đầu mới.

```powershell
docker compose --env-file .env.recommendation-live -f deploy/compose.recommendation.yml stop
```

## Bật lại sau khi khởi động máy

Hai container dùng `restart: unless-stopped`. Khi Docker Desktop khởi động lại, Docker tự bật lại các container đã để chạy. Có thể bật tùy chọn **Start Docker Desktop when you sign in to your computer** để Docker Desktop mở khi đăng nhập Windows. [Chính sách khởi động lại của Docker](https://docs.docker.com/engine/containers/start-containers-automatically/)

Nếu đã bấm Stop, chạy lệnh `stop` hoặc xóa container, mở Docker Desktop rồi chạy từ thư mục gốc repo.

```powershell
docker compose --env-file .env.recommendation-live -f deploy/compose.recommendation.yml up -d
```

Render tiếp tục dùng URL cũ khi cùng tài khoản ngrok kết nối lại. Nếu đổi máy chạy model, dừng hai container trên máy cũ, cấu hình máy mới với cùng tài khoản ngrok và cùng token của web. Nếu đã có checkpoint ALS, chuyển thư mục `.recommendation-live/als/checkpoint` sang máy mới để dùng lại.

## Kiểm tra khi web vẫn hiện bài mới nhất

| Dấu hiệu | Việc cần kiểm tra |
| --- | --- |
| `ranker` chưa `healthy` | Xem log bằng `docker compose --env-file .env.recommendation-live -f deploy/compose.recommendation.yml logs --tail 50 ranker`. |
| `tunnel` khởi động lại hoặc ngrok trả lỗi offline | Xem log `tunnel`, kiểm tra token ngrok và kết nối Internet trên máy chạy Docker. |
| `/health` qua ngrok trả `401` khi đã gửi token | Kiểm tra `RECOMMENDATION_SERVICE_TOKEN` nhập vào lệnh và biến trong file local. Nếu sửa file local, chạy lại `up -d` để Compose nạp giá trị mới. |
| `/health` qua ngrok chạy nhưng Render báo `external_not_configured` | Kiểm tra đã lưu và deploy biến `RECOMMENDATION_SERVICE_URL` trên đúng web service. |
| `/health` qua ngrok chạy nhưng `algorithm` là `newest-public` | Kiểm tra token Render, URL gốc, số bài đã thích và số ứng viên. Nếu phản hồi có `fallback: true`, xem log ranker trong lúc tải lại trang để kiểm tra lỗi hoặc thời gian xếp hạng. |
