# Zocial frontend

React 18, TypeScript and Vite. `npm run dev` starts the app, `npm test` runs the Vitest suite and `npm run build` type-checks and builds.

## Source layout

`src/features` holds one folder per frontend module of the report (table 3.14, "Danh sách module frontend"). Each folder keeps the screens, components, styles and tests of that module together.

| Folder | Module in the report | Main parts |
|---|---|---|
| `features/auth` | Xác thực và phiên đăng nhập | `Login/` (user and admin sign-in, admin setup), `Signup/`, `PasswordRecovery`, `AuthInitializer`, `RequireAuth`, `AuthLayout`, `LoginPromptModal` |
| `features/profile` | Hồ sơ cá nhân | `Profile/` (profile page, post grid, edit profile), `ProfileEditor`, `Settings` |
| `features/relationships` | Quan hệ xã hội | `RelationshipManager`, `RelationGroupForm`, `RelationshipListModal`, `Workspace` (relationship groups) |
| `features/search` | Tìm kiếm và gợi ý tài khoản | `Search/`, `Discover`, `ExploreGrid`, `SuggestedAccounts/` |
| `features/feed` | Bảng tin | `Home/` (feed and posts list), `PostCard/`, `ExpandableCaption` |
| `features/content` | Quản lý nội dung | `CreatePost/` (composer, media picker, audience), `PostManagement`, `PostDetailModal/`, `PostPage` |
| `features/interactions` | Tương tác bài viết | `PostActions`, `CommentComposer`, `SharePostDialog` |
| `features/story-reels` | Story và reels | `StoryViewer/`, `StoryList/`, `ReelsFeed`, `ReelCommentsPanel` |
| `features/messages` | Tin nhắn | `Message/` (conversation list, chat box), `MessageInboxProvider` |
| `features/notifications` | Thông báo và trực tuyến | `Notifications/` |
| `features/statistics` | Thống kê | `CreatorAnalytics` (the system statistics are in `AdminDashboard`) |
| `features/moderation` | Báo cáo và quản trị | `ReportPostDialog`, `AdminDashboard` (reports, content moderation, accounts, activity log, statistics) |

Shared code outside the modules:

- `layout/`: the application shell, i.e. `RootLayout`, `SideBar`, `AppChrome` and `NotFound`.
- `shared/`: building blocks used by several modules, i.e. `UI/` (buttons, inputs, cards, icons, media swiper), `Theme/` and `UnsavedChanges/`.
- `services/`: API calls. `hooks/` and `lib/` hold the Redux store and hooks. `models/` holds TypeScript types. `socket/` holds the Socket.IO client and `utils/` small helpers.
