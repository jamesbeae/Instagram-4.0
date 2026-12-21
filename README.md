# Instagram 4.0 · Đồ án tốt nghiệp

Dự án ở `D:\codes\Instagram-4.0`. React/TypeScript, Express, PostgreSQL, Sequelize, Socket.IO và Cloudinary.

Quy định tích hợp và phát hành live: [GIT-FLOW.md](GIT-FLOW.md). `dev` để phát triển; `main` chỉ nhận PR release hoặc hotfix đã duyệt để deploy lên Render.

## Chạy ứng dụng

Đã cấu hình và xác minh ngày 20/10/2026: Docker Engine hoạt động với WSL 2. PostgreSQL chạy trong container `instagram-40-postgres-1`, cổng **127.0.0.1:5432**, database **Instagram**. Frontend và backend hiện chạy bằng Node trên Windows.

1. Mở Docker Desktop, đợi Engine running.
2. Trong thư mục dự án, chạy `& .\Run-Local.ps1` (mặc định Docker).
3. Kiểm tra bằng `& .\Run-Local.ps1 -Status`; dừng bằng `& .\Run-Local.ps1 -Stop`.

Dữ liệu đã chuyển từ portable sang Docker và đối chiếu nội dung khớp toàn bộ **15 bảng**. Bản SQL backup giữ tại `D:\codes\Instagram-4.0-local\backup-20261020-221125.sql`. DB portable cũ ở `D:\codes\Instagram-4.0-local\data`, đã dừng và được giữ làm bản dự phòng; không chạy chuyển lại vào DB Docker đang có dữ liệu.

Trên máy mới cần chuẩn bị WSL/Virtual Machine Platform bằng `Setup-Docker.ps1` với quyền Administrator, restart khi Windows yêu cầu. `Move-Database-To-Docker.ps1` chỉ dùng để chuyển từ portable vào DB Docker trống.
Frontend: http://localhost:5173/ · Backend: http://localhost:8000/health.

`Run-Local.ps1 -Status` báo provider/cổng DB từ phiên đã khởi chạy. Tạm chạy khi Docker chưa sẵn sàng: `Run-Local.ps1 -Database Portable`. Script không tự đổi sang portable khi Docker lỗi.

Hai tài khoản **chỉ có trong DB demo đã seed**: `owner@example.com / 12345678`, `viewer@example.com / 12345678`. DB Docker hoàn toàn mới có role mặc định nhưng chưa có tài khoản demo; có thể đăng ký tài khoản mới. Không chạy lại seeder bài mẫu trên dữ liệu thật vì seeder cũ xóa/tạo lại dữ liệu demo.

Đóng gói cả ba dịch vụ: `docker compose --profile app up -d --build` sau khi dừng frontend/backend đang chạy trên máy. Backend container tự chạy migrations. Volume DB `instagram_postgres_data` được Docker quản lý, không nằm trong source; volume media `instagram_uploads`. Cổng chỉ bind 127.0.0.1 cho môi trường local. Đây là cấu hình local; triển khai công khai cần domain/HTTPS, secrets riêng, backup và cấu hình cookie/origin.

## Các chức năng đã triển khai

| Nhóm | Chức năng |
| --- | --- |
| Tài khoản | Đăng ký/đăng nhập, JWT/refresh, chỉnh hồ sơ, đổi mật khẩu, luồng khôi phục qua email |
| Quan hệ | Theo dõi/bỏ theo dõi, tìm kiếm, gợi ý người dùng, danh sách bạn bè/đồng nghiệp/gia đình tùy tên |
| Bài viết | Nhiều ảnh/video, tạo/sửa/xóa, feed phân trang, permalink và sao chép link |
| Tương tác | Like/unlike, comment, save/unsave, tab bài đã lưu chỉ hiện với chủ tài khoản |
| Nội dung | Bài viết, Story hết hạn sau 24 giờ và Reel là nội dung riêng gồm một video; video bài viết cũ vẫn được giữ trong Reels để tương thích |
| Riêng tư | Chia sẻ public/followers/relation list; kiểm tra quyền trên feed, chi tiết, profile, tương tác và media local |
| Realtime | Socket xác thực JWT, tin nhắn có lưu DB, online nhiều phiên, thông báo từ hành vi đã lưu trên server |
| Phân quyền | User/creator/admin; creator lọc thống kê theo ngày/bài viết; admin xử lý báo cáo, kiểm duyệt nội dung có ghi chú, xem thống kê theo ngày/nhóm, khóa tài khoản và đổi role |
| Gợi ý | Home → For you dùng ALS và embedding từ 3 bài đã thích. Dưới ngưỡng, hiện bài công khai theo thời gian mới nhất. |

## Chạy mô hình For you

**Demo Docker tách riêng trên máy.** Từ thư mục gốc chạy `.\deploy\Start-ForYouDemo.ps1` và mở http://127.0.0.1:8081. Thêm `-Stop` để dừng và giữ lại hai volume PostgreSQL và ALS. Bộ dữ liệu minh họa gồm 36 bài và 84 lượt thích tổng hợp, không dùng dữ liệu từ Render hoặc database cục bộ của người dùng. Dùng email `demo_bien@example.com`, `demo_bep@example.com`, `demo_code@example.com` hoặc `demo_moi@example.com`. Mật khẩu nằm ở dòng `DEMO_LOGIN_PASSWORD` trong `.recommendation-live/demo.env`. Giữ file này ngoài Git và không chiếu các token khi demo.

**Kiểm tra mô hình.** Xem `recommendation.model` ở /health của web và `algorithm` trong /v1/api/post/recommended. Khi đã có checkpoint của chính ứng dụng, dịch vụ Python dùng cấu hình 80% E5 + 20% ALS trong `Source_Code/recommendation/web-ranking.json`. Tệp này được xuất riêng bằng `python -m hybrid.deployment` tại repo mxh-ai-train. Khi thiếu checkpoint, dịch vụ dùng 100% E5 và phiên bản kết thúc bằng `-embedding`. Khi thiếu lịch sử hoặc dịch vụ lỗi, API lấy bài công khai mới nhất.

**Phạm vi.** For you chỉ hiện bài của người khác mà người xem có quyền xem và hiện chưa thích. Backend lọc trước khi xếp hạng và kiểm tra lại khi trả từng trang. Bài trong nhóm chỉ hiện khi người xem còn là thành viên. Khi người xem thích một bài, giao diện ẩn bài đó khỏi For you. Sau khi bỏ thích, bài có thể được gợi ý lại khi làm mới. Bảng tin dự phòng áp dụng cùng điều kiện và chỉ lấy bài công khai, mới nhất trước. Tab Latest dùng `/post/feed` để liệt kê bài được phép xem theo thời gian, gồm cả bài tự đăng và bài đã thích.

Lịch sử lấy tối đa 20 bài còn quyền xem từ sự kiện LIKE, kể cả đã bỏ thích. Với giới hạn 60 ứng viên, có tối đa 15 vị trí bổ sung từ nhóm phổ biến. Thí nghiệm Bluesky gốc loại bài từng thích và giữ trọng số thắng validation 75/25 trong gói ngoại tuyến. Điểm ngoại tuyến không đo chất lượng của dữ liệu demo.

Để chạy Python ngoài Docker trên bản clone mới, giữ mã suy luận và manifest của web. Dùng `deploy/prepare-recommendation-model.py` với thư mục bundle riêng như trong Dockerfile hoặc bổ sung các tệp dữ liệu còn thiếu được liệt kê trong manifest từ gói hybrid-v3. Không ghi đè thư mục hybrid của web bằng bản thí nghiệm. Từ thư mục gốc repo, cài môi trường Python 3.11 và mở dịch vụ xếp hạng trong một terminal riêng.

```powershell
py -3.11 -m venv .venv-recommendation
& .\.venv-recommendation\Scripts\python.exe -m pip install -r .\Source_Code\recommendation_model\requirements.txt
& .\.venv-recommendation\Scripts\python.exe -B .\Source_Code\recommendation\serve_recommendation.py
```

Backend dùng IP theo mặc định. Nếu dịch vụ chạy riêng, đặt `RECOMMENDATION_SERVICE_URL` trong backend và dùng cùng `RECOMMENDATION_SERVICE_TOKEN` ở cả hai bên. Khi dịch vụ chưa sẵn sàng, **For you** tiếp tục phục vụ bài công khai mới nhất.

Encoder trong bundle chấm caption của bài trên web. Để bật ALS theo UUID nội bộ, tạo lượt thích chồng lấp giữa các tài khoản trên bài công khai, rồi chạy một lần từ thư mục gốc repo:

```powershell
$env:RECOMMENDATION_PYTHON = (Resolve-Path .\.venv-recommendation\Scripts\python.exe).Path
Push-Location .\Source_Code\backend
npm.cmd run recommendation:fit
Pop-Location
```

Khởi động lại dịch vụ để nạp `recommendation_model/.project-als`. Với checkpoint UUID đã nạp, lượt thích và bỏ thích cập nhật điểm ALS của bài ở lần tạo bảng tin tiếp theo. Mỗi lượt duyệt giữ thứ tự xếp hạng để **Load more** lấy tiếp 10 bài. Để chạy kiểm thử API với Python thật, đặt `RECOMMENDATION_TEST_PYTHON` bằng đường dẫn trên và chạy `npm.cmd test` trong backend.

### Bật và tắt tunnel ngrok cho web Render

Docker Desktop chạy hai dịch vụ trên máy thành viên. `ranker` chạy mô hình và `tunnel` kết nối Render với mô hình qua ngrok. Mở Docker Desktop và chạy các lệnh dưới đây trong PowerShell tại thư mục gốc repo.

**Thiết lập lần đầu.** Tạo file local từ mẫu nếu chưa có.

```powershell
if (-not (Test-Path .env.recommendation-live)) {
    Copy-Item .env.recommendation-live.example .env.recommendation-live
}
notepad .env.recommendation-live
```

Điền `NGROK_AUTHTOKEN` của tài khoản ngrok dùng cho nhóm và `RECOMMENDATION_SERVICE_TOKEN` đúng với giá trị trên Render. Giữ file chứa token trên máy chạy Docker.

**Bật model và tunnel.** Build image ở lần chạy đầu rồi kiểm tra trạng thái và URL.

```powershell
docker compose --env-file .env.recommendation-live -f deploy/compose.recommendation.yml up -d --build
docker compose --env-file .env.recommendation-live -f deploy/compose.recommendation.yml ps
docker compose --env-file .env.recommendation-live -f deploy/compose.recommendation.yml logs --tail 30 tunnel
```

Khi `ranker` báo `healthy`, tìm URL HTTPS ở dòng `started tunnel`. Nếu thiết lập Render lần đầu, đặt URL gốc vào `RECOMMENDATION_SERVICE_URL` trong **Environment** của web rồi chọn **Save and deploy**. Khi bàn giao sang máy khác, dừng tunnel trên máy cũ. Máy mới dùng cùng tài khoản ngrok để giữ nguyên URL đã cấu hình.

**Tắt tunnel.** Lệnh sau ngắt kết nối từ Render và để model tiếp tục chạy trong Docker. **For you** trên Render sẽ hiện bài công khai mới nhất.

```powershell
docker compose --env-file .env.recommendation-live -f deploy/compose.recommendation.yml stop tunnel
```

Để dừng cả model và tunnel, dùng lệnh trên với `stop` và bỏ tên `tunnel`.

**Bật lại.** Docker tự khởi động các container đã để chạy khi Docker Desktop khởi động. Nếu trước đó đã dừng bằng `stop` hoặc nút **Stop**, dùng lệnh sau.

```powershell
docker compose --env-file .env.recommendation-live -f deploy/compose.recommendation.yml up -d
```

Xem [hướng dẫn Docker và ngrok](deploy/RECOMMENDATION-LOCAL.md) để kiểm tra **For you** trên web hoặc tạo checkpoint ALS.

## Cấu hình cần bổ sung

- **Cloudinary**: các biến CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET trong backend/.env. Khi chưa cấu hình, môi trường development/test lưu media trong backend/uploads. Production yêu cầu Cloudinary. Assets mới dùng authenticated delivery và được proxy qua backend sau khi kiểm tra quyền; chưa kiểm thử kết nối thật vì thiếu tài khoản Cloudinary.
- **Email khôi phục**: RESEND_API_KEY, MAIL_FROM đã xác minh, PASSWORD_RESET_URL. Khi thiếu, API trả thông báo chưa cấu hình. Token ngẫu nhiên chỉ lưu hash, hết hạn một giờ, dùng một lần và thu hồi phiên cũ. Test dùng nhà cung cấp email giả tại localhost, không gửi email thật. [Resend REST API](https://resend.com/vercel).
- **Facebook login**: đang ẩn mặc định; backend cũ vẫn chưa triển khai OAuth Facebook. Không bật VITE_ENABLE_FACEBOOK_LOGIN trước khi hoàn thiện xác minh token/app và cấu hình tài khoản Meta.
- **Docker/triển khai thật**: PostgreSQL container đã chạy healthy, đăng nhập và 8 kiểm thử backend đạt trên Docker. Profile app để đóng gói cả frontend/backend chưa được build/chạy trên máy này. Xem [hướng dẫn Docker Windows](https://docs.docker.com/desktop/setup/install/windows-install/).

## Tạo tài khoản Admin

Sau khi chạy migrations, người vận hành có quyền truy cập backend có thể tạo Admin đầu tiên. Dùng email và tên đăng nhập mới, chưa có trong hệ thống. Ví dụ với PowerShell 7 khi backend chạy trên Windows và PostgreSQL chạy trong Docker:

```powershell
Set-Location 'D:\codes\Instagram-4.0\Source_Code\backend'
Read-Host 'Mật khẩu Admin' -MaskInput | node scripts/bootstrap-admin.cjs --username admin-local --email admin-local@example.com --full-name "Quản trị viên"
```

Nếu backend chạy trong Docker Compose, chạy lệnh sau từ thư mục repo:

```powershell
Read-Host 'Mật khẩu Admin' -MaskInput | docker compose exec -T backend node scripts/bootstrap-admin.cjs --username admin-local --email admin-local@example.com --full-name "Quản trị viên"
```

Mật khẩu cần ít nhất 12 ký tự và tối đa 72 byte UTF-8. Đăng nhập bằng email và mật khẩu vừa đặt tại `http://localhost:5173/admin/login` để vào `/admin`. Khi hệ thống đã có Admin đang hoạt động, Admin có thể cấp thêm quyền cho tài khoản đã đăng ký qua **More → Moderation → Accounts**. Luồng đăng ký công khai luôn tạo tài khoản User.

## Kiểm thử

Frontend: `npm run build`, `npx vitest run`. Backend: đặt TEST_DATABASE_URL tới PostgreSQL test có quyền tạo DB, chạy `npm test`. Mỗi lần test API tạo và xóa một database tạm riêng; không reset DB ứng dụng. Kiểm tra quyền sửa/xóa, danh sách riêng tư và file media, Story hết hạn, upload sai định dạng, phân quyền quản trị, giả mạo socket, lịch sử chat, khôi phục mật khẩu một lần và thu hồi phiên. Không chạy bộ tích hợp trên tài khoản DB production.

## Thí nghiệm gợi ý

Nguồn theo phiếu giao đề tài: [Bluesky Social Dataset, Zenodo 14669616](https://zenodo.org/records/14669616). Chỉ tải feed_posts_likes.tar.gz (35.4 MB), kiểm tra MD5 công bố. Không tải toàn bộ 22 GB và không nhập danh tính/dữ liệu ngoài vào DB ứng dụng.

Pipeline `Source_Code/backend/scripts/train-recommendation.py` đọc trực tiếp gzip trong tar, không giải nén file tùy ý. Feed Science: **730.862** dòng duy nhất, chia thời gian 70/15/15, cùng timestamp giữ trong cùng tập. Trọng số quan tâm tác giả được chọn trên validation, giữ test riêng.

| Test với 995 người dùng đủ điều kiện | Popularity | Thêm quan tâm tác giả |
| --- | ---: | ---: |
| Sampled Hit/Recall@10 | 0.6633 | 0.6744 |
| Sampled Precision@10 | 0.06633 | 0.06744 |
| Sampled NDCG@10 | 0.4672 | 0.4859 |

Mỗi người được đánh giá với một positive tương lai và 99 negative lấy mẫu từ catalog train, loại bài đã like và yêu cầu ít nhất 5 bài train. Đây là kết quả lịch sử của thành phần quan tâm tác giả, lưu trong `scripts/recommendation-evaluation.json`. Mô hình đang dùng cho For you được mô tả ở mục chạy mô hình bên trên.

Để chạy lại, dùng Python 3: `python scripts/train-recommendation.py --archive PATH_TO_ARCHIVE --output OUTPUT_DIR`. Dữ liệu tải và artifact đầy đủ hiện ở `D:\codes\Instagram-4.0-local`. Phần tiếp theo cho báo cáo khoa học: full-catalog evaluation, cold start, ablation, dữ liệu view/comment/save thực tế và benchmark hiệu năng.

Frontend tải các trang và thư viện emoji theo nhu cầu để giảm JavaScript ban đầu. Cần đo lại kích thước bundle sau build và kiểm thử tải để xác nhận mục tiêu hiệu năng của đồ án.

## Đối chiếu thiết kế mới — 28/10/2026

Tài liệu đối chiếu ngày 28/10 là ảnh chụp trạng thái cũ. Hiện API và giao diện cho phép khách tìm kiếm tài khoản/nội dung công khai; quyền xem vẫn được kiểm tra ở backend. Xem [bảng đối chiếu 24 use case, schema và công việc còn thiếu](Source_Code/backend/docs/DESIGN_ALIGNMENT_2026-10-28.md) như ghi chú lịch sử, không dùng làm trạng thái hiện tại.

## Pipeline gợi ý Bluesky mở rộng

Bộ thí nghiệm offline riêng tại [Source_Code/recommendation](Source_Code/recommendation/START_HERE.md) hỗ trợ ALS trên 11 feed và gợi ý follow bằng đồ thị hai bước. Có kiểm thử, báo cáo full-catalog ranking trên nhóm warm và coverage. Dữ liệu nén, môi trường Python và mô hình được Git bỏ qua. Xem hướng dẫn để tái lập trên máy clone mới. Gợi ý follow đã kiểm thử trên đồ thị nhỏ; chưa hoàn tất đánh giá đồ thị Bluesky thật do tải dữ liệu bị treo.
