const { test } = require('node:test');
const assert = require('node:assert/strict');
const { route, evaluate, greater, run } = require('../scripts/main-release-policy.cjs');
const head = 'a'.repeat(40), base = 'b'.repeat(40);
const explanation = 'Concrete evidence and instructions for the release reviewer.';
const body = ['Why', 'What changes', 'Testing', 'Risks', 'Rollback', 'Changelog', 'Deployment', 'QA sign-off']
    .map(name => `## ${name}\n${explanation}${name === 'QA sign-off' ? ' Tested ' + head : ''}`).join('\n\n');
const pr = (change = {}) => ({ number: 40, state: 'open', title: 'release: v0.1.1', body, draft: false,
    base: { ref: 'main', sha: base, repo: { id: 1381725067 } },
    head: { ref: 'dev', sha: head, repo: { id: 1381725067 } }, ...change });
const deps = (change = {}) => ({ read: async (path, sha) => path === 'VERSION' ? sha === head ? '0.1.1\n' : '0.1.0\n' : '## 0.1.1 - 2026-12-01\n\n- A meaningful description of the new release.\n', hasDevPull: async () => true, containsMain: async () => true, ...change });

test('accepts a documented release from same-repo dev', async () => assert.deepEqual((await evaluate(pr(), deps())).problems, []));
test('rejects feature, main and fork-dev routes', () => {
    for (const ref of ['feature/new-ui', 'main', 'codex/new-ui']) assert(route(pr({ head: { ref, sha: head, repo: { id: 1381725067 } } })).error);
    assert(route(pr({ head: { ref: 'dev', sha: head, repo: { id: 42 } } })).error);
});
test('does not enforce this policy on dev PRs or closed PRs', () => {
    assert(route(pr({ base: { ref: 'dev' } })).skip);
    assert(route(pr({ state: 'closed' })).skip);
});
test('requires title, substantive sections and current QA pin', async () => {
    const result = await evaluate(pr({ title: 'Release soon', body: '<!-- ' + body + ' -->\n## Testing\n- [x] Tests passed', draft: true }), deps());
    assert(result.problems.some(x => x.startsWith('Title')));
    assert(result.problems.some(x => x.includes('QA sign-off')));
    assert(result.problems.some(x => x.includes('ready for review')));
    assert(result.problems.some(x => x.includes('## Rollback')));
    assert((await evaluate(pr({ body: body.replace(head, 'c'.repeat(40)) }), deps())).problems.some(x => x.includes('HEAD SHA')));
});
test('version must increment and match the title', async () => {
    const stale = await evaluate(pr(), deps({ read: async path => path === 'VERSION' ? '0.1.0' : '## 0.1.1\nSubstantive release notes here.' }));
    assert(stale.problems.some(x => x.includes('greater than')));
    assert(stale.problems.some(x => x.includes('match VERSION')));
    assert(greater('1.0.0', '0.99.99')); assert(!greater('0.1.0', '0.1.0'));
});
test('rejects missing version and empty/wrong changelog', async () => {
    for (const log of ['', '## 0.1.0\nOld notes only.', '## 0.1.1\n']) {
        assert((await evaluate(pr(), deps({ read: async (path, sha) => path === 'VERSION' ? sha === head ? '0.1.1' : '0.1.0' : log }))).problems.some(x => x.includes('CHANGELOG')));
    }
    assert((await evaluate(pr(), deps({ read: async () => null }))).problems.some(x => x.includes('VERSION must exist')));
});
test('hotfix needs a matching dev PR and must include main', async () => {
    const hotfix = pr({ title: 'hotfix: v0.1.1 - repair sign in', head: { ref: 'hotfix/sign-in', sha: head, repo: { id: 1381725067 } } });
    assert.deepEqual((await evaluate(hotfix, deps())).problems, []);
    const result = await evaluate(hotfix, deps({ hasDevPull: async () => false, containsMain: async () => false }));
    assert(result.problems.some(x => x.includes('matching hotfix')));
    assert(result.problems.some(x => x.includes('current main')));
});
function runtime(change = {}) {
    const statuses = [], reads = [], info = [], failed = [];
    let fetches = 0;
    const github = { rest: {
        pulls: { get: async () => ({ data: ++fetches > 1 && change.fresh ? change.fresh : pr() }), list: () => {} },
        repos: {
            getContent: async ({ path, ref }) => { reads.push({ path, ref }); return { data: { encoding: 'base64', content: Buffer.from(await deps().read(path, ref)).toString('base64') } }; },
            compareCommitsWithBasehead: async () => ({ data: { merge_base_commit: { sha: base } } }),
            createCommitStatus: async value => { statuses.push(value); }
        }
    }, paginate: async () => [] };
    return { github, context: { repo: { owner: 'jamesbeae', repo: 'Instagram-4.0' }, payload: { repository: { id: 1381725067 }, inputs: { pull_request_number: '40' } }, runId: 1 }, core: { info: x => info.push(x), setFailed: x => failed.push(x) }, statuses, reads, failed };
}
test('writes only a main-specific status after re-reading metadata and pinned files', async () => {
    const x = runtime(); await run(x);
    assert.equal(x.statuses.length, 1); assert.equal(x.statuses[0].context, 'Main release policy');
    assert.equal(x.statuses[0].sha, head); assert.equal(x.statuses[0].state, 'success');
    assert(x.reads.every(x => [head, base].includes(x.ref))); assert.equal(x.failed.length, 0);
});
test('refuses to publish a stale verdict after head/base/body/route changes', async () => {
    for (const fresh of [pr({ head: { ...pr().head, sha: 'c'.repeat(40) } }), pr({ body: body + '\nNew details' }), pr({ base: { ...pr().base, ref: 'dev' } }), pr({ state: 'closed' })]) {
        const x = runtime({ fresh }); await assert.rejects(run(x), /changed during validation/); assert.deepEqual(x.statuses, []);
    }
});
