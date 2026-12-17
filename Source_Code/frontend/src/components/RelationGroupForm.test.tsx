import '@testing-library/jest-dom';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { vi, describe, it, expect, afterEach } from 'vitest';
import RelationGroupForm from './RelationGroupForm';

const following = [{ _id: 'a', username: 'alice' }, { _id: 'b', username: 'bob' }];
afterEach(cleanup);

// UC-17 / 3.6.10: one form creates or edits a relation list with its name and members.
describe('RelationGroupForm', () => {
    it('creates a list with a name and at least one followed account', async () => {
        const onSave = vi.fn().mockResolvedValue(true);
        render(<RelationGroupForm following={following} busy={false} onSave={onSave} onCancel={() => {}} />);
        fireEvent.change(screen.getByLabelText('Group name'), { target: { value: 'Close friends' } });
        fireEvent.click(screen.getByRole('button', { name: 'Create group' }));
        expect(await screen.findByRole('alert')).toHaveTextContent('Choose at least one member.');
        expect(onSave).not.toHaveBeenCalled();
        fireEvent.click(screen.getByLabelText('bob'));
        fireEvent.click(screen.getByRole('button', { name: 'Create group' }));
        await waitFor(() => expect(onSave).toHaveBeenCalledWith('Close friends', ['b']));
    });

    it('edits a list, keeping a member the owner no longer follows unless unticked', async () => {
        const onSave = vi.fn().mockResolvedValue(true);
        const group = { id: 'g', name: 'Family', members: [{ userId: 'z', user: { username: 'zoe' } }] };
        render(<RelationGroupForm following={following} group={group} busy={false} onSave={onSave} onCancel={() => {}} />);
        expect(screen.getByLabelText('Group name')).toHaveValue('Family');
        expect(screen.getByLabelText('zoe')).toBeChecked();
        fireEvent.click(screen.getByLabelText('alice'));
        fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
        await waitFor(() => expect(onSave).toHaveBeenCalledWith('Family', ['z', 'a']));
    });
});
