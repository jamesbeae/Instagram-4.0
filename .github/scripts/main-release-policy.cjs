'use strict';
const REPO_ID = 1381725067;
const VERSION = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const CONTEXT = 'Main release policy';
const SECTIONS = ['Why', 'What changes', 'Testing', 'Risks', 'Rollback', 'Changelog', 'Deployment', 'QA sign-off'];

function sections(body) {
    const text = String(body || '').replace(/<!--[\s\S]*?-->/g, '').replace(/\r/g, '');
    const found = new Map(); let current;
    for (const line of text.split('\n')) {
        const heading = /^##\s+(.+?)\s*#*\s*$/.exec(line);
        if (heading) { current = heading[1].toLowerCase(); found.set(current, ''); }
        else if (current) found.set(current, found.get(current) + line + '\n');
    }
    return found;
}
function greater(a, b) {
    const x = a.split('.').map(BigInt), y = b.split('.').map(BigInt);
    for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
    return false;
}
function route(pr) {
    if (pr.state !== 'open' || pr.base?.ref !== 'main') return { skip: true };
    if (pr.base.repo?.id !== REPO_ID || pr.head?.repo?.id !== REPO_ID)
        return { error: 'main only accepts branches from this repository.' };
    if (pr.head.ref === 'dev') return { kind: 'release' };
    if (/^hotfix\/[a-z0-9][a-z0-9._-]{1,59}$/.test(pr.head.ref)) return { kind: 'hotfix' };
    return { error: 'Open a release PR from dev, or a hotfix/<name> PR from main.' };
}
async function evaluate(pr, { read, hasDevPull, containsMain }) {
    const decided = route(pr);
    if (decided.skip) return { skip: true, problems: [] };
    if (decided.error) return { problems: [decided.error] };
    const problems = [];
    const pattern = decided.kind === 'release' ? /^release: v(\d+\.\d+\.\d+)$/ : /^hotfix: v(\d+\.\d+\.\d+) - \S.+$/;
    const titled = pattern.exec(pr.title?.trim() || '')?.[1];
    if (!titled) problems.push(`Title must be ${decided.kind === 'release' ? 'release: vX.Y.Z' : 'hotfix: vX.Y.Z - description'}.`);
    const found = sections(pr.body);
    for (const name of SECTIONS) {
        const value = found.get(name.toLowerCase()) || '';
        const prose = value.replace(/^\s*[-*]\s*\[[ x]\].*$/gim, '').trim();
        if (prose.length < 20 || /^(?:tbd|todo|n\/?a|none|pending)[.!\s]*$/i.test(prose)) problems.push(`Fill ## ${name} with a concrete explanation (at least 20 characters, not just a checklist).`);
    }
    if (!/^[a-f0-9]{40}$/.test(pr.head.sha || '') || !(found.get('qa sign-off') || '').includes(pr.head.sha))
        problems.push('QA sign-off must name the full current HEAD SHA that was tested.');
    const [headText, baseText, log] = await Promise.all([read('VERSION', pr.head.sha), read('VERSION', pr.base.sha), read('CHANGELOG.md', pr.head.sha)]);
    const head = headText?.trim(), base = baseText?.trim();
    if (!VERSION.test(head || '') || !VERSION.test(base || '')) problems.push('VERSION must exist at both pins and contain X.Y.Z.');
    else {
        if (!greater(head, base)) problems.push('VERSION must be greater than main.');
        if (head !== titled) problems.push('Title version must match VERSION.');
        const escaped = head.replace(/\./g, '\\.');
        const entry = new RegExp(`^## ${escaped}(?: - [^\\n]+)?\\s*\\n([\\s\\S]*?)(?=^## |$(?![\\s\\S]))`, 'm').exec(log || '');
        if (!entry || entry[1].trim().length < 20) problems.push('CHANGELOG.md needs a substantive ## X.Y.Z entry.');
    }
    if (!await containsMain(pr.base.sha, pr.head.sha)) problems.push('Bring current main into the source branch and retest the combined tree.');
    if (decided.kind === 'hotfix' && !await hasDevPull(pr.head.ref, pr.head.sha)) problems.push('Open a matching hotfix PR into dev at the same HEAD before merging main.');
    if (pr.draft) problems.push('Mark the PR ready for review.');
    return { kind: decided.kind, problems };
}
async function run({ github, context, core }) {
    if (context.payload.repository?.id !== REPO_ID) throw new Error('Unexpected repository');
    const repo = context.repo;
    const read = async (path, ref) => {
        try {
            const { data } = await github.rest.repos.getContent({ ...repo, path, ref });
            return !Array.isArray(data) && data.encoding === 'base64' ? Buffer.from(data.content, 'base64').toString('utf8') : null;
        } catch (error) { if (error.status === 404) return null; throw error; }
    };
    const hasDevPull = async (branch, sha) => {
        const pulls = await github.paginate(github.rest.pulls.list, { ...repo, state: 'open', base: 'dev', head: `${repo.owner}:${branch}`, per_page: 100 });
        return pulls.some(pr => pr.head.repo?.id === REPO_ID && pr.head.sha === sha);
    };
    const containsMain = async (base, head) => {
        const { data } = await github.rest.repos.compareCommitsWithBasehead({ ...repo, basehead: `${base}...${head}` });
        return data.merge_base_commit?.sha === base;
    };
    let numbers = [];
    const raw = context.payload.pull_request?.number || context.payload.inputs?.pull_request_number;
    if (raw !== undefined) {
        if (!/^[1-9]\d*$/.test(String(raw)) || !Number.isSafeInteger(Number(raw))) throw new Error('Invalid PR number');
        numbers.push(Number(raw));
    }
    // Re-evaluate every open main PR when main changes or a sibling dev hotfix is edited/closed.
    if (!raw || context.payload.pull_request?.head?.ref?.startsWith('hotfix/')) {
        const open = await github.paginate(github.rest.pulls.list, { ...repo, state: 'open', base: 'main', per_page: 100 });
        numbers.push(...open.map(pr => pr.number));
    }
    for (const pull_number of new Set(numbers)) {
        let { data: pr } = await github.rest.pulls.get({ ...repo, pull_number });
        const verdict = await evaluate(pr, { read, hasDevPull, containsMain });
        if (verdict.skip) continue;
        // Re-fetch just before writing so an old webhook cannot approve a retargeted/moving PR.
        const { data: fresh } = await github.rest.pulls.get({ ...repo, pull_number });
        if (fresh.state !== 'open' || fresh.base.ref !== 'main' || fresh.head.sha !== pr.head.sha || fresh.base.sha !== pr.base.sha || fresh.title !== pr.title || fresh.body !== pr.body || fresh.draft !== pr.draft) throw new Error('PR changed during validation; rerun policy.');
        const ok = verdict.problems.length === 0;
        await github.rest.repos.createCommitStatus({ ...repo, sha: pr.head.sha, context: CONTEXT,
            state: ok ? 'success' : 'failure', description: ok ? `Validated ${verdict.kind} metadata; QA sign-off and owner merge required.` : 'Release policy needs changes. See workflow log.',
            target_url: `https://github.com/${repo.owner}/${repo.repo}/actions/runs/${context.runId}` });
        core.info(`PR #${pull_number}: ${ok ? 'metadata accepted' : verdict.problems.join('\n')}`);
        if (!ok) core.setFailed(`PR #${pull_number} does not satisfy GIT-FLOW.md.`);
    }
}
module.exports = { route, evaluate, sections, greater, run };
