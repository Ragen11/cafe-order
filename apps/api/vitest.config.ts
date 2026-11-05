import { defineConfig } from 'vitest/config'

const TEST_DATABASE_URL = 'postgres://cafe:cafe@127.0.0.1:5434/cafe_order_test'

// Diatur di sini supaya terbaca oleh globalSetup (proses utama) dan semua worker test
process.env.DATABASE_URL = TEST_DATABASE_URL

export default defineConfig({
  test: {
    env: { 
        ORDER_RATE_LIMIT_MAX: '1000',
        LOGIN_RATE_LIMIT_MAX: '1000',
        RATE_LIMIT_MAX: '100000',
        MIDTRANS_SERVER_KEY: 'SB-Mid-server-unit-test-key',
        BCRYPT_ROUNDS: '4',
     },
    globalSetup: ['./src/test/global-setup.ts'],
    fileParallelism: false,
  },
})