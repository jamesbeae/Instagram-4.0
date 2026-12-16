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
        fireEvent.change(screen.getByLabelText('Tên nhóm'), { target: { value: 'Bạn thân' } });
        fireEvent.click(screen.getByRole('button', { name: 'Tạo nhóm' }));
        expect(await screen.findByRole('alert')).toHaveTextContent('Chọn ít nhất một thành viên.');
        expect(onSave).not.toHaveBeenCalled();
        fireEvent.click(screen.getByLabelText('bob'));
        fireEvent.click(screen.getByRole('button', { name: 'Tạo nhóm' }));
        await waitFor(() => expect(onSave).toHaveBeenCalledWith('Bạn thân', ['b']));
    });

    it('edits a list, keeping a member the owner no longer follows unless unticked', async () => {
        const onSave = vi.fn().mockResolvedValue(true);
        const group = { id: 'g', name: 'Family', members: [{ userId: 'z', user: { username: 'zoe' } }] };
        render(<RelationGroupForm following={following} group={group} busy={false} onSave={onSave} onCancel={() => {}} />);
        expect(screen.getByLabelText('Tên nhóm')).toHaveValue('Family');
        expect(screen.getByLabelText('zoe')).toBeChecked();
        fireEvent.click(screen.getByLabelText('alice'));
        fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
        await waitFor(() => expect(onSave).toHaveBeenCalledWith('Family', ['z', 'a']));
    });
});
