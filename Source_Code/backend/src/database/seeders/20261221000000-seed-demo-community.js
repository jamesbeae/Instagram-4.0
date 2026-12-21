// Demo community for presentations: 16 accounts with Vietnamese names, about 50 posts over the last
// month, follows, likes and comments. Likes are also written to behavior_events so For you has a
// history to rank from. Every value is made up; emails use the reserved example.com domain.
//
// The accounts need a password, which is never stored in the repository:
//   SEED_DEMO_PASSWORD=<password> npm run db:seed
// Without SEED_DEMO_PASSWORD the seeder does nothing. Running it again replaces the demo data.
const { createHash } = require("node:crypto");
const bcrypt = require("bcryptjs");

// A stable UUID per key, so reruns and `down` find the same rows.
const uuid = key => {
    const hex = createHash("sha1").update("zocial-demo:" + key).digest("hex");
    return [hex.slice(0, 8), hex.slice(8, 12), "5" + hex.slice(13, 16),
        ((parseInt(hex[16], 16) & 3) | 8).toString(16) + hex.slice(17, 20), hex.slice(20, 32)].join("-");
};

// [username, full name, bio, pravatar image number, interests]
const PEOPLE = [
    ["minhanh.nguyen", "Nguyễn Minh Anh", "Sinh viên năm cuối · thích chụp ảnh phố", 47, ["travel", "food"]],
    ["hoang.tuan.dev", "Hoàng Anh Tuấn", "Backend dev ở Hà Nội. Cà phê đen không đường.", 12, ["tech", "sport"]],
    ["thuytrang.le", "Lê Thùy Trang", "Đà Nẵng 🌊 | yoga & biển", 44, ["travel", "sport"]],
    ["quanghuy.pham", "Phạm Quang Huy", "Chạy bộ mỗi sáng, đọc sách mỗi tối", 15, ["sport", "books"]],
    ["ngoclan.tran", "Trần Ngọc Lan", "Nấu ăn là cách mình thư giãn", 45, ["food", "books"]],
    ["ducmanh.vu", "Vũ Đức Mạnh", "Frontend · React · thỉnh thoảng vẽ", 13, ["tech", "music"]],
    ["khanhlinh.do", "Đỗ Khánh Linh", "Hà Nội mùa thu là nhất", 49, ["travel", "books"]],
    ["baolong.bui", "Bùi Bảo Long", "Guitar, phim cũ và những chuyến đi xa", 33, ["music", "travel"]],
    ["phuongthao.ngo", "Ngô Phương Thảo", "Data analyst · mê trà sữa", 48, ["tech", "food"]],
    ["thanhdat.dang", "Đặng Thành Đạt", "Đá bóng cuối tuần với hội bạn", 52, ["sport", "music"]],
    ["mylinh.huynh", "Huỳnh Mỹ Linh", "Sài Gòn · bánh ngọt · mèo", 41, ["food", "music"]],
    ["giabao.phan", "Phan Gia Bảo", "Học ML, đang làm đồ án tốt nghiệp", 59, ["tech", "books"]],
    ["hathu.vo", "Võ Hà Thu", "Đi để trở về", 23, ["travel", "food"]],
    ["vietanh.dinh", "Đinh Việt Anh", "Cầu lông 🏸 và podcast", 60, ["sport", "tech"]],
    ["kimngan.truong", "Trương Kim Ngân", "Mọt sách chính hiệu", 26, ["books", "music"]],
    ["tienphat.ly", "Lý Tiến Phát", "Nhiếp ảnh phong cảnh · Đà Lạt", 68, ["travel", "music"]],
];

// [topic, text, picsum seed or null for a text-only post]
const POSTS = [
    ["travel", "Bình minh trên đồi chè Mộc Châu, lạnh nhưng đáng 🌄", "mocchau"],
    ["travel", "Hội An về đêm, đèn lồng khắp phố. Lần thứ ba quay lại vẫn thích.", "hoian"],
    ["travel", "Cuối tuần trốn lên Đà Lạt, sương mù cả buổi sáng.", "dalat"],
    ["travel", "Biển Mỹ Khê chiều nay sóng to, ngồi nghe gió thôi cũng vui.", "mykhe"],
    ["travel", "Đèo Mã Pì Lèng, đứng trên này mới thấy mình nhỏ bé.", "mapileng"],
    ["travel", "Ai có lịch trình Phú Quốc 3 ngày 2 đêm cho mình xin với!", null],
    ["travel", "Hồ Gươm sáng chủ nhật, phố đi bộ đông vui.", "hoguom"],
    ["travel", "Ruộng bậc thang Mù Cang Chải mùa lúa chín 🌾", "mucangchai"],
    ["travel", "Chuyến tàu đêm Hà Nội – Lào Cai, ngủ một giấc là tới Sa Pa.", "sapa"],
    ["travel", "Cà Mau, điểm cực Nam. Đi đủ ba miền rồi nhé.", "camau"],
    ["food", "Phở bò sáng thứ bảy, nước dùng hầm từ tối qua 🍜", "phobo"],
    ["food", "Lần đầu tự làm bánh flan, hơi rỗ mặt nhưng ngon.", "banhflan"],
    ["food", "Bún chả Hàng Mành vẫn là chân ái.", "buncha"],
    ["food", "Công thức cá kho tộ của mẹ: nước màu thắng kỹ, kho lửa nhỏ 2 tiếng.", null],
    ["food", "Trà sữa ít đường 30% là chuẩn nhất, ai đồng ý?", null],
    ["food", "Bánh mì Hội An, giòn rụm, pate đậm.", "banhmi"],
    ["food", "Lẩu nấm ngày mưa với cả nhà.", "launam"],
    ["food", "Cà phê muối Huế, vị lạ mà cuốn ☕", "caphemuoi"],
    ["food", "Hôm nay thử nướng bánh mì hoa cúc, thơm cả bếp.", "hoacuc"],
    ["tech", "Vừa chuyển project sang TypeScript strict mode, sửa 200 lỗi mà thấy yên tâm hẳn.", null],
    ["tech", "Mẹo PostgreSQL: index theo (published_at DESC, id DESC) giúp phân trang feed nhanh hơn nhiều.", null],
    ["tech", "Setup góc làm việc mới, màn hình dọc để đọc code 😄", "desk"],
    ["tech", "Socket.IO + JWT: nhớ ngắt kết nối khi token hết hạn nhé mọi người.", null],
    ["tech", "Đang thử multilingual-e5 cho bài toán gợi ý tiếng Việt, kết quả khá ổn.", null],
    ["tech", "React Query hay Redux Toolkit Query? Team mình đang tranh luận.", null],
    ["tech", "Hackathon 24h xong rồi, team về nhì 🎉", "hackathon"],
    ["tech", "Viết test trước rồi mới code, thử một tuần thấy bug giảm rõ.", null],
    ["tech", "Bàn phím cơ mới, switch nâu gõ êm tay.", "keyboard"],
    ["sport", "Chạy 10km quanh hồ Tây sáng nay, pace 5:40 🏃", "hotay"],
    ["sport", "Đá bóng cuối tuần, thua 3-2 nhưng vui.", "football"],
    ["sport", "Buổi yoga trên bãi biển lúc 5h sáng.", "yoga"],
    ["sport", "Cầu lông đôi nam tối thứ tư, ai rảnh vào đội mình không?", null],
    ["sport", "Hoàn thành half marathon đầu tiên! 21km 🥇", "marathon"],
    ["sport", "Leo núi Bà Đen, mỏi chân nhưng view đỉnh.", "baden"],
    ["sport", "Đạp xe vòng quanh hồ Trúc Bạch buổi tối.", "bicycle"],
    ["music", "Tối nay tập xong bài Diễm Xưa trên guitar 🎸", "guitar"],
    ["music", "Playlist nhạc Trịnh cho ngày mưa, ai cần mình gửi.", null],
    ["music", "Đi concert ở Mỹ Đình, cháy hết mình!", "concert"],
    ["music", "Vinyl đầu tiên trong bộ sưu tập.", "vinyl"],
    ["music", "Ai biết chỗ học piano cho người lớn ở Cầu Giấy không?", null],
    ["music", "Acoustic night ở quán cà phê nhỏ trên phố cổ.", "acoustic"],
    ["books", "Đọc xong \"Nhà giả kim\" lần thứ hai, vẫn thấm.", "books1"],
    ["books", "Góc đọc sách mới ở ban công, thêm chậu cây là đủ.", "reading"],
    ["books", "Thử thách 30 cuốn sách trong năm, đang ở cuốn 24.", null],
    ["books", "Hiệu sách cũ ở phố Đinh Lễ, lục được mấy cuốn hay.", "bookstore"],
    ["books", "Ai có gợi ý sách về thiết kế hệ thống không? Mình đang ôn phỏng vấn.", null],
    ["books", "Cà phê sáng và vài trang sách trước giờ làm.", "coffeebook"],
    ["books", "Review nhanh \"Đắc nhân tâm\": cũ nhưng chưa bao giờ lỗi thời.", null],
];

const COMMENTS = [
    "Đẹp quá! 😍", "Lưu lại để đi thử", "Cho mình xin địa chỉ với", "Nhìn thèm ghê",
    "Chuẩn luôn 👍", "Hôm nào rủ mình với nhé", "Hay quá, cảm ơn bạn chia sẻ", "Ảnh chụp bằng máy gì vậy?",
    "Đồng ý 100%", "Tuyệt vời!", "Mình cũng đang định thử", "Ghen tị quá đi",
];

// Small deterministic generator so every run produces the same data.
function random(seed) {
    let state = seed;
    return () => { state = (state * 1103515245 + 12345) % 2147483648; return state / 2147483648; };
}

const USER_IDS = PEOPLE.map(([username]) => uuid("user:" + username));

module.exports = {
    async up(queryInterface) {
        const password = process.env.SEED_DEMO_PASSWORD;
        if (!password) {
            console.log("Skipping the demo community: set SEED_DEMO_PASSWORD to create it.");
            return;
        }
        const next = random(2026);
        const now = Date.now();
        const day = 24 * 60 * 60 * 1000;
        const hash = await bcrypt.hash(password, 12);

        const users = PEOPLE.map(([username, fullName, bio, avatar], index) => {
            const createdAt = new Date(now - (60 - index) * day);
            return {
                user_id: USER_IDS[index], username, email: username + "@example.com", full_name: fullName, bio,
                avatar_url: "https://i.pravatar.cc/300?img=" + avatar, password_hash: hash, role: "USER",
                status: "active", created_at: createdAt, updated_at: createdAt,
            };
        });

        // Each post goes to someone who likes its topic. Topics are mixed over the last 30 days.
        const slots = POSTS.map((_, index) => index);
        for (let i = slots.length - 1; i > 0; i--) {
            const j = Math.floor(next() * (i + 1));
            [slots[i], slots[j]] = [slots[j], slots[i]];
        }
        const posts = POSTS.map(([topic, text, photo], index) => {
            const authors = PEOPLE.map((person, i) => [person, i]).filter(([person]) => person[4].includes(topic));
            const [, author] = authors[index % authors.length];
            const publishedAt = new Date(now - Math.floor((30 - (slots[index] * 30) / POSTS.length) * day + next() * day / 2));
            return { content_id: uuid("post:" + index), author_id: USER_IDS[author], text, photo, topic,
                published_at: publishedAt, updated_at: publishedAt };
        });

        const follows = [];
        USER_IDS.forEach((follower, i) => {
            USER_IDS.forEach((followed, j) => {
                const shared = PEOPLE[i][4].some(topic => PEOPLE[j][4].includes(topic));
                if (i !== j && next() < (shared ? 0.7 : 0.2)) {
                    const at = new Date(now - 40 * day + next() * 10 * day);
                    follows.push({ follower_id: follower, followed_user_id: followed, followed_at: at, updated_at: at });
                }
            });
        });

        const likes = [];
        const comments = [];
        const events = [];
        posts.forEach(post => {
            USER_IDS.forEach((userId, i) => {
                if (userId === post.author_id) return;
                const interested = PEOPLE[i][4].includes(post.topic);
                const at = new Date(Math.min(now, post.published_at.getTime() + next() * 3 * day));
                if (next() < (interested ? 0.75 : 0.12)) {
                    likes.push({ user_id: userId, content_id: post.content_id, liked_at: at });
                    events.push({ actor_id: userId, content_id: post.content_id, event_type: "LIKE", source: "FOR_YOU", occurred_at: at, updated_at: at });
                }
                if (interested && next() < 0.2) {
                    comments.push({ user_id: userId, content_id: post.content_id, text: COMMENTS[Math.floor(next() * COMMENTS.length)], created_at: at, updated_at: at });
                    events.push({ actor_id: userId, content_id: post.content_id, event_type: "COMMENT", source: "FOR_YOU", occurred_at: at, updated_at: at });
                }
            });
        });

        const transaction = await queryInterface.sequelize.transaction();
        try {
            await removeDemo(queryInterface, transaction);
            await queryInterface.bulkInsert("users", users, { transaction });
            await queryInterface.bulkInsert("content", posts.map(({ photo, topic, ...post }) => post), { transaction });
            const media = posts.filter(post => post.photo).map(post => ({
                content_id: post.content_id, url: "https://picsum.photos/seed/" + post.photo + "/1080/1080",
                media_type: "PHOTO", sort_order: 0,
            }));
            await queryInterface.bulkInsert("media_attachments", media, { transaction });
            await queryInterface.bulkInsert("follows", follows, { transaction });
            await queryInterface.bulkInsert("content_likes", likes, { transaction });
            if (comments.length) await queryInterface.bulkInsert("comments", comments, { transaction });
            await queryInterface.bulkInsert("behavior_events", events, { transaction });
            await transaction.commit();
            console.log(`Demo community: ${users.length} accounts, ${posts.length} posts, ${follows.length} follows, ${likes.length} likes, ${comments.length} comments.`);
        } catch (error) {
            await transaction.rollback();
            throw error;
        }
    },

    async down(queryInterface) {
        const transaction = await queryInterface.sequelize.transaction();
        try {
            await removeDemo(queryInterface, transaction);
            await transaction.commit();
        } catch (error) {
            await transaction.rollback();
            throw error;
        }
    },
};

// Deleting the accounts cascades to their posts, likes, comments, follows and behaviour events.
async function removeDemo(queryInterface, transaction) {
    await queryInterface.sequelize.query(
        "DELETE FROM users WHERE user_id IN (:ids) OR lower(username) IN (:names) OR lower(email) IN (:emails)",
        { replacements: { ids: USER_IDS, names: PEOPLE.map(([u]) => u), emails: PEOPLE.map(([u]) => u + "@example.com") }, transaction },
    );
}
