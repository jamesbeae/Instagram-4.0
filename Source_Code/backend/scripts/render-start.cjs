const { spawn } = require('node:child_process');

const origin = new URL(process.env.RENDER_EXTERNAL_URL).origin;
const managedRecommendation = process.env.RECOMMENDATION_MANAGED === 'true';
const rankerHost = '127.0.0.1';
const rankerPort = '8010';

process.env.FRONTEND_URL = origin;
process.env.PUBLIC_API_URL = origin;
process.env.PASSWORD_RESET_URL ||= origin + '/reset-password';
if (managedRecommendation) {
    process.env.RECOMMENDATION_SERVICE_URL = `http://${rankerHost}:${rankerPort}`;
}

require('./container-start.cjs');

if (managedRecommendation) {
    require('../src/api/services/recommendationCheckpoint').scheduleProjectAls();
    let ranker, stopping = false;
    const start = () => {
        if (stopping) return;
        ranker = spawn(process.env.RECOMMENDATION_PYTHON, [
            '-B', process.env.RECOMMENDATION_PYTHON_SCRIPT, 'serve',
            '--bind', rankerHost, '--port', rankerPort, '--threads', '1',
        ], {
            stdio: 'inherit',
            env: { ...process.env, OPENBLAS_NUM_THREADS: '1', OMP_NUM_THREADS: '1' },
        });
        ranker.on('error', error => console.error('Unable to start recommendation service:', error.message));
        ranker.once('close', () => {
            if (!stopping) setTimeout(start, 5000).unref();
        });
    };
    const stop = () => {
        stopping = true;
        if (ranker && ranker.exitCode === null && ranker.signalCode === null) ranker.kill();
    };
    for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => {
        stop();
        process.exit(0);
    });
    process.once('exit', stop);
    start();
}
