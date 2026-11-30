const origin = new URL(process.env.RENDER_EXTERNAL_URL).origin;

process.env.FRONTEND_URL = origin;
process.env.PUBLIC_API_URL = origin;
process.env.PASSWORD_RESET_URL ||= origin + '/reset-password';

require('./container-start.cjs');
