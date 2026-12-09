// คัดลอกไฟล์ใน bucket ของ S3 (SeaweedFS) ออกเป็นโฟลเดอร์ หรือนำโฟลเดอร์กลับเข้า bucket
//
//   node scripts/s3-copy.mjs export <โฟลเดอร์>    อ่านจาก bucket เขียนลงโฟลเดอร์ (ไม่แก้ bucket)
//   node scripts/s3-copy.mjs import <โฟลเดอร์>    อัปโหลดเข้า bucket (สร้าง bucket ถ้ายังไม่มี ข้ามไฟล์ที่ SHA-256 ตรงกัน)
//
// อ่าน S3_ENDPOINT S3_BUCKET S3_ACCESS_KEY S3_SECRET_KEY จาก environment หรือไฟล์ ENV_FILE (ค่าเริ่มต้น .env)
// โฟลเดอร์ปลายทางมี media/<key> และ manifest.json (key ขนาด ชนิดไฟล์ และ SHA-256)
import {
  CreateBucketCommand,
  GetObjectCommand,
  HeadBucketCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3'
import dotenv from 'dotenv'
import { createHash } from 'node:crypto'
import { createReadStream, createWriteStream } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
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
  requestChecksumCalculation: 'WHEN_REQUIRED',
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

async function fingerprint(stream) {
  const hash = createHash('sha256')
  let size = 0
  for await (const chunk of stream) {
    hash.update(chunk)
    size += chunk.length
  }
  return { size, sha256: hash.digest('hex') }
}

async function matchesBucket(file) {
  let object
  try {
    object = await s3.send(new GetObjectCommand({ Bucket, Key: file.key }))
  } catch (error) {
    if (error.name === 'NoSuchKey' || error.name === 'NotFound' || error.$metadata?.httpStatusCode === 404) return false
    throw error
  }
  if (object.ContentLength != null && object.ContentLength !== file.size) {
    object.Body.destroy()
    return false
  }
  const actual = await fingerprint(object.Body)
  return actual.size === file.size && actual.sha256 === file.sha256
}

async function readManifest() {
  const manifest = JSON.parse(await readFile(path.join(dir, 'manifest.json'), 'utf8'))
  if (!Array.isArray(manifest.files) || (manifest.version !== undefined && manifest.version !== 2)) {
    throw new Error('manifest.json มีรูปแบบหรือเวอร์ชันที่ไม่รองรับ')
  }

  // ตรวจไฟล์ทั้งหมดก่อนแตะ bucket เพื่อให้ชุดสำรองที่เสียหายหยุดก่อนเริ่มกู้คืน
  const files = []
  let legacy = false
  for (const entry of manifest.files) {
    const file = fileOf(entry.key)
    const actual = await fingerprint(createReadStream(file))
    if (actual.size !== entry.size) throw new Error(`ขนาดไฟล์ไม่ตรง manifest: ${entry.key}`)
    if (manifest.version === undefined && entry.sha256 === undefined) {
      legacy = true // import_data.sh ตรวจ SHA256SUMS ของชุดสำรองรุ่นเก่าก่อนมาถึงขั้นนี้
    } else if (!/^[a-f0-9]{64}$/.test(entry.sha256) || actual.sha256 !== entry.sha256) {
      throw new Error(`SHA-256 ของไฟล์สำรองไม่ตรง manifest: ${entry.key}`)
    }
    files.push({ ...entry, file, sha256: actual.sha256 })
  }
  if (legacy) console.warn('manifest รุ่นเก่าไม่มี SHA-256 ครบทุกไฟล์ ใช้ไฟล์สำรองในเครื่องเป็นต้นฉบับสำหรับเทียบกับ bucket')
  return files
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
    const actual = await fingerprint(createReadStream(file))
    if (actual.size !== o.size) throw new Error(`ขนาดไฟล์เปลี่ยนระหว่างส่งออก: ${o.key}`)
    manifest.push({ key: o.key, type: r.ContentType ?? 'application/octet-stream', ...actual })
  }
  await writeFile(path.join(dir, 'manifest.json'), JSON.stringify({ version: 2, bucket: Bucket, files: manifest }, null, 1))
  console.log(`ส่งออก ${manifest.length} ไฟล์ ${mb(total(manifest))} MB จาก bucket ${Bucket}`)
} else {
  const files = await readManifest()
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
    if (await matchesBucket(f)) {
      skip++
      continue
    }
    await s3.send(new PutObjectCommand({
      Bucket,
      Key: f.key,
      Body: createReadStream(f.file),
      ContentLength: f.size,
      ContentType: f.type,
    }))
    if (!(await matchesBucket(f))) throw new Error(`SHA-256 หรือขนาดไฟล์ใน bucket ไม่ตรงหลังอัปโหลด: ${f.key}`)
    put++
  }
  console.log(`อัปโหลด ${put} ไฟล์ ข้าม ${skip} ไฟล์ (เนื้อหาตรงกันแล้ว)`)
  console.log(`ตรวจครบ: ${files.length} ไฟล์ใน bucket มีขนาดและ SHA-256 ตรงกับไฟล์สำรอง`)
}
