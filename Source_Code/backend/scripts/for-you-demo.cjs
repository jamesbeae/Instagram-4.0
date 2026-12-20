// Synthetic fixtures only for deploy/compose.for-you-demo.yml.
const { Client } = require('pg');
const { hashPassword } = require('../src/api/helpers/authHelper');

const topics = [
    ['bien', 'Biển', ['Biển xanh và hoàng hôn trên đảo', 'Chụp sóng biển lúc bình minh', 'Tàu cá trở về từ khơi xa', 'Đi dọc bãi cát lúc chiều muộn']],
    ['bep', 'Bếp', ['Cách nấu phở bò cuối tuần', 'Món bánh mì nóng vừa ra lò', 'Bữa cơm gia đình ngày mưa', 'Bánh ngọt và trà chiều']],
    ['code', 'Lập trình', ['Tối ưu truy vấn PostgreSQL', 'TypeScript và React cho người mới', 'Viết kiểm thử API với Node.js', 'Huấn luyện mô hình gợi ý bằng Python']],
];

async function main() {
    const url = new URL(process.env.DATABASE_URL);
    if (url.hostname !== 'db' || url.pathname !== '/for_you_demo' || url.username !== 'demo' ||
        !process.env.DEMO_LOGIN_PASSWORD || process.env.NODE_ENV === 'production') {
        throw Error('This script is restricted to the isolated local demo');
    }
    const db = new Client({ connectionString: url.href });
    await db.connect();
    try {
        await db.query('BEGIN');
        if ((await db.query('SELECT 1 FROM users LIMIT 1')).rowCount) {
            await db.query('ROLLBACK');
            console.log('Keeping existing demo accounts and likes.');
            return;
        }
        const password = await hashPassword(process.env.DEMO_LOGIN_PASSWORD);
        async function account(name, title) {
            const { rows } = await db.query(
                'INSERT INTO users(username,email,full_name,password_hash,created_at,updated_at) VALUES ($1,$2,$3,$4,now(),now()) RETURNING user_id',
                [name, name + '@example.com', title, password]);
            return rows[0].user_id;
        }
        await account('demo_moi', 'Tài khoản mới');
        for (const [key, title, captions] of topics) {
            const owner = await account('tac_gia_' + key, 'Góc ' + title);
            const fans = [];
            for (let i = 0; i < 4; i++) {
                fans.push(await account('demo_' + key + (i || ''), title + ' ' + (i + 1)));
            }
            for (let i = 0; i < 12; i++) {
                const { rows } = await db.query(
                    "INSERT INTO content(author_id,text,published_at,updated_at) VALUES ($1,$2,now()-$3::int * interval '1 minute',now()) RETURNING content_id",
                    [owner, captions[i % captions.length] + ' · ' + (i + 1), 120 - i]);
                const post = rows[0].content_id;
                for (const [index, user] of fans.entries()) {
                    if (index === 0 ? i >= 4 : (i + index) % 3 === 0) continue;
                    await db.query('INSERT INTO content_likes(user_id,content_id) VALUES ($1,$2)', [user, post]);
                    await db.query("INSERT INTO behavior_events(actor_id,content_id,event_type,source) VALUES ($1,$2,'LIKE','FOR_YOU')", [user, post]);
                }
            }
        }
        await db.query('COMMIT');
        console.log('Created synthetic data for the isolated For you demo.');
    } finally {
        await db.end();
    }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
