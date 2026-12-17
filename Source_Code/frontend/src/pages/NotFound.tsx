import { isRouteErrorResponse, Link, useRouteError } from "react-router-dom";

// 3.6: an unknown address or a failed page is reported plainly, with a way back, instead of the router's
// developer error screen.
export default function NotFound() {
    const error = useRouteError();
    const missing = !error || (isRouteErrorResponse(error) && error.status === 404);
    return (
        <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-dark p-6 text-center text-foreground">
            <h1 className="text-2xl font-semibold">{missing ? "Page not found" : "Something went wrong"}</h1>
            <p className="max-w-md text-sm text-textSecondGray">
                {missing
                    ? "This link does not exist or the content is no longer available."
                    : "This page could not be shown. Reload it or go back home."}
            </p>
            <Link to="/" className="rounded-lg bg-lightDark px-4 py-2 text-sm font-semibold">Back to home</Link>
        </main>
    );
}
