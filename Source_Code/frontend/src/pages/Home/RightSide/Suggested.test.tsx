import '@testing-library/jest-dom';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Suggested from './Suggested';

const { getSuggestedUsersMock, mockHttp } = vi.hoisted(() => ({ getSuggestedUsersMock: vi.fn(), mockHttp: {} }));

vi.mock('../../../services/userService', () => ({
    getSuggestedUsers: getSuggestedUsersMock,
    createFollow: vi.fn(),
    deleteFollow: vi.fn(),
}));
vi.mock('../../../hooks/usePrivateHttp', () => ({ default: () => mockHttp }));
vi.mock('../../../components/UI/UserTagBar', () => ({ default: ({ username, fullName }: { username?: string; fullName?: string }) => <div>{username || fullName}</div> }));

beforeEach(() => {
    vi.resetAllMocks();
});
afterEach(cleanup);

describe('suggested users loading states', () => {
    it('shows an empty state only after a successful empty response', async () => {
        getSuggestedUsersMock.mockResolvedValue({ data: { users: [] } });

        render(<Suggested />);

        expect(await screen.findByText('No suggested users')).toBeInTheDocument();
        expect(screen.queryByRole('alert')).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
    });

    it('shows a load error separately and retries successfully', async () => {
        getSuggestedUsersMock
            .mockRejectedValueOnce(new Error('offline'))
            .mockResolvedValueOnce({ data: { users: [] } });

        render(<Suggested />);

        expect(await screen.findByRole('alert')).toHaveTextContent('Unable to load suggestions.');
        expect(screen.queryByText('No suggested users')).not.toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

        expect(await screen.findByText('No suggested users')).toBeInTheDocument();
        await waitFor(() => expect(getSuggestedUsersMock).toHaveBeenCalledTimes(2));
        expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    it('opens a searchable suggestions dialog with a clear empty state', async () => {
        getSuggestedUsersMock.mockResolvedValue({ data: { users: [
            { _id: '1', username: 'alice', fullName: 'Alice Nguyen' },
            { _id: '2', username: 'bob', fullName: 'Bob Tran' },
        ] } });
        render(<Suggested />);
        fireEvent.click(await screen.findByRole('button', { name: 'See all' }));
        const dialog = screen.getByRole('dialog', { name: 'Suggested for you' });
        expect(dialog).toBeVisible();
        const search = screen.getByRole('searchbox', { name: 'Search suggested accounts' });
        fireEvent.change(search, { target: { value: 'alice' } });
        expect(within(dialog).getByText('alice')).toBeVisible();
        expect(within(dialog).queryByText('bob')).not.toBeInTheDocument();
        fireEvent.change(search, { target: { value: 'missing' } });
        expect(screen.getByText('No accounts match your search.')).toBeVisible();
        fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
        expect(within(dialog).getByText('bob')).toBeVisible();
    });
});
