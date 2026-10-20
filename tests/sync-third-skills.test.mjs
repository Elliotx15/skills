import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import {
  chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync,
  readdirSync, rmSync, statSync, symlinkSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import test from 'node:test';

const script = fileURLToPath(new URL('../scripts/sync-third-skills.mjs', import.meta.url));
const skillText = '---\nname: alpha\ndescription: A fixture skill.\n---\n\n[Guide](references/guide.md)\n';

function fixture(t) {
  const directory = mkdtempSync(join(tmpdir(), 'third-skills-test-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const root = join(directory, 'maintainer');
  const upstream = join(directory, 'upstream');
  for (const path of ['scripts', 'third-skills', 'skills/dev-workflow/local']) {
    mkdirSync(join(root, path), { recursive: true });
  }
  copyFileSync(script, join(root, 'scripts/sync-third-skills.mjs'));
  writeFileSync(join(root, 'skills/dev-workflow/local/SKILL.md'), 'local skill must survive');
  const source = join(upstream, 'catalog/alpha');
  mkdirSync(join(source, 'references'), { recursive: true });
  mkdirSync(join(source, 'scripts'));
  writeFileSync(join(source, 'SKILL.md'), skillText);
  writeFileSync(join(source, 'references/guide.md'), 'A complete supporting document.\n');
  writeFileSync(join(source, 'scripts/run.sh'), '#!/bin/sh\nexit 0\n');
  chmodSync(join(source, 'scripts/run.sh'), 0o755);
  writeFileSync(join(source, 'asset.bin'), Buffer.from([0, 255, 1, 10]));
  const git = (...args) => execFileSync('git', [
    '-C', upstream, '-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid',
    ...args,
  ], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  git('init', '--quiet');
  git('add', '.');
  git('commit', '--quiet', '-m', 'Fixture');
  git('tag', '-a', 'v1.0.0', '-m', 'Fixture release');
  const config = {
    sources: [{
      repository: 'https://github.com/example/fixture',
      version: 'v1.0.0',
      skills: ['catalog/alpha'],
    }],
  };
  const save = () => writeFileSync(join(root, 'third-skills/skills.json'), JSON.stringify(config));
  save();
  const run = (...args) => spawnSync(process.execPath, [
    join(root, 'scripts/sync-third-skills.mjs'),
    '--source-dir', `example/fixture=${upstream}`, ...args,
  ], { cwd: directory, encoding: 'utf8' });
  const target = join(root, 'skills/third-party/alpha');
  return { root, upstream, source, target, config, git, save, run };
}

function success(result) {
  assert.equal(result.status, 0, result.stderr || result.error?.message);
}

test('dry-run leaves the filesystem unchanged; unsafe paths and duplicate names fail before sync', (t) => {
  const f = fixture(t);
  success(f.run('--dry-run'));
  assert.equal(existsSync(f.target), false);
  f.config.sources[0].skills[0] = '../dev-workflow/local';
  f.save();
  assert.match(f.run().stderr, /上游路径无效/);
  f.config.sources[0].skills = ['catalog/alpha', 'other/alpha'];
  f.save();
  assert.match(f.run().stderr, /重复的 skill: alpha/);
  assert.equal(existsSync(f.target), false);
  assert.equal(readFileSync(join(f.root, 'skills/dev-workflow/local/SKILL.md'), 'utf8'), 'local skill must survive');
});

test('copies the selected release including assets and executable files; a version change upgrades it', (t) => {
  const f = fixture(t);
  const nextText = skillText + '\nA newer release.\n';
  writeFileSync(join(f.source, 'SKILL.md'), nextText);
  f.git('add', '.');
  f.git('commit', '--quiet', '-m', 'New release');
  f.git('tag', 'v1.1.0');
  // Neither a newer HEAD nor a dirty checkout may change the selected release.
  writeFileSync(join(f.source, 'SKILL.md'), 'uncommitted change');
  success(f.run());
  assert.equal(readFileSync(join(f.target, 'SKILL.md'), 'utf8'), skillText);
  assert.deepEqual(readFileSync(join(f.target, 'asset.bin')), Buffer.from([0, 255, 1, 10]));
  assert.equal(statSync(join(f.target, 'scripts/run.sh')).mode & 0o111, 0o111);
  assert.deepEqual(readdirSync(f.target).sort(), ['SKILL.md', 'asset.bin', 'references', 'scripts']);
  success(f.run('--check'));
  const before = statSync(join(f.target, 'SKILL.md')).mtimeMs;
  const again = f.run();
  success(again);
  assert.match(again.stdout, /无需同步/);
  assert.equal(statSync(join(f.target, 'SKILL.md')).mtimeMs, before);
  f.config.sources[0].version = 'v1.1.0';
  f.save();
  assert.notEqual(f.run('--check').status, 0);
  success(f.run());
  assert.equal(readFileSync(join(f.target, 'SKILL.md'), 'utf8'), nextText);
  success(f.run('--check'));
});

test('default fetch path resolves an annotated version tag', (t) => {
  const f = fixture(t);
  // Use a real Git fetch over file://, avoiding an external service in this test.
  const result = spawnSync(process.execPath, [join(f.root, 'scripts/sync-third-skills.mjs')], {
    encoding: 'utf8',
    env: {
      ...process.env,
      GIT_CONFIG_COUNT: '1',
      GIT_CONFIG_KEY_0: `url.${pathToFileURL(f.upstream).href}.insteadOf`,
      GIT_CONFIG_VALUE_0: 'https://github.com/example/fixture',
    },
  });
  success(result);
  assert.equal(readFileSync(join(f.target, 'SKILL.md'), 'utf8'), skillText);
  success(f.run('--check'));
});

test('check reports missing, changed, extra files and executable-bit drift without fixing them', (t) => {
  const f = fixture(t);
  success(f.run());
  writeFileSync(join(f.target, 'SKILL.md'), 'modified');
  rmSync(join(f.target, 'references/guide.md'));
  writeFileSync(join(f.target, 'extra.txt'), 'extra');
  writeFileSync(join(f.target, 'LICENSE.upstream'), 'previously generated license');
  writeFileSync(join(f.target, 'UPSTREAM.md'), 'previously generated source details');
  chmodSync(join(f.target, 'scripts/run.sh'), 0o644);
  const result = f.run('--check');
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /修改: alpha\/SKILL.md/);
  assert.match(result.stderr, /缺失: alpha\/references\/guide.md/);
  assert.match(result.stderr, /多余: alpha\/extra.txt/);
  assert.match(result.stderr, /多余: alpha\/LICENSE.upstream/);
  assert.match(result.stderr, /多余: alpha\/UPSTREAM.md/);
  assert.match(result.stderr, /修改: alpha\/scripts\/run.sh/);
  assert.equal(readFileSync(join(f.target, 'SKILL.md'), 'utf8'), 'modified');
  success(f.run());
  success(f.run('--check'));
  assert.equal(existsSync(join(f.target, 'extra.txt')), false);
  assert.equal(existsSync(join(f.target, 'LICENSE.upstream')), false);
  assert.equal(existsSync(join(f.target, 'UPSTREAM.md')), false);
  assert.equal(readFileSync(join(f.root, 'skills/dev-workflow/local/SKILL.md'), 'utf8'), 'local skill must survive');
});

test('a missing tag or a later source failure preserves every existing copy', (t) => {
  const f = fixture(t);
  success(f.run());
  const before = readFileSync(join(f.target, 'SKILL.md'));
  f.config.sources[0].version = 'v9.9.9';
  f.save();
  assert.notEqual(f.run().status, 0);
  assert.deepEqual(readFileSync(join(f.target, 'SKILL.md')), before);
  writeFileSync(join(f.source, 'SKILL.md'), skillText + '\nPending update.\n');
  f.git('add', '.');
  f.git('commit', '--quiet', '-m', 'Update first source');
  f.git('tag', 'v1.1.0');
  f.config.sources[0].version = 'v1.1.0';
  f.config.sources.push({
    ...f.config.sources[0], repository: 'https://github.com/example/missing',
    skills: ['catalog/beta'],
  });
  f.save();
  const result = f.run('--source-dir', `example/missing=${f.upstream}`);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /beta: 上游目录为空或不存在/);
  assert.deepEqual(readFileSync(join(f.target, 'SKILL.md')), before);
  assert.equal(existsSync(join(dirname(f.target), 'beta')), false);
  assert.deepEqual(readdirSync(join(f.root, 'skills')).sort(), ['dev-workflow', 'third-party']);
});

test('broken relative references and upstream symlinks are rejected before replacement', (t) => {
  const f = fixture(t);
  success(f.run());
  writeFileSync(join(f.source, 'SKILL.md'), skillText + '\n[Missing](references/missing.md)\n');
  f.git('add', '.');
  f.git('commit', '--quiet', '-m', 'Broken reference');
  f.git('tag', 'v1.1.0');
  f.config.sources[0].version = 'v1.1.0';
  f.save();
  assert.match(f.run().stderr, /相对文件引用不可用/);
  assert.equal(readFileSync(join(f.target, 'SKILL.md'), 'utf8'), skillText);
  writeFileSync(join(f.source, 'SKILL.md'), skillText);
  symlinkSync('../outside', join(f.source, 'escape'));
  f.git('add', '.');
  f.git('commit', '--quiet', '-m', 'Symlink');
  f.git('tag', 'v1.2.0');
  f.config.sources[0].version = 'v1.2.0';
  f.save();
  assert.match(f.run().stderr, /不支持符号链接或子模块/);
  assert.equal(readFileSync(join(f.target, 'SKILL.md'), 'utf8'), skillText);
});
