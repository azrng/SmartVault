import { spawnSync } from 'node:child_process'

// 国内网络默认走 npmmirror，避免 electron-builder 从 GitHub releases 下载超时；
// 若已显式设置同名环境变量（或非国内网络）则不覆盖。
process.env.ELECTRON_MIRROR ??= 'https://npmmirror.com/mirrors/electron/'
process.env.ELECTRON_BUILDER_BINARIES_MIRROR ??= 'https://npmmirror.com/mirrors/electron-builder-binaries/'

const args = process.argv.slice(2)
const result = spawnSync('npx', ['electron-builder', ...args], { stdio: 'inherit', shell: true })
process.exit(result.status ?? 1)
