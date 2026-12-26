# Changelog

## 0.1.33 - 2026-12-26

- Giữ bài vừa thích tại vị trí hiện tại trong For You (#220).

## 0.1.32 - 2026-12-22

- Hoàn tác thay đổi caption in đậm cỡ 24px (PR #216), trả caption bài viết về kiểu chữ trước đó.

## 0.1.31 - 2026-12-21

- Căn giữa ảnh và video ngắn trong bài có nhiều media.
- Ẩn bài tự đăng và bài đã thích trong For you, kể cả khi dùng bảng tin dự phòng.

## 0.1.30 - 2026-12-21

- Cập nhật thứ tự For you và giữ vị trí bài đã thích ổn định khi tải thêm trang.

## 0.1.29 - 2026-12-21

- Thêm tab Latest để xem bài mới nhất trên Home.

## 0.1.28 - 2026-12-21

- Khôi phục kết nối Socket.IO khi access token hết hạn và mạng gián đoạn.

## 0.1.27 - 2026-12-20

- Xóa alias cũ trong socialService và cho bộ kiểm thử gọi trực tiếp các service tương ứng.

## 0.1.26 - 2026-12-20

- Sắp xếp các route backend theo tiền tố URL.

## 0.1.25 - 2026-12-20

- Cập nhật bảng tin đề xuất và bổ sung chế độ hiển thị bài công khai khi ranker không sẵn sàng.
- Tách quyền quản trị khỏi thao tác của thành viên và mở đúng tài khoản từ báo cáo.
- Sắp xếp lại frontend theo các module trong báo cáo.

## 0.1.24 - 2026-12-18

- Thêm nút hiện hoặc ẩn mật khẩu ở màn đăng nhập và đăng ký.
- Bỏ tab Posts và Reels khỏi Home, giữ điều hướng tới Reels trong menu chính.

## 0.1.23 - 2026-12-17

- Bỏ vạch dày ở cạnh trái mục đang chọn trên sidebar.

## 0.1.22 - 2026-12-17

- Gửi thông báo cho tác giả khi quản trị viên ẩn hoặc khôi phục nội dung.
- Sửa nhãn trục tung biểu đồ phân tích và màu nhãn trên biểu đồ, trang Explore.
- Giữ thanh điều hướng thu gọn khi mở menu More và hiển thị đầy đủ menu.

## 0.1.21 - 2026-12-17

- Thêm trang thiết lập quản trị viên đầu tiên qua trình duyệt, dùng chung nghiệp vụ với CLI.

## 0.1.20 - 2026-12-17

- Giữ dải Story, bỏ tab Story riêng và bỏ liên kết giữ chỗ ở trang chủ.
- Đặt Post và Reel cạnh nhau trên desktop và xếp dọc trên màn hình hẹp.

## 0.1.19 - 2026-12-17

- Chỉnh tab hồ sơ và feed, hộp thoại sửa hồ sơ, Share và thời gian hiển thị.
- Thống nhất các nhãn giao diện cập nhật sang tiếng Anh.
- Hiển thị tên nhóm cho tác giả và cập nhật người follow lẫn nhau trong inbox.

## 0.1.18 - 2026-12-17

- Bỏ thẻ Topics khỏi trang chủ, giữ gợi ý tài khoản.
- Giữ sidebar thu gọn khi mở Tìm kiếm hoặc Thông báo.

## 0.1.17 - 2026-12-17

- Bỏ nhãn ZOCIAL phía trên tiêu đề Home, Explore, Settings, Creator analytics, Messages và Profile.

## 0.1.16 - 2026-12-16

- Chuyển quyền cấp Creator về quản trị viên và cập nhật luồng đăng ký, báo lỗi và quản lý nhóm.
- Bổ sung tab và nhãn quyền xem trên hồ sơ, trang chủ và màn kiểm duyệt.
- Cập nhật Story ngay sau khi sửa hoặc xóa và cho đổi quyền xem khi không có caption.

## 0.1.15 - 2026-12-16

- Cá nhân hóa For You theo lịch sử LIKE, kể cả sau khi bỏ thích.
- Tạo và lưu nhóm cùng thành viên, bảo toàn danh sách khi nhiều yêu cầu lưu đồng thời.
- Bổ sung API xem và đổi quyền xem của tác giả bài viết.

## 0.1.14 - 2026-12-16

- Bảo toàn liên kết nhật ký quản trị và giữ người duyệt chưa rõ trên report cũ.
- Giữ quyền xem động cho bài follower cũ và dùng Công khai hoặc Nhóm cho bài mới.
- Bổ sung ràng buộc trên tài khoản, lượt follow, nhóm và các chỉ mục PostgreSQL.

## 0.1.13 - 2026-12-16

- Đổi tên cột và cập nhật khóa chính của saved_posts và content_likes.
- Lưu thời điểm đọc thông báo, chi tiết nhật ký quản trị và nguồn sự kiện.
- Bỏ lượt thích bình luận. Sửa test recommendation và ghi đúng nhật ký khi cập nhật tài khoản đồng thời.

## 0.1.12 - 2026-12-16

- Đổi tên likes, saves, groups, interactions và reports thành content_likes, saved_posts, relationship_groups, behavior_events và violation_reports; giữ nguyên dữ liệu và cập nhật model/truy vấn liên quan.
- Đổi tên ràng buộc/chỉ mục cùng bảng và cập nhật trigger kết luận report; giữ migration trạng thái và backfill thông báo tương thích cả tên bảng cũ/mới.
- Xác minh nâng cấp, rollback và nâng cấp lại trên dữ liệu mẫu; cần triển khai Web và Recommendation Service đồng bộ với schema mới.

## 0.1.11 - 2026-12-16

- Chặn tạo like, save và comment trên Story; vẫn cho phép gỡ save cũ.
- Chuyển mã trạng thái tài khoản, nội dung, report, kết luận và tin nhắn sang tiếng Anh, cập nhật ràng buộc/chỉ mục/trigger và giao diện quản trị.
- Giữ backfill thông báo kiểm duyệt tương thích cả mã trạng thái cũ và mới; kiểm tra chạy lại không nhân đôi, không báo nhầm bài đang hiển thị.

## 0.1.10 - 2026-12-16

- Chuyển khôi phục mật khẩu sang token ký có thời hạn, vô hiệu sau đổi mật khẩu; bỏ bảng password_resets.
- Lưu ALS checkpoint thành file, dùng lại khi restart hoặc fit lại từ lượt thích khi chưa có file; bỏ bảng checkpoint PostgreSQL.
- Bỏ bảng backup dọn thành viên nhóm cũ; đổi tên posts thành content và cập nhật truy vấn, chỉ mục, ràng buộc/trigger.
- Giữ API và giao diện; cần phối hợp cập nhật Web và Recommendation Service khi triển khai schema mới.

## 0.1.9 - 2026-12-14

- Chuẩn hóa vai trò và trạng thái tài khoản/nội dung; lưu media, hội thoại và kết luận report trong các bảng riêng, giữ dữ liệu cũ khi nâng cấp.
- Xóa mềm bài viết, giữ thành viên nhóm khi unfollow, lưu quyết định giữ nội dung sau kiểm duyệt.
- Thêm thông báo tin nhắn; xử lý retry đồng thời và cập nhật trạng thái đọc giữa nhiều tab.
- Gợi ý tài khoản theo sở thích chung; hỗ trợ bài viết chỉ có chữ và tách backend theo controller/service/DAO.
- Form report có danh sách lý do và mô tả bổ sung; admin xem đối tượng, chọn kết luận/hành động và lưu ghi chú xử lý.

## 0.1.8 - 2026-12-07

- Đồng bộ Story/Reel qua Redux khi đăng, phân trang và đổi tài khoản.
- Cập nhật giao diện Zocial, icon, theme, hồ sơ, chat và bình luận trả lời lồng nhau.
- Thêm bảng tin Follow với kiểm tra quyền xem; giữ đúng tab khi đăng nhập từ Follow.
- Bổ sung thống kê Post/Story/Reel và hoạt động theo ngày; hiển thị trả lời mới khi danh sách đã thu gọn.
- Sửa menu cài đặt màn hình nhỏ; thêm kiểm thử hồi quy cho quyền riêng tư, phân trang, thống kê và đổi tài khoản.

## 0.1.7 - 2026-12-06

- Bổ sung thông báo gửi report và kết quả ẩn bài cho tác giả; backfill dữ liệu cũ với tối đa một thông báo cho mỗi bài, chọn report xử lý gần nhất.
- Giữ nguyên thông báo đã gửi và bảo đảm chạy lại backfill không tạo thêm bản sao.
- Hiển thị preview bài chia sẻ trong chat, caption mở rộng/thu gọn và nút thống kê tại hồ sơ creator.
- Thêm kiểm thử nâng cấp database có nhiều report, thông báo tồn tại, loại trừ bài không phù hợp và giữ dữ liệu khi rollback.

## 0.1.6 - 2026-12-06

- Đổi nhận diện giao diện sang Zocial: logo Syne dạng SVG, favicon, tiêu đề và footer theo theme.
- Bổ sung Docker Compose chạy model local và hướng dẫn ngrok kết nối web Render, cùng lệnh xuất lượt thích công khai để fit ALS.
- Điều chỉnh khung ảnh/video theo tỉ lệ, nền mờ cho media dọc và điều khiển phát/dừng, âm lượng, thanh thời gian.
- Đồng bộ cải tiến bình luận, thông báo và phóng to ảnh của dev; bổ sung kiểm thử xuất dữ liệu ALS và thao tác video.

## 0.1.5 - 2026-12-05

- Đánh dấu mọi thông báo của tài khoản đã đọc khi mở bảng Notifications, lưu trên server và đồng bộ giữa các tab.
- Khôi phục danh sách khi cập nhật thất bại; bỏ phản hồi tải cũ để badge không xuất hiện lại do request chậm.
- Giữ thao tác đánh dấu đã đọc/chưa đọc từng thông báo và bổ sung kiểm tra cách ly dữ liệu giữa tài khoản.

## 0.1.4 - 2026-12-05

- Thử tải lại ảnh bài viết lỗi tối đa hai lần; hiển thị thông báo khi ảnh vẫn không tải được.
- Giữ URL ảnh ngoài có chữ ký và trạng thái phóng to/kéo ảnh trong lúc retry.
- Giới hạn khung zoom để ảnh dọc hiển thị trọn nội dung ở mức zoom mặc định.

## 0.1.3 - 2026-12-05

- Đồng bộ giao diện feed cuộn liên tục, thông báo, bình luận và luồng đăng nhập quản trị.
- Bổ sung sửa bình luận, phóng to ảnh, tìm tài khoản gợi ý và biểu đồ thống kê cùng thang đo.
- Thu hồi phiên đăng nhập với refresh token duy nhất và cập nhật token version nguyên tử; chặn refresh của tài khoản bị khóa.
- Giới hạn cập nhật hồ sơ theo trường cho phép; giữ điều kiện follow hai chiều khi nhắn tin, thử lại và typing.
- Giữ fallback Latest và phân trang khi dịch vụ gợi ý không sẵn sàng; bổ sung bộ kiểm thử workbook và cấu hình triển khai production.

## 0.1.2 - 2026-12-01

- Tách web và tiến trình gợi ý E5/ALS để web vẫn phục vụ bảng tin công khai khi model chưa sẵn sàng.
- Chuyển khởi tạo và nạp checkpoint ALS sang Recommendation Service, giữ checkpoint trong PostgreSQL.

## 0.1.1 - 2026-12-01

- Theo xác nhận của chủ repo, merge `main` không yêu cầu approval độc lập; vẫn cần PR, QA đúng commit, check release và quyền merge của chủ repo.

- Đồng bộ PR #38 (Render Blueprint) và #39 (đăng nhập For you) vào `dev`, giữ các thay đổi live đang có trên `main`.
- Hợp nhất lịch sử live và quy định release vào nhánh tích hợp trước khi phát hành.
- Tích hợp PR #45: For you xếp hạng bằng E5 và ALS theo lượt thích của tài khoản; dưới 3 bài đã thích dùng bài công khai mới nhất.
- Giữ lượt xếp hạng khi tải thêm từng 10 bài; khi lỗi mạng có thể thử lại đúng trang để không bỏ sót bài.
- Docker chạy Python ranker trên loopback, tải encoder theo revision/SHA-256; migration `20261201000000-recommendation-als-checkpoints.js` thêm bảng lưu checkpoint ALS qua các lần restart.
- Render Blueprint dùng nhánh `main`. Kiểm tra model readiness, cold start, hai trang gợi ý và khôi phục checkpoint sau deploy theo `deploy/RENDER.md`.

## 0.1.0 - 2026-11-30

- Ghi nhận baseline đang có trên `main`: deploy Render và hộp thoại đăng nhập For you.
- Thiết lập quy định release/hotfix cho nhánh live, không thay đổi chức năng ứng dụng.

Version này là mốc quản lý release của repo, không thay thế version package frontend/backend.
