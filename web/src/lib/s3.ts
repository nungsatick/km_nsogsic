import { CreateBucketCommand, HeadBucketCommand, S3Client } from '@aws-sdk/client-s3'

export const s3Config = () => ({
  endpoint: process.env.S3_ENDPOINT || '',
  region: 'us-east-1',
  forcePathStyle: true,
  credentials: { accessKeyId: process.env.S3_ACCESS_KEY || '', secretAccessKey: process.env.S3_SECRET_KEY || '' },
})

export async function ensureBucket() {
  const s3 = new S3Client(s3Config())
  const Bucket = process.env.S3_BUCKET
  try {
    await s3.send(new HeadBucketCommand({ Bucket }))
  } catch (e) {
    if ((e as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode !== 404) throw e
    await s3.send(new CreateBucketCommand({ Bucket }))
  }
}
