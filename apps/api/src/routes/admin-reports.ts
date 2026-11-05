import type { FastifyPluginAsync } from 'fastify'
import { z } from 'zod'
import { reportRange } from '../lib/dates.js'
import { buildTables, toCsv, toXlsx } from '../services/report-export.js'
import { buildSummary, listTransactions, loadExport } from '../services/reports.service.js'

const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)

const rangeQuery = z.object({
  from: dateSchema.optional(),
  to: dateSchema.optional(),
})

const transactionsQuery = rangeQuery.extend({
  status: z.enum(['paid', 'unpaid', 'failed', 'expired', 'refunded']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
})

const csvQuery = rangeQuery.extend({
  type: z.enum(['transactions', 'items', 'products']).default('transactions'),
})

const CSV_NAMES = { transactions: 'transaksi', items: 'item', products: 'produk' } as const

export const adminReportRoutes: FastifyPluginAsync = async (app) => {
  app.get('/reports/summary', async (request) => {
    const { from, to } = rangeQuery.parse(request.query)
    return buildSummary(reportRange(from, to))
  })

  app.get('/reports/transactions', async (request) => {
    const { from, to, status, page, limit } = transactionsQuery.parse(request.query)
    return listTransactions({ range: reportRange(from, to), status, page, limit })
  })

  app.get('/reports/export.xlsx', async (request, reply) => {
    const { from, to } = rangeQuery.parse(request.query)
    const range = reportRange(from, to)

    const [data, summary] = await Promise.all([loadExport(range), buildSummary(range)])
    const file = await toXlsx(summary, buildTables(data))

    reply.header('Content-Type', XLSX_TYPE)
    reply.header(
      'Content-Disposition',
      `attachment; filename="laporan-4senz-${range.from}_${range.to}.xlsx"`,
    )
    return reply.send(file)
  })

  app.get('/reports/export.csv', async (request, reply) => {
    const { from, to, type } = csvQuery.parse(request.query)
    const range = reportRange(from, to)

    const tables = buildTables(await loadExport(range))
    const csv = toCsv(tables[type])

    reply.header('Content-Type', 'text/csv; charset=utf-8')
    reply.header(
      'Content-Disposition',
      `attachment; filename="4senz-${CSV_NAMES[type]}-${range.from}_${range.to}.csv"`,
    )
    return reply.send(csv)
  })
}