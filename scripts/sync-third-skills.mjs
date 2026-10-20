#!/usr/bin/env node
import {
  chmodSync, cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync,
  readFileSync, readdirSync, renameSync, rmSync, writeFileSync,
} from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const root = fileURLToPath(new URL('../', import.meta.url));
const target = join(root, 'skills/third-party');
const fail = (message) => { throw new Error(message); };
const usage = `用法: npm run sync:third -- [--check | --dry-run] [--source-dir owner/repo=目录 ...]

按 third-skills/skills.json 指定的版本标签同步完整第三方 skill 目录。
默认从 GitHub 获取版本标签；所有来源校验成功后替换 skills/third-party。

  --check              只比较副本与上游，存在缺失、修改或多余文件时返回非零
  --dry-run            只校验清单并列出同步范围，不联网、不修改文件
  --source-dir 映射    从已有 Git 仓库读取对象，可重复指定；需包含指定版本标签及其源码
  -h, --help           显示帮助

依赖: Git、Node.js >= 22.20.0。使用 --source-dir 指定全部来源时不联网。
skills/third-party 完全由本脚本管理；同步会覆盖本地改动并移除清单以外的副本。`;

function git(repo, ...gitArgs) {
  try {
    return execFileSync('git', ['-C', repo, ...gitArgs], {
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
      maxBuffer: 32 * 1024 * 1024,
      timeout: 60_000,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch (error) {
    fail(`Git 操作失败 (${gitArgs[0]}): ${error.stderr?.toString().trim() || error.message}`);
  }
}

function safeRelative(path) {
  return typeof path === 'string' && path.length > 0 && !isAbsolute(path)
    && !path.includes('\\') && !path.includes('\0')
    && path.split('/').every((part) => part && part !== '.' && part !== '..');
}

function treeFiles(repo, commit, path) {
  return git(repo, 'ls-tree', '-r', '-z', commit, '--', path).toString('utf8')
    .split('\0').filter(Boolean).map((entry) => {
      const tab = entry.indexOf('\t');
      const [mode, type, oid] = entry.slice(0, tab).split(' ');
      const file = entry.slice(tab + 1);
      if (type !== 'blob' || !['100644', '100755'].includes(mode)) {
        fail(`不支持符号链接或子模块: ${file}`);
      }
      return { path: file, mode, oid };
    });
}

function validateSkill(directory, name) {
  const content = readFileSync(join(directory, 'SKILL.md'), 'utf8');
  const header = content.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/)?.[1];
  const declaredName = header?.match(/^name:[ \t]*(?:"([a-z0-9-]+)"|'([a-z0-9-]+)'|([a-z0-9-]+))[ \t]*\r?$/m);
  if (!declaredName || (declaredName[1] || declaredName[2] || declaredName[3]) !== name
      || !/^description:[ \t]*\S/m.test(header)) {
    fail(`${name}: SKILL.md 必须包含匹配的 name 和非空 description`);
  }
  // Validate Markdown file links in the entrypoint and supporting documents.
  // Skill invocations and paths in examples are not local file dependencies.
  for (const file of snapshot(directory).keys()) {
    if (!file.endsWith('.md')) continue;
    const text = readFileSync(join(directory, file), 'utf8')
      .replace(/^(?:```|~~~)[\s\S]*?^(?:```|~~~)[^\n]*$/gm, '');
    for (const match of text.matchAll(/!?\[[^\]\n]*\]\(([^\s)]+)(?:\s+"[^"]*")?\)/g)) {
      const link = match[1].replace(/^<|>$/g, '');
      if (/^(?:[a-z][a-z\d+.-]*:|#|\/)/i.test(link)) continue;
      const path = decodeURIComponent(link.split(/[?#]/)[0]);
      if (!path) continue;
      const resolved = resolve(directory, dirname(file), path);
      const inside = relative(directory, resolved);
      if (inside === '..' || inside.startsWith(`..${sep}`) || !existsSync(resolved)) {
        fail(`${name}/${file}: 相对文件引用不可用: ${link}`);
      }
    }
  }
}

function snapshot(directory, prefix = '', files = new Map()) {
  if (!existsSync(directory)) return files;
  if (!lstatSync(directory).isDirectory()) fail(`需要真实目录: ${directory}`);
  for (const entry of readdirSync(directory).sort()) {
    const full = join(directory, entry);
    const key = prefix + entry;
    const stat = lstatSync(full);
    if (stat.isDirectory()) snapshot(full, key + '/', files);
    else if (stat.isFile()) files.set(key, {
      bytes: readFileSync(full), executable: Boolean(stat.mode & 0o111),
    });
    else fail(`不支持符号链接或特殊文件: ${full}`);
  }
  return files;
}

let temporary;
try {
  if (args.includes('--help') || args.includes('-h')) {
    console.log(usage);
    process.exit(0);
  }
  const [major, minor] = process.versions.node.split('.').map(Number);
  if (major < 22 || (major === 22 && minor < 20)) fail('需要 Node.js >= 22.20.0');
  let mode = 'sync';
  const localSources = new Map();
  while (args.length) {
    const arg = args.shift();
    if (arg === '--check' || arg === '--dry-run') {
      if (mode !== 'sync') fail('--check 和 --dry-run 只能指定一个');
      mode = arg.slice(2);
    } else if (arg === '--source-dir') {
      const value = args.shift() || '';
      const equals = value.indexOf('=');
      if (equals < 1 || equals === value.length - 1) fail('--source-dir 需要 owner/repo=目录');
      const source = value.slice(0, equals);
      if (localSources.has(source)) fail(`重复的本地来源: ${source}`);
      localSources.set(source, resolve(value.slice(equals + 1)));
    } else fail(`未知参数: ${arg}；使用 --help 查看用法`);
  }

  const config = JSON.parse(readFileSync(join(root, 'third-skills/skills.json'), 'utf8'));
  if (!Array.isArray(config.sources) || !config.sources.length) fail('sources 必须是非空数组');
  const names = new Set();
  const sources = new Set();
  for (const source of config.sources) {
    const match = source?.repository?.match(/^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)$/);
    if (!match) fail('repository 必须是 https://github.com/owner/repo 格式');
    source.id = match[1];
    if (sources.has(source.id)) fail(`重复的来源: ${source.id}`);
    sources.add(source.id);
    if (!/^v?\d+\.\d+\.\d+$/.test(source.version || '')) fail(`${source.id}: 需要明确的版本标签，如 v1.0.0`);
    if (!Array.isArray(source.skills) || !source.skills.length) fail(`${source.id}: skills 必须是非空数组`);
    for (const path of source.skills) {
      if (!safeRelative(path)) fail(`${source.id}: 上游路径无效: ${path}`);
      const name = basename(path);
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name) || name.length > 64) fail('skill 名称无效');
      if (names.has(name)) fail(`重复的 skill: ${name}`);
      names.add(name);
    }
  }
  for (const id of localSources.keys()) if (!sources.has(id)) fail(`清单中没有来源: ${id}`);
  if (!lstatSync(join(root, 'skills')).isDirectory()) fail('skills 必须是真实目录');
  if (existsSync(target) && !lstatSync(target).isDirectory()) fail('skills/third-party 必须是真实目录');
  for (const source of config.sources) {
    console.log(`${source.id} ${source.version}`);
    for (const path of source.skills) console.log(`  ${path} -> skills/third-party/${basename(path)}`);
  }
  if (mode === 'dry-run') process.exit(0);

  temporary = mkdtempSync(join(tmpdir(), 'sync-third-skills-'));
  const staged = join(temporary, 'third-party');
  mkdirSync(staged);
  // Fetch and validate every source before changing any maintained copy.
  for (const [index, source] of config.sources.entries()) {
    const repo = localSources.get(source.id) || join(temporary, `source-${index}.git`);
    let revision = `refs/tags/${source.version}^{commit}`;
    if (!localSources.has(source.id)) {
      mkdirSync(repo);
      git(repo, 'init', '--bare', '--quiet');
      git(repo, 'fetch', '--quiet', '--depth=1', source.repository, `refs/tags/${source.version}`);
      revision = 'FETCH_HEAD^{commit}';
    }
    const commit = git(repo, 'rev-parse', '--verify', revision).toString().trim();
    for (const skillPath of source.skills) {
      const name = basename(skillPath);
      const destination = join(staged, name);
      mkdirSync(destination);
      const files = treeFiles(repo, commit, skillPath + '/');
      if (!files.length) fail(`${name}: 上游目录为空或不存在`);
      for (const file of files) {
        const path = file.path.slice(skillPath.length + 1);
        if (!file.path.startsWith(skillPath + '/') || !safeRelative(path)) fail(`无效的上游路径: ${file.path}`);
        const output = join(destination, path);
        mkdirSync(dirname(output), { recursive: true });
        writeFileSync(output, git(repo, 'cat-file', 'blob', file.oid));
        chmodSync(output, file.mode === '100755' ? 0o755 : 0o644);
      }
      validateSkill(destination, name);
    }
  }

  const expected = snapshot(staged);
  const actual = snapshot(target);
  const differences = [];
  for (const path of [...new Set([...expected.keys(), ...actual.keys()])].sort()) {
    const want = expected.get(path), have = actual.get(path);
    if (!want) differences.push(`多余: ${path}`);
    else if (!have) differences.push(`缺失: ${path}`);
    else if (!want.bytes.equals(have.bytes) || want.executable !== have.executable) differences.push(`修改: ${path}`);
  }
  if (mode === 'check') {
    if (differences.length) fail(`第三方副本与清单不一致:\n${differences.join('\n')}`);
    console.log(`校验通过：${names.size} 个 skill、${expected.size} 个文件与固定版本一致。`);
  } else if (!differences.length) {
    console.log(`无需同步：${names.size} 个 skill 已与固定版本一致。`);
  } else {
    const transaction = mkdtempSync(join(root, 'skills/.third-party-sync-'));
    const backup = join(transaction, 'previous');
    try {
      cpSync(staged, join(transaction, 'next'), { recursive: true });
      if (existsSync(target)) renameSync(target, backup);
      try {
        renameSync(join(transaction, 'next'), target);
      } catch (error) {
        if (existsSync(backup)) renameSync(backup, target);
        throw error;
      }
    } finally {
      // Keep the backup if restoration itself failed.
      if (existsSync(target) || !existsSync(backup)) rmSync(transaction, { recursive: true, force: true });
    }
    console.log(`同步完成：${names.size} 个 skill、${expected.size} 个文件。`);
  }
} catch (error) {
  console.error(`错误: ${error.message}`);
  process.exitCode = 1;
} finally {
  if (temporary) rmSync(temporary, { recursive: true, force: true });
}
