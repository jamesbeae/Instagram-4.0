import '@testing-library/jest-dom';
import { render, screen, cleanup } from '@testing-library/react';
import { describe, it, expect, afterEach } from 'vitest';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import NotFound from './NotFound';

afterEach(cleanup);

// 3.6: unknown addresses and page errors get a plain message with a way home.
describe('NotFound', () => {
    it('shows a page-not-found screen for an unknown address', () => {
        const router = createMemoryRouter([{ path: '/', element: <p>Home</p> }, { path: '*', element: <NotFound /> }], { initialEntries: ['/register'] });
        render(<RouterProvider router={router} />);
        expect(screen.getByRole('heading', { name: 'Không tìm thấy trang' })).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'Về trang chủ' })).toHaveAttribute('href', '/');
    });

    it('shows a general error when a page fails', () => {
        const Broken = () => { throw new Error('boom'); };
        const router = createMemoryRouter([{ path: '/', element: <Broken />, errorElement: <NotFound /> }]);
        render(<RouterProvider router={router} />);
        expect(screen.getByRole('heading', { name: 'Đã có lỗi xảy ra' })).toBeInTheDocument();
    });
});
