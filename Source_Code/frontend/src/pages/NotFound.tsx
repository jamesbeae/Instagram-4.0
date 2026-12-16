import { isRouteErrorResponse, Link, useRouteError } from "react-router-dom";

// 3.6: an unknown address or a failed page is reported plainly, with a way back, instead of the router's
// developer error screen.
export default function NotFound() {
    const error = useRouteError();
    const missing = !error || (isRouteErrorResponse(error) && error.status === 404);
    return (
        <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-dark p-6 text-center text-foreground">
            <h1 className="text-2xl font-semibold">{missing ? "Không tìm thấy trang" : "Đã có lỗi xảy ra"}</h1>
            <p className="max-w-md text-sm text-textSecondGray">
                {missing
                    ? "Đường dẫn này không tồn tại hoặc nội dung không còn khả dụng."
                    : "Không thể hiển thị trang này. Hãy tải lại hoặc quay về trang chủ."}
            </p>
            <Link to="/" className="rounded-lg bg-lightDark px-4 py-2 text-sm font-semibold">Về trang chủ</Link>
        </main>
    );
}
