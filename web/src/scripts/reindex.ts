import config from '@payload-config'
import { getPayload } from 'payload'
import { reindex } from '../lib/search'

const payload = await getPayload({ config })
try {
  payload.logger.info(`สร้างดัชนีค้นหาใหม่ ${await reindex(payload)} เรื่อง`)
  process.exit(0)
} catch (e) {
  payload.logger.error(`สร้างดัชนีไม่สำเร็จ: ${(e as Error).message}`)
  process.exit(1)
}
