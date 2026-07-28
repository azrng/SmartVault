// 由 build/icon.svg 生成 1024x1024 PNG，供 electron-builder 转为各平台图标。
import sharp from 'sharp'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const svgPath = fileURLToPath(new URL('../build/icon.svg', import.meta.url))
const outPath = fileURLToPath(new URL('../build/icon.png', import.meta.url))
const svg = readFileSync(svgPath)
await sharp(svg, { density: 384 }).resize(1024, 1024).png().toFile(outPath)
console.log('✓ build/icon.png (1024x1024) 已生成')
