#!/usr/bin/env node
// Cria no GitHub as releases em falta (tag vX.Y.Z + notas do CHANGELOG.md).
//
// - Cada secção "## X.Y.Z · AAAA-MM-DD — Título" do CHANGELOG é uma versão.
// - A tag aponta para o último commit do histórico em que package.json tinha
//   essa versão (ou seja, o estado mais completo publicado com esse número).
// - Idempotente: versões que já têm release ficam como estão; nunca edita nem apaga.
// - Só a versão mais alta pode ficar marcada como "Latest".
//
// Uso (precisa de histórico completo e de GH_TOKEN com contents: write):
//   GITHUB_REPOSITORY=dono/repo node scripts/sync-releases.mjs
//   DRY_RUN=1 ... mostra o plano sem criar nada.

import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const repo = process.env.GITHUB_REPOSITORY;
const dryRun = !!process.env.DRY_RUN;
if (!repo) {
  console.error('GITHUB_REPOSITORY em falta (ex.: carfilipe/gymapp).');
  process.exit(2);
}

const run = (cmd, args, opts = {}) =>
  execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...opts });

const cmpSemver = (a, b) => {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) if (pa[i] !== pb[i]) return pa[i] - pb[i];
  return 0;
};

// 1. Versões no CHANGELOG
function parseChangelog(text) {
  const out = [];
  const re = /^## (\d+\.\d+\.\d+) · (\S+)(?: — (.+))?$/gm;
  const heads = [...text.matchAll(re)];
  heads.forEach((m, i) => {
    const start = m.index + m[0].length;
    const end = i + 1 < heads.length ? heads[i + 1].index : text.length;
    out.push({
      version: m[1],
      date: m[2],
      title: (m[3] ?? '').trim(),
      notes: text.slice(start, end).trim(),
    });
  });
  return out;
}

const changelog = parseChangelog(readFileSync('CHANGELOG.md', 'utf8'));
if (changelog.length === 0) {
  console.error('Nenhuma versão encontrada no CHANGELOG.md.');
  process.exit(1);
}

// 2. Último commit de cada versão em package.json
if (run('git', ['rev-parse', '--is-shallow-repository']).trim() === 'true') {
  console.error('Clone raso: é preciso o histórico completo (git clone sem --depth).');
  process.exit(1);
}
const commits = run('git', ['rev-list', '--topo-order', '--reverse', 'HEAD']).trim().split('\n');
const lastCommitOf = new Map();
for (const sha of commits) {
  let version;
  try {
    version = JSON.parse(run('git', ['show', `${sha}:package.json`])).version;
  } catch {
    continue; // commit sem package.json válido
  }
  if (version) lastCommitOf.set(version, sha);
}

// 3. Releases que já existem (paginação explícita)
const existing = new Set();
for (let page = 1; ; page++) {
  const tags = JSON.parse(
    run('gh', ['api', `repos/${repo}/releases?per_page=100&page=${page}`, '--jq', '[.[].tag_name]']),
  );
  tags.forEach((t) => existing.add(t));
  if (tags.length < 100) break;
}

// 4. Criar as que faltam, da mais antiga para a mais recente
const highest = [...lastCommitOf.keys()].filter((v) => changelog.some((c) => c.version === v)).sort(cmpSemver).at(-1);
const todo = changelog
  .filter((c) => !existing.has(`v${c.version}`))
  .sort((a, b) => cmpSemver(a.version, b.version));

const tmp = mkdtempSync(join(tmpdir(), 'releases-'));
let failures = 0;
for (const c of todo) {
  const sha = lastCommitOf.get(c.version);
  if (!sha) {
    console.warn(`! v${c.version}: nenhum commit com esta versão em package.json; ignorada.`);
    continue;
  }
  const tag = `v${c.version}`;
  const name = c.title ? `${tag} — ${c.title}` : tag;
  const latest = c.version === highest ? 'true' : 'false';
  console.log(`${dryRun ? '[dry-run] ' : ''}${tag} → ${sha.slice(0, 12)}  ${name}${latest === 'true' ? '  (Latest)' : ''}`);
  if (dryRun) continue;
  const bodyFile = join(tmp, `${c.version}.md`);
  writeFileSync(bodyFile, `${c.notes}\n\n_Publicada a ${c.date}._\n`);
  try {
    run('gh', [
      'api', `repos/${repo}/releases`,
      '-f', `tag_name=${tag}`,
      '-f', `target_commitish=${sha}`,
      '-f', `name=${name}`,
      '-F', `body=@${bodyFile}`,
      '-f', `make_latest=${latest}`,
    ]);
  } catch (e) {
    failures++;
    console.error(`✗ ${tag}: ${e.stderr || e.message}`);
  }
}
if (todo.length === 0) console.log('Todas as versões do CHANGELOG já têm release.');
process.exit(failures ? 1 : 0);
