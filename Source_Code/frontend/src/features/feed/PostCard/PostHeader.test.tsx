import '@testing-library/jest-dom';
import { render, screen, cleanup } from '@testing-library/react';
import { describe, it, expect, afterEach, vi } from 'vitest';
import PostHeader from './PostHeader';

vi.mock('../../../hooks/useRedirect', () => ({ default: () => ({ gotoProfilePage: vi.fn() }) }));
afterEach(cleanup);

// 3.6.5: each post in the feed shows its author, time and who may see it.
describe('PostHeader', () => {
    it('labels a public post', () => {
        render(<PostHeader userId="u" avatar={null} username="owner" time={new Date()} visibility="public" />);
        expect(screen.getByLabelText('Public')).toHaveTextContent('Public');
    });

    it('labels a post limited to a group', () => {
        render(<PostHeader userId="u" avatar={null} username="owner" time={new Date()} visibility="group" />);
        expect(screen.getByLabelText('Only the group can see this')).toHaveTextContent('Group');
    });

    it('names the group for the author', () => {
        render(<PostHeader userId="u" avatar={null} username="owner" time={new Date()} visibility="group" groupName="Close friends" />);
        expect(screen.getByLabelText('Only Close friends can see this')).toHaveTextContent('Group: Close friends');
    });

    it('labels an older followers-only post', () => {
        render(<PostHeader userId="u" avatar={null} username="owner" time={new Date()} visibility="followers" />);
        expect(screen.getByLabelText('Only followers can see this')).toHaveTextContent('Followers');
    });
});
