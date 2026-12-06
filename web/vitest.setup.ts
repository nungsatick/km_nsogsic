import dotenv from 'dotenv'

// ทดสอบในฐาน bucket และ realm แยกเสมอ (สร้างด้วย python scripts/keycloak_setup.py km-test)
dotenv.config({ path: '.env.test', override: true })
if (!process.env.DATABASE_URL?.endsWith('/km_test')) throw new Error('ฐานทดสอบต้องชื่อ km_test')
