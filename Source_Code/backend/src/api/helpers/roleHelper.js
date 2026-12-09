// users.role stores USER, CREATOR or ADMIN (report 2.2.2). The API keeps exposing the
// lower-case role name the frontend already reads as userInfo.role.name.
const ROLES = Object.freeze({ USER: 'USER', CREATOR: 'CREATOR', ADMIN: 'ADMIN' });
const ROLE_NAMES = Object.freeze(Object.values(ROLES).map(role => role.toLowerCase()));

const roleName = role => (role ? String(role).toLowerCase() : null);
const roleFromName = name => {
    const role = String(name || '').toUpperCase();
    if (!ROLES[role]) throw Object.assign(new Error('Unknown role'), { status: 400 });
    return role;
};
const roleView = role => (role ? { name: roleName(role) } : null);

module.exports = { ROLES, ROLE_NAMES, roleName, roleFromName, roleView };
