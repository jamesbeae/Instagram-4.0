const { resolve } = require('node:path');
const { sequelize } = require('../src/database/models');
const { ensureProjectAls } = require('../src/api/services/recommendationCheckpoint');

async function main() {
    try {
        const directory = resolve(process.env.RECOMMENDATION_ALS_DIR);
        const allowFit = process.env.RECOMMENDATION_FIT_ON_START === 'true';
        const ready = await ensureProjectAls(directory, allowFit);
        console.log(ready ? 'Project ALS checkpoint ready.' : 'No project ALS checkpoint. Starting with E5 only.');
    } catch (error) {
        console.error('Unable to prepare project ALS; starting with E5 only:', error.message);
    } finally {
        await sequelize.close();
    }
}

main().catch(error => {
    console.error('Unable to close checkpoint database connection:', error.message);
    process.exitCode = 1;
});
