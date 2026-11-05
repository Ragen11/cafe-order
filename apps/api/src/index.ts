import { buildApp } from './app.js'
import { env } from './config.js'
import { startExpireOrdersJob } from './jobs/expire-orders.js'

const app = await buildApp()

const stopJob = startExpireOrdersJob(app.log)
app.addHook('onClose', async () => stopJob())

await app.listen({ port: env.PORT, host: '0.0.0.0' })