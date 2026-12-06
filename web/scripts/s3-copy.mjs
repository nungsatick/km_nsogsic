// คัดลอกไฟล์ใน bucket ของ S3 (SeaweedFS) ออกเป็นโฟลเดอร์ หรือนำโฟลเดอร์กลับเข้า bucket
//
//   node scripts/s3-copy.mjs export <โฟลเดอร์>    อ่านจาก bucket เขียนลงโฟลเดอร์ (ไม่แก้ bucket)
//   node scripts/s3-copy.mjs import <โฟลเดอร์>    อัปโหลดเข้า bucket (สร้าง bucket ถ้ายังไม่มี ข้ามไฟล์ที่ขนาดเท่ากันแล้ว)
//
// อ่าน S3_ENDPOINT S3_BUCKET S3_ACCESS_KEY S3_SECRET_KEY จาก environment หรือไฟล์ ENV_FILE (ค่าเริ่มต้น .env)
// โฟลเดอร์ปลายทางมี media/<key> และ manifest.json (key ขนาด ชนิดไฟล์) ใช้ตรวจนับหลังย้าย
import {
  CreateBucketCommand,
  GetObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3'
import dotenv from 'dotenv'
import { createWriteStream } from 'node:fs'
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { pipeline } from 'node:stream/promises'

dotenv.config({ path: process.env.ENV_FILE || '.env', quiet: true })
const [mode, dir] = process.argv.slice(2)
if (!['export', 'import'].includes(mode) || !dir) {
  console.error('ใช้: node scripts/s3-copy.mjs export|import <โฟลเดอร์>')
  process.exit(2)
}
const { S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY, S3_SECRET_KEY } = process.env
if (!S3_ENDPOINT || !S3_BUCKET) {
  console.error('ไม่พบ S3_ENDPOINT หรือ S3_BUCKET')
  process.exit(2)
}
const s3 = new S3Client({
  endpoint: S3_ENDPOINT,
  region: 'us-east-1',
  forcePathStyle: true,
  credentials: { accessKeyId: S3_ACCESS_KEY || 'local', secretAccessKey: S3_SECRET_KEY || 'local' },
})
const Bucket = S3_BUCKET
const root = path.resolve(dir, 'media')

/** key ต้องไม่พาออกนอกโฟลเดอร์ media */
function fileOf(key) {
  const p = path.resolve(root, key)
  if (!key || key.startsWith('/') || !p.startsWith(root + path.sep)) throw new Error(`key ไม่ปลอดภัย: ${key}`)
  return p
}

async function listAll() {
  const out = []
  let ContinuationToken
  do {
    const r = await s3.send(new ListObjectsV2Command({ Bucket, ContinuationToken }))
    for (const o of r.Contents ?? []) out.push({ key: o.Key, size: o.Size ?? 0 })
    ContinuationToken = r.IsTruncated ? r.NextContinuationToken : undefined
  } while (ContinuationToken)
  return out
}

const total = (xs) => xs.reduce((a, x) => a + x.size, 0)
const mb = (n) => (n / 1048576).toFixed(1)

if (mode === 'export') {
  const objs = await listAll()
  const manifest = []
  for (const o of objs) {
    const file = fileOf(o.key)
    await mkdir(path.dirname(file), { recursive: true })
    const r = await s3.send(new GetObjectCommand({ Bucket, Key: o.key }))
    await pipeline(r.Body, createWriteStream(file))
    manifest.push({ key: o.key, size: o.size, type: r.ContentType ?? 'application/octet-stream' })
  }
  await writeFile(path.join(dir, 'manifest.json'), JSON.stringify({ bucket: Bucket, files: manifest }, null, 1))
  console.log(`ส่งออก ${manifest.length} ไฟล์ ${mb(total(manifest))} MB จาก bucket ${Bucket}`)
} else {
  const { files } = JSON.parse(await readFile(path.join(dir, 'manifest.json'), 'utf8'))
  // กุญแจของแอปบน server อาจไม่มีสิทธิ์ตรวจหรือสร้าง bucket (สร้างด้วย weed shell ไว้ก่อนแล้ว) จึงไม่หยุดที่ขั้นนี้
  const exists = await s3.send(new HeadBucketCommand({ Bucket })).then(() => true, () => false)
  if (!exists) {
    await s3.send(new CreateBucketCommand({ Bucket })).then(
      () => console.log(`สร้าง bucket ${Bucket}`),
      (e) => console.log(`สร้าง bucket ไม่ได้ (${e.name}) ลองอัปโหลดต่อ ถ้า bucket ยังไม่มีให้สร้างด้วย weed shell ก่อน`),
    )
  }
  let put = 0
  let skip = 0
  for (const f of files) {
    const file = fileOf(f.key)
    if ((await stat(file)).size !== f.size) throw new Error(`ขนาดไฟล์ไม่ตรง manifest: ${f.key}`)
    const head = await s3.send(new HeadObjectCommand({ Bucket, Key: f.key })).catch(() => null)
    if (head?.ContentLength === f.size) {
      skip++
      continue
    }
    await s3.send(new PutObjectCommand({ Bucket, Key: f.key, Body: await readFile(file), ContentType: f.type }))
    put++
  }
  const now = await listAll()
  const want = new Map(files.map((f) => [f.key, f.size]))
  const missing = [...want].filter(([k, s]) => !now.some((o) => o.key === k && o.size === s))
  console.log(`อัปโหลด ${put} ไฟล์ ข้าม ${skip} ไฟล์ (มีอยู่แล้ว) · ใน bucket ตอนนี้ ${now.length} ไฟล์ ${mb(total(now))} MB`)
  if (missing.length) {
    console.error(`ไม่พบใน bucket ${missing.length} ไฟล์ เช่น ${missing[0][0]}`)
    process.exit(1)
  }
  console.log('ตรวจครบ: ทุกไฟล์ใน manifest อยู่ใน bucket และขนาดตรง')
}
