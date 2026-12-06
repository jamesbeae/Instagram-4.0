require('dotenv').config();
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const { sequelize } = require('../src/database/models');
const { loadTrainingLikes } = require('../src/api/services/recommendationCheckpoint');

async function main() {
    const likes = await loadTrainingLikes();
    if (!likes.length) throw new Error('No active likes on public posts. Add some likes before fitting project ALS.');
    if (process.argv[2] === '--export-likes') {
        process.stdout.write(JSON.stringify(likes) + '\n');
        return;
    }
    const script = process.env.RECOMMENDATION_PYTHON_SCRIPT || path.resolve(__dirname, '../../recommendation/serve_recommendation.py');
    const fit = spawnSync(process.env.RECOMMENDATION_PYTHON || 'python', ['-B', script, 'fit', ...process.argv.slice(2)], {
        input: JSON.stringify(likes), encoding: 'utf8', stdio: ['pipe', 'inherit', 'inherit'],
    });
    if (fit.error) throw fit.error;
    if (fit.status !== 0) throw new Error('Could not fit project ALS');
}
main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
}).finally(() => sequelize.close());
