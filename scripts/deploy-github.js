// One-command GitHub repo creation + push (token is never written to disk)
// Usage (PowerShell):
//   $env:GITHUB_TOKEN = "ghp_..."
//   node scripts/deploy-github.js
const { spawnSync } = require('child_process');

const token = (process.env.GITHUB_TOKEN || '').trim();
const REPO = process.env.GH_REPO || 'guptaji-painting-and-polish';
if (!token) {
  console.error('Set GITHUB_TOKEN first (classic PAT with "repo" scope).');
  process.exit(1);
}

async function api(path, options = {}) {
  const res = await fetch('https://api.github.com' + path, {
    ...options,
    headers: {
      'Authorization': 'Bearer ' + token,
      'Accept': 'application/vnd.github+json',
      'User-Agent': 'guptaji-deploy',
      ...(options.headers || {})
    }
  });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}

function git(args, extraEnv = {}) {
  const r = spawnSync('git', args, { encoding: 'utf8', env: { ...process.env, ...extraEnv } });
  if (r.status !== 0) {
    console.error((r.stderr || r.stdout || '').trim());
    process.exit(1);
  }
  return r.stdout.trim();
}

(async () => {
  const user = await api('/user');
  if (user.status !== 200) {
    console.error('GitHub auth failed:', user.status, user.data.message || '');
    process.exit(1);
  }
  const login = user.data.login;
  console.log('Authenticated as', login);

  const created = await api('/user/repos', {
    method: 'POST',
    body: JSON.stringify({
      name: REPO,
      description: 'Dynamic website for Gupta Ji Painting and Polish, Raipur (Node.js + Express + SQLite)',
      private: false,
      auto_init: false
    })
  });
  if (created.status === 201) console.log('Created repo:', created.data.html_url);
  else if (created.status === 422) console.log('Repo already exists, continuing:', `https://github.com/${login}/${REPO}`);
  else {
    console.error('Could not create repo:', created.status, created.data.message || '');
    process.exit(1);
  }

  const remoteUrl = `https://github.com/${login}/${REPO}.git`;
  const remotes = git(['remote']).split('\n');
  if (remotes.includes('origin')) git(['remote', 'set-url', 'origin', remoteUrl]);
  else git(['remote', 'add', 'origin', remoteUrl]);

  const basic = Buffer.from(`x-access-token:${token}`).toString('base64');
  git(['-c', `http.extraheader=AUTHORIZATION: basic ${basic}`, 'push', '-u', 'origin', 'main']);
  console.log('Pushed to', remoteUrl);
  console.log('\nNext: open https://render.com → New → Blueprint → connect this repo.');
  console.log('render.yaml configures the web service + persistent disk automatically.');
  console.log('Set ADMIN_EMAIL, ADMIN_PASSWORD and WHATSAPP_NUMBER in Render env vars.');
})().catch(err => { console.error(err); process.exit(1); });
