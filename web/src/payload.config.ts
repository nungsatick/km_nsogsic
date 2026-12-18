import { postgresAdapter } from '@payloadcms/db-postgres'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import { s3Storage } from '@payloadcms/storage-s3'
import { th } from '@payloadcms/translations/languages/th'
import path from 'path'
import { buildConfig } from 'payload'
import sharp from 'sharp'
import { fileURLToPath } from 'url'
import { ApiTokens } from './collections/ApiTokens'
import { AuditLogs } from './collections/AuditLogs'
import { SourceRefs } from './collections/SourceRefs'
import { Categories } from './collections/Categories'
import { Invites } from './collections/Invites'
import { Knowledge } from './collections/Knowledge'
import { Media } from './collections/Media'
import { SearchLogs } from './collections/SearchLogs'
import { Ratings } from './collections/Ratings'
import { Synonyms } from './collections/Synonyms'
import { Templates } from './collections/Templates'
import { Units } from './collections/Units'
import { Users } from './collections/Users'
import { ViewEvents, ViewStats } from './collections/Views'
import { s3Config } from './lib/s3'

const dirname = path.dirname(fileURLToPath(import.meta.url))

export default buildConfig({
  admin: {
    user: Users.slug,
    dateFormat: 'd MMM yo HH:mm' /* yo = ปี พ.ศ. ดู patches/date-fns */,
    importMap: { baseDir: dirname },
    meta: { titleSuffix: ' · หลังบ้าน KM', icons: [{ rel: 'icon', type: 'image/svg+xml', url: '/icon.svg' }] },
    avatar: { Component: '/components/admin/UserBadge#UserBadge' },
    components: {
      graphics: { Logo: '/components/Icon#AdminLogo', Icon: '/components/Icon#AdminIcon' },
      providers: ['/components/admin/Fonts#Fonts'],
      beforeNavLinks: ['/components/admin/Nav#NavTop'],
      afterNavLinks: ['/components/admin/Nav#NavBottom'],
      views: {
        dashboard: { Component: '/components/admin/Dashboard#Dashboard' },
        stats: { Component: '/components/admin/Stats#Stats', path: '/stats', meta: { title: 'สถิติ' } },
        trash: { Component: '/components/admin/Trash#Trash', path: '/trash', meta: { title: 'ถังขยะ' } },
      },
    },
  },
  collections: [Knowledge, SourceRefs, Ratings, ViewStats, ViewEvents, SearchLogs, Media, Categories, Units, Templates, Synonyms, Users, Invites, ApiTokens, AuditLogs].map((c) => ({
    ...c,
    admin: { ...c.admin, hideAPIURL: true, pagination: { defaultLimit: 50, ...c.admin?.pagination } },
  })),
  editor: lexicalEditor(),
  i18n: {
    supportedLanguages: { th },
    fallbackLanguage: 'th',
    translations: {
      th: {
        general: {
          aboutToRestoreAsDraft: 'กู้คืน {{label}} <1>{{title}}</1> กลับสู่สถานะก่อนย้ายลงถังขยะหรือไม่?',
          aboutToRestoreAsDraftCount: 'กู้คืน {{label}} {{count}} รายการกลับสู่สถานะก่อนย้ายลงถังขยะ',
        },
      },
    },
  },
  graphQL: { disable: true },
  telemetry: false,
  serverURL: process.env.APP_URL,
  secret: process.env.PAYLOAD_SECRET || '',
  typescript: { outputFile: path.resolve(dirname, 'payload-types.ts') },
  db: postgresAdapter({
    push: false, // เปลี่ยนโครงสร้างผ่าน migration เท่านั้น
    migrationDir: path.resolve(dirname, 'migrations'),
    pool: { connectionString: process.env.DATABASE_URL || '' },
  }),
  sharp,
  upload: { limits: { fileSize: 500 * 1024 * 1024 } },
  plugins: [
    s3Storage({
      collections: { media: true }, // ไฟล์ส่งผ่าน Payload เพื่อให้ตรวจสิทธิ์ทุกครั้ง
      bucket: process.env.S3_BUCKET || '',
      config: s3Config(),
    }),
  ],
})
