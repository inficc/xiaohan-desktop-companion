// Fetch the two npm packages that make up the dsh-pet-live2d 3.7.0 base.
// Streams to disk, verifies the registry's SRI hash, then extracts with tar.
import { createHash } from 'node:crypto'
import { createWriteStream, existsSync, mkdirSync, readFileSync, renameSync, statSync } from 'node:fs'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'upstream')
const packages = [
  ['dsh-pet-live2d', '3.7.0'],
  ['dsh-pet-live2d-desktop-win32-x64', '3.7.0'],
]

function sha512(file) {
  return createHash('sha512').update(readFileSync(file)).digest('base64')
}

for (const [name, version] of packages) {
  const metaRes = await fetch(`https://registry.npmjs.org/${name}/${version}`, {
    signal: AbortSignal.timeout(30000),
  })
  if (!metaRes.ok) throw new Error(`metadata ${name}: ${metaRes.status}`)
  const meta = await metaRes.json()
  const tgz = path.join(root, `${name}-${version}.tgz`)
  const part = `${tgz}.part`
  console.log(`\n[${name}] metadata ok; tarball ${meta.dist.tarball}; unpacked ${meta.dist.unpackedSize}`)

  if (!existsSync(tgz)) {
    const res = await fetch(meta.dist.tarball, { signal: AbortSignal.timeout(900000) })
    if (!res.ok) throw new Error(`tarball ${name}: ${res.status}`)
    let received = 0
    let lastLog = 0
    const source = Readable.fromWeb(res.body)
    source.on('data', (chunk) => {
      received += chunk.length
      if (received - lastLog > 1024 * 1024) {
        lastLog = received
        console.log(`  ${name}: ${(received / 1048576).toFixed(1)} MiB`)
      }
    })
    await pipeline(source, createWriteStream(part))
    renameSync(part, tgz)
  }
  const bytes = statSync(tgz).size
  const actual = sha512(tgz)
  const expected = String(meta.dist.integrity || '').replace(/^sha512-/, '')
  if (expected && actual !== expected) throw new Error(`integrity mismatch for ${name}`)
  console.log(`  ${name}: ${bytes} bytes, integrity ${actual === expected ? 'OK' : 'not provided'}`)

  // Node's spawnSync is blocked by this session's Windows sandbox (EPERM), so
  // extraction is done from PowerShell with tar.exe after this script finishes.
  console.log(`  ready -> ${tgz}`)
}
