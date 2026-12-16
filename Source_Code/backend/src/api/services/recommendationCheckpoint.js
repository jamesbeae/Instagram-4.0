// Prepares the project ALS model as files for the recommendation service. The model can always be fitted
// again from the likes in PostgreSQL, so it is not stored in the database.
const { spawn } = require('node:child_process');
const fs = require('node:fs/promises');
const path = require('node:path');
const { QueryTypes } = require('sequelize');
const { sequelize } = require('../../database/models');

const files = ['als.npz', 'id_maps.npz', 'anchors.npy'];

exports.loadTrainingLikes = () => sequelize.query(`
    SELECT l.user_id AS "userId", l.content_id AS "postId"
    FROM content_likes l JOIN content p ON p.content_id=l.content_id
    JOIN users viewer ON viewer.user_id=l.user_id JOIN users author ON author.user_id=p.author_id
    WHERE p.content_type='POST' AND p.visibility='public' AND p.status='active'
      AND viewer.status='active' AND author.status='active'
      AND (p.expires_at IS NULL OR p.expires_at > now())
`, { type: QueryTypes.SELECT });

async function fitRows(likes, directory) {
    const script = process.env.RECOMMENDATION_PYTHON_SCRIPT || path.resolve(__dirname, '../../../../recommendation/serve_recommendation.py');
    await new Promise((resolve, reject) => {
        const child = spawn(process.env.RECOMMENDATION_PYTHON || 'python', ['-B', script, 'fit', '--als-dir', directory, '--threads', '1'], {
            stdio: ['pipe', 'inherit', 'inherit'],
            timeout: 120000,
            env: { ...process.env, OPENBLAS_NUM_THREADS: '1', OMP_NUM_THREADS: '1' },
        });
        child.once('error', reject);
        child.once('close', code => code === 0 ? resolve() : reject(new Error('Project ALS fit failed')));
        child.stdin.on('error', reject);
        child.stdin.end(JSON.stringify(likes));
    });
}

async function isReady(directory) {
    try {
        await Promise.all(files.map(file => fs.access(path.join(directory, file))));
        return true;
    } catch (error) {
        if (error.code === 'ENOENT') return false;
        throw error;
    }
}

// Reuses the files when the directory is kept between restarts; otherwise fits once at start.
// The Python command writes to a temporary directory and renames it, so a partial model is never read.
exports.ensureProjectAls = async (directory, allowFit) => {
    if (await isReady(directory)) return true;
    if (!allowFit) return false;
    const likes = await exports.loadTrainingLikes();
    if (!likes.length) return false;
    await fitRows(likes, directory);
    return true;
};
