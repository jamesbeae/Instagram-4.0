// AdminUserService (report 3.2.1.2, UC-27): account status and role changes by administrators.
const userDAO = require('../dao/userDAO');
const postDAO = require('../dao/postDAO');
const auditDAO = require('../dao/adminAuditDAO');
const s = require('./socialService');
const { ROLES, roleName, roleFromName } = require('../helpers/roleHelper');
const { USER_STATUS } = require('../helpers/statusHelper');

exports.listUsers = async () => ({ users: (await userDAO.listForAdmin()).map(u => ({ ...s.safeUser(u), email: u.email, disabled: u.disabled, role: roleName(u.role) })) });
exports.listActions = async () => ({ actions: await auditDAO.latest() });

exports.updateUser = async (adminId, userId, data) => {
    const user = await userDAO.findById(s.id(userId));
    if (!user) throw s.error(404, 'User not found');
    if (user.id === adminId) throw s.error(400, 'Cannot alter your own administrator access');
    const update = { tokenVersion: user.tokenVersion + 1, refreshToken: null };
    if (data.disabled !== undefined) update.status = data.disabled ? USER_STATUS.LOCKED : USER_STATUS.ACTIVE;
    if (data.role) update.role = roleFromName(data.role);
    // 3.5.2.14: the log keeps the access before and after the change and the administrator's reason.
    const access = (role, status) => JSON.stringify({ role: roleName(role), status });
    const previousValue = access(user.role, user.status);
    const newValue = access(update.role ?? user.role, update.status ?? user.status);
    await postDAO.transaction(async transaction => {
        // 2.2.2: a change may not leave the system without an active administrator.
        const losesAdmin = user.role === ROLES.ADMIN && !user.disabled
            && ((update.role && update.role !== ROLES.ADMIN) || update.status === USER_STATUS.LOCKED);
        if (losesAdmin && !(await userDAO.lockActiveAdmins(transaction)).some(admin => admin.id !== user.id))
            throw s.error(409, 'At least one active administrator must remain');
        await user.update(update, { transaction });
        await auditDAO.save({ adminId, targetUserId: user.id, action: 'UPDATE_USER', details: data, previousValue, newValue, reason: data.reason }, transaction);
    });
    s.disconnectUser(user.id);
    return { status: 200 };
};
