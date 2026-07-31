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
  const contract = JSON.parse(extractContractJson(raw))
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

// `dotnet run` 的 MSBuild 控制台日志会把 NuGet 审计警告（NU1903 等）、还原摘要
// 等写入 stdout，导致整段 stdout 不是合法 JSON。这里按花括号配对从输出中提取
// 第一个完整的顶层 JSON 对象，忽略前导/尾随的非 JSON 噪声行。
function extractContractJson(output) {
  const start = output.indexOf('{')
  if (start === -1) {
    throw new Error('未在 sidecar 输出中找到 IPC 契约 JSON。原始输出：\n' + output)
  }
  let depth = 0
  let inString = false
  let escape = false
  for (let i = start; i < output.length; i++) {
    const ch = output[i]
    if (inString) {
      if (escape) {
        escape = false
      } else if (ch === '\\') {
        escape = true
      } else if (ch === '"') {
        inString = false
      }
      continue
    }
    if (ch === '"') {
      inString = true
    } else if (ch === '{') {
      depth++
    } else if (ch === '}') {
      depth--
      if (depth === 0) {
        return output.slice(start, i + 1)
      }
    }
  }
  throw new Error('sidecar 输出中的 IPC 契约 JSON 不完整（花括号未闭合）。原始输出：\n' + output)
}

function quoteKey(key) {
  return /^[A-Za-z_$][\w$]*$/.test(key) ? key : JSON.stringify(key)
}

function toMethodKey(parts) {
  return parts
    .map((part, index) => index === 0 ? part : `${part[0].toUpperCase()}${part.slice(1)}`)
    .join('')
}
