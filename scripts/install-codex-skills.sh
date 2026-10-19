#!/usr/bin/env bash
set -euo pipefail

usage() {
  cat <<'EOF'
用法: install-codex-skills.sh [--global | --project [目录]] [--dry-run]

读取 third-skills/skills.json，安装固定版本的 Codex skills。

  -g, --global          全局安装（默认）
  -p, --project [目录]  安装到指定项目；省略目录时使用当前工作目录
      --dry-run         仅打印安装命令，不联网、不安装
  -h, --help            显示帮助

依赖: Bash、Git、Node.js >= 22.20.0（含 npm/npx），可访问 npm 和 GitHub。
EOF
}

die() {
  printf '错误: %s\n' "$*" >&2
  exit 1
}

scope='global'
scope_given=false
project_dir='.'
dry_run=false

while [[ $# -gt 0 ]]; do
  case "$1" in
    -g|--global|-p|--project)
      [[ "$scope_given" == false ]] || die '安装范围只能指定一次。'
      scope_given=true
      case "$1" in
        -p|--project)
          scope='project'
          if [[ $# -gt 1 && "$2" != -* ]]; then
            project_dir="$2"
            shift
          fi
          ;;
      esac
      ;;
    --dry-run) dry_run=true ;;
    -h|--help) usage; exit 0 ;;
    *) die "未知参数: $1；使用 --help 查看用法。" ;;
  esac
  shift
done

# Resolve the manifest before changing to the requested project directory.
script_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
manifest_path="$script_dir/../third-skills/skills.json"

if [[ "$scope" == project ]]; then
  [[ -d "$project_dir" ]] || die "项目目录不存在: $project_dir"
  cd -- "$project_dir"
  printf '项目级安装: %s/.agents/skills\n' "$(pwd -P)"
else
  printf '全局安装: %s/.agents/skills\n' "$HOME"
fi

command -v node >/dev/null 2>&1 || die '缺少依赖: node'
if [[ "$dry_run" == false ]]; then
  for dependency in npx git; do
    command -v "$dependency" >/dev/null 2>&1 || die "缺少依赖: $dependency"
  done
fi

node --input-type=module - "$manifest_path" "$scope" "$dry_run" <<'NODE'
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const [manifestPath, scope, dryRun] = process.argv.slice(2);
const fail = (message) => { throw new Error(message); };
const quote = (value) => /^[\w./:@=-]+$/.test(value)
  ? value
  : "'" + value.replaceAll("'", "'\\''") + "'";

try {
  const [major, minor] = process.versions.node.split('.').map(Number);
  if (major < 22 || (major === 22 && minor < 20)) {
    fail('需要 Node.js >= 22.20.0。');
  }

  const config = JSON.parse(readFileSync(manifestPath, 'utf8'));
  if (!config || typeof config.skillsCliVersion !== 'string' ||
      !/^\d+\.\d+\.\d+$/.test(config.skillsCliVersion)) {
    fail('skillsCliVersion 必须是固定版本号，例如 1.2.3。');
  }
  if (!Array.isArray(config.sources) || config.sources.length === 0) {
    fail('sources 必须是非空数组。');
  }

  const skillNames = new Set();
  // Validate the entire manifest before installing anything.
  const commands = config.sources.map((source, index) => {
    const location = 'sources[' + index + ']';
    if (!source || typeof source.repository !== 'string' ||
        !/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+$/.test(source.repository)) {
      fail(location + '.repository 必须是 https://github.com/owner/repo 格式。');
    }
    if (typeof source.version !== 'string' || !/^v?\d+\.\d+\.\d+$/.test(source.version)) {
      fail(location + '.version 必须是固定 release 版本。');
    }
    if (typeof source.commit !== 'string' || !/^[a-f0-9]{40}$/i.test(source.commit)) {
      fail(location + '.commit 必须是完整的 40 位 commit SHA。');
    }
    if (!Array.isArray(source.skills) || source.skills.length === 0) {
      fail(location + '.skills 必须是非空数组。');
    }
    for (const skill of source.skills) {
      if (typeof skill !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(skill)) {
        fail(location + '.skills 中的名称只能包含小写字母、数字和分隔用的连字符。');
      }
      if (skillNames.has(skill)) fail('skill 名称重复: ' + skill);
      skillNames.add(skill);
    }

    // JSON mode reports partial failures and missing skills with a nonzero exit code.
    return {
      label: source.repository + ' ' + source.version,
      args: [
        '--yes', 'skills@' + config.skillsCliVersion, 'add',
        source.repository + '/tree/' + source.commit,
        '--agent', 'codex', '--yes', '--copy', '--json',
        ...(scope === 'global' ? ['--global'] : []),
        '--skill', ...source.skills,
      ],
    };
  });

  for (const { label, args } of commands) {
    console.log(label);
    console.log('+ ' + ['npx', ...args].map(quote).join(' '));
    if (dryRun === 'true') continue;
    const result = spawnSync('npx', args, { stdio: 'inherit' });
    if (result.error) throw result.error;
    if (result.status !== 0) process.exit(result.status ?? 1);
  }
  if (dryRun !== 'true') {
    console.log('完成：已安装 ' + skillNames.size + ' 个固定版本的 Codex skills。');
  }
} catch (error) {
  console.error('错误: ' + error.message);
  process.exit(1);
}
NODE
