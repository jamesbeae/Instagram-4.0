// AdminUserService (report 3.2.1.2, UC-27): account status and role changes by administrators.
const userDAO = require('../dao/userDAO');
const postDAO = require('../dao/postDAO');
const auditDAO = require('../dao/adminAuditDAO');
const s = require('./socialService');
const { ROLES, roleName, roleFromName } = require('../helpers/roleHelper');
const { USER_STATUS } = require('../helpers/statusHelper');

const accountJSON = user => ({ ...s.safeUser(user), email: user.email, disabled: user.disabled, role: roleName(user.role) });

exports.listUsers = async (targetId) => {
    if (targetId === undefined) return { users: (await userDAO.listForAdmin()).map(accountJSON) };
    const user = await userDAO.findById(s.id(targetId));
    if (!user) throw s.error(404, "Reported account not found.");
    return { users: [accountJSON(user)] };
};
exports.listActions = async () => ({ actions: await auditDAO.latest() });

exports.updateUser = async (adminId, userId, data) => {
    const targetId = s.id(userId);
    if (targetId === adminId) throw s.error(400, 'Cannot alter your own administrator access');
    await postDAO.transaction(async transaction => {
        // Acquire the shared lock before locking individual accounts so concurrent
        // administrator changes take the last-admin guard in the same order.
        await userDAO.lockAdminAccessChanges(transaction);
        const user = await userDAO.findById(targetId, { transaction, lock: transaction.LOCK.NO_KEY_UPDATE });
        if (!user) throw s.error(404, 'User not found');
        const update = { tokenVersion: user.tokenVersion + 1, refreshToken: null };
        if (data.disabled !== undefined) update.status = data.disabled ? USER_STATUS.LOCKED : USER_STATUS.ACTIVE;
        if (data.role) update.role = roleFromName(data.role);
        const access = (role, status) => JSON.stringify({ role: roleName(role), status });
        const previousValue = access(user.role, user.status);
        // 2.2.2: a change may not leave the system without an active administrator.
        const losesAdmin = user.role === ROLES.ADMIN && !user.disabled
            && ((update.role && update.role !== ROLES.ADMIN) || update.status === USER_STATUS.LOCKED);
        if (losesAdmin && !(await userDAO.lockActiveAdmins(transaction)).some(admin => admin.id !== user.id))
            throw s.error(409, 'At least one active administrator must remain');
        await user.update(update, { transaction });
        const newValue = access(user.role, user.status);
        await auditDAO.save({ adminId, targetUserId: user.id, action: 'UPDATE_USER', details: data, previousValue, newValue, reason: data.reason }, transaction);
    });
    s.disconnectUser(targetId);
    return { status: 200 };
};
