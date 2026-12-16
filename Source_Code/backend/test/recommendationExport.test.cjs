require('dotenv').config();
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Client}=require('pg');
const {randomUUID}=require('node:crypto');
const {spawnSync}=require('node:child_process');
test('ALS export is clean JSON and excludes hidden and non-public likes', {timeout:45000}, async()=>{
    const url=new URL(process.env.TEST_DATABASE_URL || process.env.DATABASE_URL);
    const admin=new Client({connectionString:url.href});await admin.connect();
    const database='export_qa_'+randomUUID().replaceAll('-','');
    let client,created=false;
    try {
        await admin.query('CREATE DATABASE "'+database+'"');created=true;url.pathname='/'+database;
        const env={...process.env,DATABASE_URL:url.href,NODE_ENV:'test',DB_LOGGING:'false'};
        for(const task of ['db:migrate','db:seed:all']){
            const run=spawnSync(process.execPath,['node_modules/sequelize-cli/lib/sequelize',task],{env,encoding:'utf8'});
            assert.equal(run.status,0,run.stderr);
        }
        const runExport=()=>spawnSync(process.execPath,['scripts/fit-recommendation-als.cjs','--export-likes'],{env,encoding:'utf8'});
        const empty=runExport();assert.equal(empty.status,1);assert.match(empty.stderr,/No active likes/);
        client=new Client({connectionString:url.href});await client.connect();
        const user='22222222-2222-4222-8222-222222222222';
        const posts=['aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3'];
        for(const post of posts)await client.query('INSERT INTO content_likes(user_id,content_id) VALUES($1,$2)',[user,post]);
        await client.query("WITH g AS (INSERT INTO relationship_groups(owner_id,name) SELECT author_id,'Close friends' FROM content WHERE content_id=$1 RETURNING group_id) UPDATE content SET visibility='group',group_id=(SELECT group_id FROM g) WHERE content_id=$1",[posts[1]]);
        await client.query("UPDATE content SET status='restricted' WHERE content_id=$1",[posts[2]]);
        const output=runExport();assert.equal(output.status,0,output.stderr);
        assert.deepEqual(JSON.parse(output.stdout),[{userId:user,postId:posts[0]}]);
    } finally {
        if(client)await client.end();
        if(created)await admin.query('DROP DATABASE "'+database+'" WITH (FORCE)');
        await admin.end();
    }
});
