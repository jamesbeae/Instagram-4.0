# Giải thích tính năng gợi ý bài viết và người dùng

Cập nhật theo mã nguồn local ngày 25/11/2026.

Hệ thống có hai mục tiêu: giúp người dùng tìm bài viết phù hợp và tìm tài khoản muốn theo dõi. Hiện website đã có cách xếp hạng bài viết dựa trên hành vi và nội dung caption. Bộ thử nghiệm Python bổ sung mô hình ALS học từ lượt thích Bluesky và thuật toán gợi ý follow qua quan hệ hai bước. Hai thuật toán Python này chưa kết nối vào API website.

**Hashtag không bắt buộc để các thuật toán hiện có hoạt động.** Nhóm có thể bổ sung hashtag như một đặc trưng chủ đề cho bài mới và chức năng tìm kiếm. Hashtag không thay thế lịch sử tương tác, không tự làm ALS tốt hơn và chưa được mô hình ALS hiện tại sử dụng.

## 1 Phân biệt các phần đã làm

| Phần | Đã có gì | Chưa có gì |
|---|---|---|
| Gợi ý bài viết trong backend | Xếp hạng theo quan hệ follow, quan tâm tác giả, từ trong caption, độ phổ biến và độ mới | Chưa dùng vector ALS từ Python |
| Gợi ý người dùng trong backend | Trả tối đa 10 tài khoản mới, đang hoạt động, loại chính mình và người đã follow | Chưa dùng đồ thị hai bước để xếp hạng |
| Thử nghiệm ALS Python | Gộp 11 feed, train, lưu mô hình, sinh gợi ý và đánh giá | Chưa train từ hành vi của website và chưa xử lý kho bài 19,5 GB |
| Thuật toán follow Python | Đồ thị có hướng trong SQLite, ứng viên hai bước, baseline phổ biến và đánh giá | Chưa hoàn tất dựng và đánh giá đồ thị Bluesky thật |
| Hashtag | Caption có thể chứa chữ bắt đầu bằng dấu # | Chưa có xử lý hashtag riêng trong hai thuật toán đang xem xét |

“Có mã thuật toán” và “website đang sử dụng thuật toán” là hai trạng thái khác nhau. Để biết người dùng thật nhận gì, cần xem dịch vụ backend và API; để hiểu thí nghiệm học máy, xem thư mục Python này.

## 2 Người dùng nhìn thấy gì

Một người thường thích và lưu bài về nhiếp ảnh có thể được ưu tiên bài liên quan đến ảnh, tác giả từng tương tác và những người đang theo dõi. Khi mới đăng ký và chưa có lịch sử, hệ thống chưa biết sở thích, nên cần dự phòng bằng nội dung phổ biến, mới hoặc chủ đề người dùng chọn.

Với gợi ý follow, một ví dụ là An follow Bình và Chi; cả Bình và Chi đều follow Dũng. Dũng là một ứng viên hợp lý cho An. Đây là quan hệ có hướng: An follow Bình không đồng nghĩa Bình follow An.

Các ví dụ mô tả ý tưởng và hành vi mong muốn. Phần follow qua hai bước hiện nằm trong pipeline Python, chưa phải cách sidebar website đang chọn tài khoản.

## 3 Website hiện xếp hạng bài viết như thế nào

Mã chính: `../backend/src/api/services/recommendationService.js`, tính từ thư mục `recommendation`.

Luồng xử lý hiện tại:

1. Lấy tối đa 1.000 bài POST gần nhất đủ quyền xem, không lấy bài của chính người yêu cầu.
2. Lấy tối đa 5.000 sự kiện của người đó trong 90 ngày gần đây.
3. Lấy các tài khoản người đó đang follow.
4. Tính điểm từng bài, sắp xếp giảm dần và phân trang trả về frontend.

### Các tín hiệu hành vi

| Hành vi | Trọng số trong mã hiện tại |
|---|---:|
| Xem bài | 1 |
| Like | 3 |
| Comment | 4 |
| Save | 5 |
| Follow | 4 |
| Sao chép hoặc chia sẻ liên kết được ghi là SHARE | 0 |

SHARE vẫn có thể phục vụ thống kê nhưng hiện không được coi là tín hiệu sở thích. Các trọng số trên là lựa chọn của hệ thống, không phải thang điểm đúng cho mọi mạng xã hội.

Ảnh hưởng của sự kiện cũ giảm theo hàm `exp(-số ngày / 30)`. Ví dụ một sự kiện cách đây 30 ngày còn khoảng 36,8% trọng số ban đầu. “90 ngày” là phạm vi truy vấn, còn “30 ngày” là thang suy giảm; không phải cứ quá 30 ngày thì sự kiện bị bỏ.

### Điểm bài viết

Cách ghép điểm có thể đọc như sau:

```text
Điểm = ưu tiên tác giả đang follow
     + mức quan tâm tác giả
     + độ khớp từ trong caption
     + mức phổ biến của bài
     + độ mới
```

Trong mã hiện tại, tác giả đang follow được cộng 2 điểm; quan tâm tác giả dùng trọng số cấu hình 0,25 với hàm log; điểm từ trong caption được nhân 2. Phổ biến tính từ số like và comment của bài, còn độ mới giảm theo `exp(-tuổi bài / 7)`.

Đây là một bộ xếp hạng lai có luật và trọng số. Nó chưa phải ALS. Phần quan tâm tác giả có thí nghiệm riêng trong backend; kết quả của thí nghiệm đó không đại diện cho toàn bộ live ranker.

### Nội dung caption hiện được hiểu đến đâu

Mã chuyển chữ thường, lấy các chuỗi chữ hoặc số dài ít nhất 3 ký tự và bỏ một số từ tiếng Anh phổ biến. Hệ thống so các từ đó với sở thích tích lũy từ tương tác trước đây.

Vì vậy, `#nhiepanh` có thể đóng góp từ `nhiepanh`, nhưng mã không biết đây là hashtag khác với từ thường. Mã cũng chưa gộp được `#nhiepanh`, `#photography` và cụm “nhiếp ảnh” thành một chủ đề. Đây không phải mô hình hiểu ngữ nghĩa văn bản hoặc hình ảnh.

Một giới hạn nữa: lịch sử sở thích theo bài chỉ được cập nhật từ sự kiện trỏ tới bài còn nằm trong tập ứng viên đã tải. Tương tác với bài ngoài tập tối đa 1.000 bài đó không tạo tín hiệu caption hoặc tác giả qua nhánh này.

## 4 ALS học gợi ý bài viết như thế nào

Mã: [src/recommender.py](src/recommender.py).

ALS hiện dùng **lượt thích** làm dữ liệu huấn luyện. Nó không đọc caption, hashtag, ảnh, video, comment hoặc save.

### Dữ liệu đầu vào

```text
Người dùng    Bài viết    Thời điểm like
An            P1          ...
An            P2          ...
Bình          P1          ...
Bình          P3          ...
```

Nếu An và Bình có lịch sử tương tự, P3 có thể là bài đáng cân nhắc cho An. Thuật toán học mối liên hệ từ nhiều người và nhiều bài, không chỉ so hai người như ví dụ nhỏ này.

### Mô hình lưu gì

Mỗi người và mỗi bài được biểu diễn bằng một dãy số gọi là vector. Điểm dự đoán là tích vô hướng của vector người và vector bài. Điểm cao hơn có nghĩa là mô hình ưu tiên bài đó hơn; điểm không phải xác suất người dùng sẽ thích bài.

Khi train, ALS luân phiên điều chỉnh vector người và vector bài để giảm sai số có trọng số. Với binary like, mã dùng mức tin cậy `c = 1 + alpha × r`, trong đó `r = 1` nếu đã like và bằng 0 nếu chưa quan sát like. Ô chưa có like có trọng số thấp, không được hiểu là bằng chứng chắc chắn người đó ghét bài.

### Quy trình đã chạy

```text
Lượt thích trong 11 feed
        ↓
Đối chiếu bài và tác giả rồi khử trùng cặp người với bài
        ↓
Chia theo thời gian thành train và validation và test
        ↓
Chọn người và lọc độ hoạt động chỉ dựa trên train
        ↓
Huấn luyện rồi lưu vector cùng ánh xạ ID
        ↓
Xếp hạng catalog train và đánh giá trên tương tác về sau
```

Các dòng lặp giữa nhiều feed chỉ giữ một lượt cho mỗi cặp người–bài, với thời điểm sớm nhất. Train dùng dữ liệu cũ; validation giúp đánh giá lựa chọn mô hình; test dùng để đo sau khi chốt phương pháp. Không đưa tương tác test vào học vector.

### Kết quả đã có

Nguồn số liệu: [all_feeds_results.json](all_feeds_results.json).

| Đại lượng | Kết quả |
|---|---:|
| Feed đã gộp | 11 |
| Cặp người và bài hợp lệ duy nhất | 3.102.957 |
| Người trong train sau giới hạn và lọc | 9.427 |
| Bài trong train | 32.721 |
| Lượt thích trong train | 209.050 |
| Số chiều vector | 16 |
| Số vòng train | 10 |

Đây là dữ liệu đã lọc từ các feed, không phải toàn bộ kho Bluesky.

| Kết quả test | ALS | Gợi ý bài phổ biến |
|---|---:|---:|
| Recall tại 10 | 0,071384 | 0,053195 |
| NDCG tại 10 | 0,051890 | 0,052051 |

Recall tại 10 đo tỷ lệ bài mục tiêu tìm được trong top 10. NDCG còn xét vị trí: trúng gần đầu danh sách có giá trị cao hơn trúng cuối danh sách. Các số trên được lấy trung bình theo người đủ điều kiện đánh giá.

ALS tìm lại nhiều mục tiêu hơn trong nhóm này, nhưng NDCG vẫn thấp hơn baseline một chút. Chỉ 553 người với 1.000 tương tác mục tiêu có cả người và bài đã xuất hiện trong train được đánh giá; các mục tiêu đó chiếm khoảng **0,322%** tổng tương tác test. Do đó, chưa thể nói mô hình phục vụ tốt toàn bộ mạng xã hội.

Người hoặc bài chưa có trong train được gọi là cold start. CLI hiện dùng bài phổ biến cho người mới. Bài mới chưa có vector thì chưa được ALS đề xuất; hashtag và nội dung có thể giúp qua một nhánh khác khi được triển khai.

## 5 Gợi ý follow đang hoạt động đến đâu

### Trong website

`suggestedUsers()` trong `../backend/src/api/services/socialService.js` hiện chọn tối đa 10 tài khoản theo thời điểm tạo mới nhất, loại tài khoản bị vô hiệu hóa, chính mình và người đã follow. Đây là danh sách dự phòng đơn giản, chưa cá nhân hóa bằng đồ thị hai bước.

### Trong pipeline Python

Mã: [src/follow_recommender.py](src/follow_recommender.py).

Thuật toán chạy như sau:

1. Đọc cạnh `người theo dõi → người được theo dõi` và lưu trong SQLite.
2. Từ An, tìm những người An đang follow.
3. Tìm các tài khoản mà nhóm đó follow, rồi đếm số đường nối tới từng ứng viên.
4. Loại An và người An đã follow trong đồ thị train.
5. Xếp ứng viên theo số đường nối; nếu chưa đủ K, bổ sung tài khoản phổ biến trong train.

Ví dụ Dũng được cả Bình và Chi follow sẽ có 2 đường nối từ An. Hà chỉ được Bình follow có 1 đường. Dũng được ưu tiên hơn theo luật hiện tại.

Thuật toán này không cần học vector. “Build” là dựng đồ thị và số liệu phục vụ truy vấn, không phải train ALS. Mã đã có kiểm thử luồng dựng graph, gợi ý và đánh giá trên fixture nhỏ; chưa có kết quả chất lượng trên graph Bluesky thật.

File follow nguồn không có timestamp. Vì thế, mã giữ lại một phần cạnh để đo khả năng tìm lại liên kết, không đo dự báo ai sẽ follow ai trong tương lai. Khi tích hợp website, còn cần lọc chặn và quyền truy cập theo dữ liệu hiện hành; CLI chưa có bộ lọc đó.

## 6 Có cần thêm hashtag không

**Không cần thêm để hoàn thành phần ALS hoặc đồ thị follow. Có thể thêm để làm rõ chủ đề và cải thiện nhánh gợi ý nội dung.** Đây là hướng bổ sung phù hợp cho bài mới, nhưng hiệu quả phải được đánh giá bằng dữ liệu.

| Trường hợp | Hashtag giúp gì |
|---|---|
| Bài mới chưa có like | Cung cấp đặc trưng chủ đề trước khi có lịch sử |
| Caption ngắn hoặc chủ yếu là ảnh | Giúp tác giả mô tả chủ đề bài |
| Tìm kiếm và khám phá | Gom các bài cùng hashtag |
| Người hay tương tác một chủ đề | Tạo hồ sơ sở thích theo tag |
| Gợi ý follow | Có thể bổ sung độ gần chủ đề giữa người và tác giả ở phiên bản sau |

Ý tưởng dùng hashtag là một ứng dụng của gợi ý theo đặc trưng nội dung: đối chiếu đặc trưng của bài với lịch sử sở thích. [Tài liệu Google về content based filtering](https://developers.google.com/machine-learning/recommendation/content-based/basics) mô tả nguyên lý này; tài liệu không chứng minh mức cải thiện của hashtag trên website của nhóm.

### Ví dụ khi có hashtag

An thường lưu bài có `#nhiepanh`. Một bài mới của Dũng có cùng hashtag có thể được đưa vào tập ứng viên dù chưa có lượt thích. Sau đó hệ thống vẫn cần xét độ mới, tác giả và quyền xem. Một hashtag trùng không đủ để bảo đảm bài đó phù hợp.

### Cách bổ sung được đề xuất

1. Tách hashtag khi tạo hoặc sửa bài; chuẩn hóa Unicode, chuyển chữ thường, khử tag lặp và quy định độ dài hoặc số lượng hợp lý.
2. Lưu quan hệ bài–tag để tìm kiếm và truy vấn, thay vì mỗi lần phải quét caption. Có thể dùng bảng `Hashtag` và `PostHashtag`; đây là thiết kế đề xuất, chưa phải schema đã có.
3. Cập nhật mức quan tâm tag từ các tương tác thật. Like hoặc save có thể mang trọng số cao hơn view; cần chọn trọng số bằng validation.
4. Bổ sung điểm tag vào nhánh nội dung. Khi ghép với ALS, chuẩn hóa thang điểm hoặc dùng quy tắc kết hợp đã kiểm chứng; không cộng trực tiếp hai thang điểm tùy ý.
5. So sánh phiên bản có và không có tag, đặc biệt trên bài mới. Kiểm tra tag lặp, khác kiểu chữ, tiếng Việt, sửa/xóa bài và bài riêng tư.

Không bắt buộc người đăng phải nhập tag. Hạn chế việc một bài có nhiều tag tự nhiên được cộng nhiều điểm hơn. Không coi `#ai` trong caption hiện đã được nhận diện đúng: bộ tách từ hiện chỉ nhận token dài từ 3 ký tự nên có thể bỏ tag ngắn.

## 7 Các bước tiếp theo để thành chức năng hoàn chỉnh

| Thứ tự | Việc làm | Điều kiện hoàn thành |
|---|---|---|
| 1 | Kết nối gợi ý follow với bảng Follow của website | Sidebar dùng quan hệ thật, loại đúng người đã follow, chặn và tài khoản không hợp lệ |
| 2 | Kiểm tra lịch sử tương tác | Ghi đúng loại hành vi, thời điểm, bỏ like/save và không đếm lặp sai |
| 3 | Train ALS bằng dữ liệu website | Ánh xạ đúng User/Post của website, lưu phiên bản mô hình và có dự phòng |
| 4 | Bổ sung hashtag nếu nhóm chọn | Tạo/sửa bài, tìm kiếm và nhánh nội dung dùng tag nhất quán |
| 5 | Đánh giá toàn luồng | Có baseline, chỉ số ranking, coverage, tình huống cold start và kiểm tra quyền |

ID Bluesky và ID website là hai hệ riêng. Không lấy vector của một người Bluesky rồi gán cho tài khoản website chỉ vì số ID giống nhau. Thí nghiệm Bluesky giúp xây và đánh giá phương pháp; để cá nhân hóa ứng dụng cần hành vi của chính ứng dụng hoặc phương pháp hỗ trợ người/bài mới.

Kho bài 19,5 GB chủ yếu mở rộng nguồn nội dung. Nó không tự cung cấp đầy đủ lịch sử từng người thích từng bài cho toàn bộ kho, cũng không tự kết nối vào website.

## 8 Nên đọc mã theo thứ tự nào

| Tệp | Nội dung cần xem |
|---|---|
| `../backend/src/api/services/recommendationService.js` | `getRecommended`, `rank`, `terms`: website đang xếp bài ra sao |
| `../backend/src/api/services/socialService.js` | `suggestedUsers`: website đang chọn tài khoản ra sao |
| [src/recommender.py](src/recommender.py) | `prepare`, `train`, `als_update`, `evaluate`, `recommend`: thí nghiệm học máy |
| [src/follow_recommender.py](src/follow_recommender.py) | `build`, `rank`, `split_edge`: đồ thị follow và đánh giá |
| [RUN_EXPANDED.md](RUN_EXPANDED.md) | Lệnh chạy lại và vị trí kết quả |
| [all_feeds_results.json](all_feeds_results.json) | Số liệu gốc của thí nghiệm 11 feed |

Sau khi đọc, cần phân biệt được ba việc: **xếp hạng đang chạy trên website**, **mô hình học từ Bluesky**, và **bước tích hợp còn phải làm**. Hashtag thuộc phần mở rộng đặc trưng nội dung; nó không phải điều kiện bắt buộc để hai thuật toán cơ sở chạy được.
