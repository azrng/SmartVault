import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const tempDataDir = mkdtempSync(join(tmpdir(), 'smartvault-ipc-contract-'))

try {
  const raw = execFileSync(
    'dotnet',
    ['run', '--project', join(root, 'src-dotnet', 'SmartVault.Sidecar.csproj'), '--', '--dump-ipc-contract'],
    {
      cwd: root,
      encoding: 'utf8',
      env: {
        ...process.env,
        SMARTVAULT_DATA_DIR: tempDataDir
      }
    }
  )
  const contract = JSON.parse(raw)
  const output = renderContract(contract)
  const target = join(root, 'src', 'lib', 'ipc', 'generated-contract.ts')
  writeFileSync(target, output, 'utf8')
  console.log(`[gen:ipc] 已生成 ${target}`)
} finally {
  rmSync(tempDataDir, { recursive: true, force: true })
}

function renderContract(contract) {
  const domains = new Map()
  for (const method of contract.methods) {
    const [domain, ...rest] = method.method.split('.')
    const action = toMethodKey(rest)
    if (!domains.has(domain)) domains.set(domain, [])
    domains.get(domain).push({ action, method: method.method })
  }

  const methodLines = []
  for (const [domain, entries] of [...domains.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    methodLines.push(`  ${quoteKey(domain)}: {`)
    for (const entry of entries.sort((a, b) => a.action.localeCompare(b.action))) {
      methodLines.push(`    ${quoteKey(entry.action)}: '${entry.method}',`)
    }
    methodLines.push('  },')
  }

  const contractLines = []
  for (const method of contract.methods) {
    contractLines.push(`  '${method.method}': { params: ${method.params ?? 'void'}; result: ${method.result} }`)
  }

  return `/* eslint-disable */
// 本文件由 scripts/gen-ipc-contract.mjs 生成；不要手工修改。

${contract.types.map((type) => type.declaration).join('\n\n')}

export const IPC_METHODS = {
${methodLines.join('\n')}
} as const

export interface SidecarContract {
${contractLines.join('\n')}
}

export type SidecarMethod = keyof SidecarContract
export type SidecarParams<M extends SidecarMethod> = SidecarContract[M]['params']
export type SidecarResult<M extends SidecarMethod> = SidecarContract[M]['result']
`
}

function quoteKey(key) {
  return /^[A-Za-z_$][\w$]*$/.test(key) ? key : JSON.stringify(key)
}

function toMethodKey(parts) {
  return parts
    .map((part, index) => index === 0 ? part : `${part[0].toUpperCase()}${part.slice(1)}`)
    .join('')
}
