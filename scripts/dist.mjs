import { spawnSync } from 'node:child_process'

// 国内网络默认走 npmmirror，避免 electron-builder 从 GitHub releases 下载超时；
// 若已显式设置同名环境变量（或非国内网络）则不覆盖。
process.env.ELECTRON_MIRROR ??= 'https://npmmirror.com/mirrors/electron/'
process.env.ELECTRON_BUILDER_BINARIES_MIRROR ??= 'https://npmmirror.com/mirrors/electron-builder-binaries/'

const args = process.argv.slice(2)

// package.json 里配置了 build.publish（供 electron-updater 识别更新源）。
// 若未显式传 --publish，默认 never，避免本地/CI 打包时强制要求 GH_TOKEN。
// 真正发版：本地用 dist:publish（需 GH_TOKEN）；CI 用 softprops/action-gh-release（GITHUB_TOKEN）。
if (!args.some((a) => a === '--publish' || a.startsWith('--publish='))) {
  args.push('--publish', 'never')
}

const result = spawnSync('npx', ['electron-builder', ...args], { stdio: 'inherit', shell: true })
process.exit(result.status ?? 1)
