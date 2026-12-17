const { parseArgs } = require('node:util');

require('dotenv').config();
const { sequelize } = require('../src/database/models');
const adminSetup = require('../src/api/services/adminSetupService');

class BootstrapError extends Error {}

// Same rules as the /admin/setup page.
const schema = adminSetup.accountSchema;

async function readPassword() {
    if (process.stdin.isTTY) throw new BootstrapError('Pipe a password from a masked prompt to stdin.');
    process.stdin.setEncoding('utf8');
    let input = '';
    for await (const chunk of process.stdin) {
        input += chunk;
        if (input.length > 1024) throw new BootstrapError('Expected one password on stdin.');
    }
    return input.replace(/\r?\n$/, '');
}

async function main() {
    let args;
    try {
        ({ values: args } = parseArgs({
            options: { username: { type: 'string' }, email: { type: 'string' }, 'full-name': { type: 'string' } },
        }));
    } catch {
        throw new BootstrapError('Usage: node scripts/bootstrap-admin.cjs --username NAME --email EMAIL --full-name "Full Name"');
    }

    if (!args.username || !args.email || !args['full-name'])
        throw new BootstrapError('Provide --username, --email and --full-name.');

    const password = await readPassword();
    if (/[\r\n\0]/u.test(password)) throw new BootstrapError('Expected one password on stdin.');
    const { value, error } = schema.validate({
        username: args.username, email: args.email.trim(), fullName: args['full-name'],
        password, confirmPassword: password,
    });
    if (error) {
        const field = error.details[0].path[0];
        if (field === 'password' || field === 'confirmPassword')
            throw new BootstrapError('Use a password with at least 12 characters and at most 72 UTF-8 bytes.');
        throw new BootstrapError(`Invalid ${field}. Check the account details and try again.`);
    }

    try {
        await adminSetup.createFirstAdmin(value, 'operator_cli');
    } catch (error) {
        if (error.status === 409 && /already exists/.test(error.message))
            throw new BootstrapError('An active admin already exists. Use Moderation → Accounts to grant admin access.');
        if (error.status === 409) throw new BootstrapError('The email or username is already in use. Choose a new one.');
        throw error;
    }
    console.log('Admin account created. Sign in with the email and password you supplied.');
}

main().catch(error => {
    const message = error instanceof BootstrapError ? error.message
        : `Unable to create the admin account (${error.name}). Check the database connection and migrations.`;
    console.error(message);
    process.exitCode = 1;
}).finally(() => sequelize.close());
