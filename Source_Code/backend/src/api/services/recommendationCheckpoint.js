const { spawn } = require('node:child_process');
const fs = require('node:fs/promises');
const path = require('node:path');
const { QueryTypes } = require('sequelize');
const { sequelize } = require('../../database/models');

const name = 'instagram-uuid-als-v1';
const files = { factors: 'als.npz', id_maps: 'id_maps.npz', anchors: 'anchors.npy' };
let pending;
let ready = false;
let retryAfter = 0;

exports.loadTrainingLikes = transaction => sequelize.query(`
    SELECT l.user_id AS "userId", l.post_id AS "postId"
    FROM likes l JOIN posts p ON p.id=l.post_id
    JOIN users viewer ON viewer.id=l.user_id JOIN users author ON author.id=p.user_id
    WHERE p.kind='POST' AND p.visibility='public' AND NOT p.hidden
      AND NOT viewer.disabled AND NOT author.disabled
      AND (p.expires_at IS NULL OR p.expires_at > now())
`, { type: QueryTypes.SELECT, transaction });

async function scratch(parent, operation) {
    await fs.mkdir(parent, { recursive: true });
    const root = await fs.realpath(parent);
    const stage = await fs.mkdtemp(path.join(root, '.recommendation-'));
    try {
        return await operation(stage);
    } finally {
        if (path.dirname(stage) === root) await fs.rm(stage, { recursive: true, force: true });
    }
}

async function fitRows(likes, directory) {
    const script = process.env.RECOMMENDATION_PYTHON_SCRIPT || path.resolve(__dirname, '../../../../recommendation/serve_recommendation.py');
    await new Promise((resolve, reject) => {
        const child = spawn(process.env.RECOMMENDATION_PYTHON || 'python', ['-B', script, 'fit', '--als-dir', directory, '--threads', '1'], {
            stdio: ['pipe', 'inherit', 'inherit'],
            env: { ...process.env, OPENBLAS_NUM_THREADS: '1', OMP_NUM_THREADS: '1' },
        });
        child.once('error', reject);
        child.once('close', code => code === 0 ? resolve() : reject(new Error('Project ALS fit failed')));
        child.stdin.on('error', reject);
        child.stdin.end(JSON.stringify(likes));
    });
}

async function getCheckpoint(transaction) {
    const [checkpoint] = await sequelize.query(
        'SELECT factors, id_maps, anchors FROM recommendation_als_checkpoints WHERE name=$name',
        { bind: { name }, type: QueryTypes.SELECT, transaction },
    );
    return checkpoint;
}

async function fitOnce(parent) {
    return sequelize.transaction(async transaction => {
        const [lock] = await sequelize.query('SELECT pg_try_advisory_xact_lock(19840316) AS acquired', {
            type: QueryTypes.SELECT, transaction,
        });
        if (!lock.acquired) return undefined;
        const existing = await getCheckpoint(transaction);
        if (existing) return existing;
        const likes = await exports.loadTrainingLikes(transaction);
        if (!likes.length) return undefined;
        return scratch(parent, async stage => {
            const directory = path.join(stage, 'fit');
            await fitRows(likes, directory);
            const entries = await Promise.all(Object.entries(files).map(async ([key, file]) =>
                [key, await fs.readFile(path.join(directory, file))]));
            const checkpoint = Object.fromEntries(entries);
            await sequelize.query(`
                INSERT INTO recommendation_als_checkpoints (name, factors, id_maps, anchors)
                VALUES ($name, $factors, $id_maps, $anchors)
            `, { bind: { name, ...checkpoint }, transaction });
            return checkpoint;
        });
    });
}

async function publish(directory, checkpoint) {
    await scratch(path.dirname(directory), async stage => {
        const complete = path.join(stage, 'checkpoint');
        await fs.mkdir(complete);
        await Promise.all(Object.entries(files).map(([key, file]) => fs.writeFile(path.join(complete, file), checkpoint[key])));
        await fs.rename(complete, directory);
    });
}

exports.ensureProjectAls = async (directory, allowFit) => {
    const checkpoint = await getCheckpoint() || (allowFit && await fitOnce(path.dirname(directory)));
    if (!checkpoint) return false;
    try {
        await fs.access(path.join(directory, files.factors));
    } catch (error) {
        if (error.code !== 'ENOENT') throw error;
        await publish(directory, checkpoint);
    }
    return true;
};

exports.scheduleProjectAls = (allowFit = false) => {
    const directory = process.env.RECOMMENDATION_ALS_DIR;
    if (process.env.RECOMMENDATION_MANAGED !== 'true' || !directory || ready || pending || Date.now() < retryAfter) return;
    pending = exports.ensureProjectAls(path.resolve(directory), allowFit).then(result => {
        ready = result;
        if (ready) console.log('Project ALS checkpoint ready.');
        else if (allowFit) retryAfter = Date.now() + 30000;
    }).catch(error => {
        retryAfter = Date.now() + 30000;
        console.error('Unable to prepare project ALS:', error.message);
    }).finally(() => { pending = undefined; });
};
