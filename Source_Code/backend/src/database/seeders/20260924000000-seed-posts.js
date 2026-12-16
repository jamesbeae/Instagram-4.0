const bcrypt = require("bcryptjs");
const { Op, QueryTypes } = require("sequelize");

const DEMO_PASSWORD = "12345678";
const DEMO_USERS = [
    {
        id: "11111111-1111-4111-8111-111111111111",
        username: "owner",
        email: "owner@example.com",
        full_name: "Chủ bài mẫu",
        bio: "Tài khoản mẫu dùng để kiểm thử API bài viết",
        avatar: "https://i.pravatar.cc/150?img=12",
    },
    {
        id: "22222222-2222-4222-8222-222222222222",
        username: "viewer",
        email: "viewer@example.com",
        full_name: "Người xem mẫu",
        bio: "Tài khoản mẫu dùng để kiểm tra quyền sở hữu bài viết",
        avatar: "https://i.pravatar.cc/150?img=32",
    },
];

const DEMO_POST_IDS = [
    "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1",
    "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2",
    "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3",
];

module.exports = {
    async up(queryInterface) {
        // Databases created before users.role existed still reference the roles table.
        const userColumns = await queryInterface.describeTable("users");
        let roleColumns = { role: "USER" };
        if (!userColumns.role) {
            const [userRole] = await queryInterface.sequelize.query(
                "SELECT id FROM roles WHERE name = 'user' LIMIT 1",
                { type: QueryTypes.SELECT }
            );
            if (!userRole) throw new Error("User role is missing. Run the migrations first.");
            roleColumns = { role_id: userRole.id };
        }
        // users.id and users.avatar became user_id and avatar_url in migration 20261217000000.
        const userKey = userColumns.user_id ? "user_id" : "id";
        const avatarKey = userColumns.avatar_url ? "avatar_url" : "avatar";
        // The table was named posts before migration 20261215000003.
        const contentTable = await queryInterface.tableExists("content") ? "content" : "posts";
        // Migration 20261217000100 renamed id, user_id, content and created_at of content.
        const postColumns = await queryInterface.describeTable(contentTable);
        const renamed = Boolean(postColumns.content_id);
        const contentKey = renamed ? "content_id" : "id";
        const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);
        const now = new Date();
        const transaction = await queryInterface.sequelize.transaction();

        try {
            await queryInterface.bulkDelete(
                contentTable,
                { [contentKey]: { [Op.in]: DEMO_POST_IDS } },
                { transaction }
            );
            await queryInterface.bulkDelete(
                "users",
                {
                    [Op.or]: [
                        { [userKey]: { [Op.in]: DEMO_USERS.map((user) => user.id) } },
                        {
                            username: {
                                [Op.in]: DEMO_USERS.map(
                                    (user) => user.username
                                ),
                            },
                        },
                        {
                            email: {
                                [Op.in]: DEMO_USERS.map((user) => user.email),
                            },
                        },
                    ],
                },
                { transaction }
            );

            await queryInterface.bulkInsert(
                "users",
                DEMO_USERS.map(({ id, avatar, ...user }) => ({
                    ...user,
                    [userKey]: id,
                    [avatarKey]: avatar,
                    password_hash: passwordHash,
                    ...roleColumns,
                    created_at: now,
                    updated_at: now,
                })),
                { transaction }
            );

            const demoPosts = [
                {
                    id: DEMO_POST_IDS[0],
                    user_id: DEMO_USERS[0].id,
                    content: "Một buổi sáng bình yên trong dữ liệu mẫu.",
                    url: "https://images.unsplash.com/photo-1500530855697-b586d89ba3ee",
                    created_at: new Date(now.getTime() - 120000),
                },
                {
                    id: DEMO_POST_IDS[1],
                    user_id: DEMO_USERS[1].id,
                    content: "Bài viết mẫu thứ hai dùng để kiểm tra phân trang.",
                    url: "https://images.unsplash.com/photo-1441974231531-c6227db76b6e",
                    created_at: new Date(now.getTime() - 60000),
                },
                {
                    id: DEMO_POST_IDS[2],
                    user_id: DEMO_USERS[0].id,
                    content: "Bài viết mẫu mới nhất sẽ xuất hiện đầu tiên.",
                    url: "https://images.unsplash.com/photo-1470770841072-f978cf4d019e",
                    created_at: now,
                },
            ];
            // Before 20261209000005 the image URL lived in posts.media_url; afterwards in media_attachments.
            await queryInterface.bulkInsert(
                contentTable,
                demoPosts.map(({ url, id, user_id, content, created_at }) => ({
                    [contentKey]: id,
                    [renamed ? "author_id" : "user_id"]: user_id,
                    [renamed ? "text" : "content"]: content,
                    [renamed ? "published_at" : "created_at"]: created_at,
                    ...(postColumns.media_url ? { media_url: url } : {}),
                    updated_at: created_at,
                })),
                { transaction }
            );
            if (!postColumns.media_url) {
                // Migration 20261217000500 renamed media_attachments.post_id to content_id.
                const mediaKey = (await queryInterface.describeTable("media_attachments")).content_id ? "content_id" : "post_id";
                await queryInterface.bulkInsert(
                    "media_attachments",
                    demoPosts.map(post => ({ [mediaKey]: post.id, url: post.url, media_type: "PHOTO", sort_order: 0 })),
                    { transaction }
                );
            }

            await transaction.commit();
        } catch (error) {
            await transaction.rollback();
            throw error;
        }
    },

    async down(queryInterface) {
        const userKey = (await queryInterface.describeTable("users")).user_id ? "user_id" : "id";
        const contentKey = (await queryInterface.describeTable("content")).content_id ? "content_id" : "id";
        const transaction = await queryInterface.sequelize.transaction();
        try {
            await queryInterface.bulkDelete(
                "content",
                { [contentKey]: { [Op.in]: DEMO_POST_IDS } },
                { transaction }
            );
            await queryInterface.bulkDelete(
                "users",
                { [userKey]: { [Op.in]: DEMO_USERS.map((user) => user.id) } },
                { transaction }
            );
            await transaction.commit();
        } catch (error) {
            await transaction.rollback();
            throw error;
        }
    },
};
