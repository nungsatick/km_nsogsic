import config from '@payload-config'
import { getPayload } from 'payload'
import { ensureBucket } from '../lib/s3'
import { seed } from '../lib/seedData'

const payload = await getPayload({ config })
await ensureBucket()
payload.logger.info(`เพิ่มข้อมูลตั้งต้น ${await seed(payload)} รายการ`)
process.exit(0)
