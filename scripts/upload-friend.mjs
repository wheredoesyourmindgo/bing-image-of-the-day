#!/usr/bin/env node

/**
 * Uploads a friend's photos to Vercel Blob and prints `variants` entries ready
 * to paste into FRIENDS in src/lib/friends.ts.
 *
 *   node scripts/upload-friend.mjs <source-dir>
 *
 * Needs BLOB_READ_WRITE_TOKEN (e.g. `vercel env pull`). Use transparent PNGs:
 * their pixel size is read from the file so width/height come pre-filled;
 * side/pos/size are starting guesses to adjust per photo. Files already in the
 * store (same name) are skipped, so it's safe to re-run.
 */

import {readdirSync, readFileSync} from 'node:fs'
import path from 'node:path'
import {put, list} from '@vercel/blob'

const sourceDir = process.argv[2]

if (!sourceDir) {
  console.log('Usage: node scripts/upload-friend.mjs <source-dir>')
  process.exit(1)
}

const IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp'])

/** A PNG's pixel size, from its IHDR chunk; `undefined` for anything else. */
function pngSize(file) {
  const signature = '89504e470d0a1a0a'
  if (file.subarray(0, 8).toString('hex') !== signature) return undefined
  return {width: file.readUInt32BE(16), height: file.readUInt32BE(20)}
}

const files = readdirSync(sourceDir)
  .filter((name) => IMAGE_EXT.has(path.extname(name).toLowerCase()))
  .sort()

if (files.length === 0) {
  console.log(`No images found in ${sourceDir}`)
  process.exit(0)
}

const {blobs: existing} = await list()
const existingByPathname = new Map(existing.map((b) => [b.pathname, b]))

const entries = []
for (const name of files) {
  const file = readFileSync(path.join(sourceDir, name))
  let url
  const already = existingByPathname.get(name)
  if (already) {
    console.log(`skip (already uploaded): ${name}`)
    url = already.url
  } else {
    const blob = await put(name, file, {access: 'public'})
    console.log(`uploaded: ${name} -> ${blob.url}`)
    url = blob.url
  }
  if (path.extname(name).toLowerCase() !== '.png') {
    console.warn(`  warning: ${name} isn't a PNG, so it has no transparency`)
  }
  const size = pngSize(file)
  entries.push(
    [
      '      {',
      `        url: '${url}',`,
      `        width: ${size?.width ?? 'TODO'},`,
      `        height: ${size?.height ?? 'TODO'},`,
      `        side: 'bottom',`,
      '        pos: 15,',
      '        size: 25',
      '      }'
    ].join('\n')
  )
}

console.log('\nvariants entries for src/lib/friends.ts:\n')
console.log(entries.join(',\n'))
