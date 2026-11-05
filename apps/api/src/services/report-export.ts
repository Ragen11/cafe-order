import ExcelJS from 'exceljs'
import type { Row, Workbook } from 'exceljs'
import { jakartaDateTime } from '../lib/dates.js'
import type { loadExport, ReportSummary } from './reports.service.js'

type ExportData = Awaited<ReturnType<typeof loadExport>>
type Cell = string | number | null
type Column = { header: string; key: string; width: number; money?: boolean }

export type Table = { name: string; columns: Column[]; rows: Record<string, Cell>[] }

const METHOD_LABELS: Record<string, string> = {
  qris: 'QRIS',
  gopay: 'GoPay',
  shopeepay: 'ShopeePay',
  bank_transfer: 'Transfer bank',
  echannel: 'Mandiri Bill',
  credit_card: 'Kartu kredit',
}

const STATUS_LABELS: Record<string, string> = {
  paid: 'Dibayar',
  refunded: 'Dikembalikan',
}

export const methodLabel = (method: string | null) =>
  method ? (METHOD_LABELS[method] ?? method) : 'Tidak diketahui'

const variantsText = (variants: Record<string, string> | null) =>
  variants
    ? Object.entries(variants)
        .map(([group, value]) => `${group} ${value}`)
        .join(', ')
    : ''

// Tiga tabel yang sama dipakai untuk CSV dan untuk sheet Excel
export function buildTables(data: ExportData) {
  const transactions: Table = {
    name: 'Transaksi',
    columns: [
      { header: 'Tanggal bayar', key: 'date', width: 14 },
      { header: 'Jam bayar', key: 'time', width: 11 },
      { header: 'No. pesanan', key: 'order', width: 14 },
      { header: 'Meja', key: 'table', width: 8 },
      { header: 'Metode bayar', key: 'method', width: 16 },
      { header: 'Status', key: 'status', width: 14 },
      { header: 'Subtotal', key: 'subtotal', width: 14, money: true },
      { header: 'Total', key: 'total', width: 14, money: true },
      { header: 'Catatan pelanggan', key: 'notes', width: 32 },
      { header: 'Referensi pembayaran', key: 'reference', width: 40 },
    ],
    rows: data.orderRows.map((row) => {
      const at = jakartaDateTime(row.paidAt ?? row.createdAt)
      return {
        date: at.date,
        time: at.time,
        order: row.orderNumber,
        table: row.tableNumber,
        method: methodLabel(row.paymentMethod),
        status: STATUS_LABELS[row.paymentStatus] ?? row.paymentStatus,
        subtotal: row.subtotal,
        total: row.total,
        notes: row.notes ?? '',
        reference: row.paymentReference ?? '',
      }
    }),
  }

  const items: Table = {
    name: 'Item',
    columns: [
      { header: 'Tanggal bayar', key: 'date', width: 14 },
      { header: 'No. pesanan', key: 'order', width: 14 },
      { header: 'Produk', key: 'product', width: 28 },
      { header: 'Varian', key: 'variants', width: 26 },
      { header: 'Jumlah', key: 'quantity', width: 9 },
      { header: 'Harga dasar', key: 'base', width: 13, money: true },
      { header: 'Tambahan varian', key: 'adjustment', width: 16, money: true },
      { header: 'Harga satuan', key: 'unit', width: 13, money: true },
      { header: 'Subtotal', key: 'subtotal', width: 14, money: true },
    ],
    rows: data.itemRows.map((row) => ({
      date: jakartaDateTime(row.paidAt ?? row.createdAt).date,
      order: row.orderNumber,
      product: row.name,
      variants: variantsText(row.variants),
      quantity: row.quantity,
      base: row.basePrice,
      adjustment: row.adjustment,
      unit: row.basePrice + row.adjustment,
      subtotal: row.subtotal,
    })),
  }

  const products: Table = {
    name: 'Produk terlaris',
    columns: [
      { header: 'Produk', key: 'product', width: 32 },
      { header: 'Jumlah terjual', key: 'quantity', width: 16 },
      { header: 'Pendapatan', key: 'revenue', width: 16, money: true },
    ],
    rows: data.products.map((row) => ({
      product: row.name,
      quantity: row.quantity,
      revenue: row.revenue,
    })),
  }

  return { transactions, items, products }
}

// Sel teks yang diawali = + - @ dianggap rumus oleh Excel saat file CSV dibuka.
// Catatan pelanggan bisa berisi apa saja, jadi sel semacam itu diberi awalan ' supaya tetap teks.
function csvCell(value: Cell) {
  if (value === null) return ''
  if (typeof value === 'number') return String(value)

  const text = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

// BOM di awal supaya Excel membaca huruf (misalnya nama produk) sebagai UTF-8
export function toCsv(table: Table) {
  const lines = [
    table.columns.map((column) => csvCell(column.header)),
    ...table.rows.map((row) => table.columns.map((column) => csvCell(row[column.key] ?? null))),
  ].map((cells) => cells.join(','))

  return `\uFEFF${lines.join('\r\n')}\r\n`
}

const bold = (row: Row) => {
  row.font = { bold: true }
}

function addSummarySheet(workbook: Workbook, summary: ReportSummary) {
  const sheet = workbook.addWorksheet('Ringkasan')
  sheet.columns = [{ width: 36 }, { width: 22 }, { width: 22 }]

  const title = sheet.addRow(['Laporan penjualan 4Senz'])
  title.font = { bold: true, size: 14 }
  sheet.addRow(['Periode', `${summary.range.from} sampai ${summary.range.to}`])
  sheet.addRow([])

  const money = (label: string, value: number) => {
    sheet.addRow([label, value]).getCell(2).numFmt = '#,##0'
  }
  money('Total pendapatan (Rp)', summary.totals.revenue)
  sheet.addRow(['Jumlah pesanan dibayar', summary.totals.orders])
  sheet.addRow(['Jumlah produk terjual', summary.totals.itemsSold])
  money('Rata-rata nilai pesanan (Rp)', summary.totals.averageOrder)
  sheet.addRow(['Pesanan dikembalikan', summary.refunds.orders])
  money('Nilai pesanan dikembalikan (Rp)', summary.refunds.amount)
  sheet.addRow([])

  bold(sheet.addRow(['Per metode bayar']))
  bold(sheet.addRow(['Metode', 'Pesanan', 'Pendapatan (Rp)']))
  for (const method of summary.byPaymentMethod) {
    const row = sheet.addRow([methodLabel(method.method), method.orders, method.revenue])
    row.getCell(3).numFmt = '#,##0'
  }
  sheet.addRow([])

  bold(sheet.addRow(['Per hari']))
  bold(sheet.addRow(['Tanggal', 'Pesanan', 'Pendapatan (Rp)']))
  for (const day of summary.daily) {
    const row = sheet.addRow([day.date, day.orders, day.revenue])
    row.getCell(3).numFmt = '#,##0'
  }
  sheet.addRow([])

  sheet.addRow([
    'Catatan: pendapatan adalah pesanan berstatus dibayar. Pesanan yang dikembalikan tidak dihitung sebagai pendapatan. Tanggal mengikuti waktu pembayaran (WIB).',
  ])
}

function addTableSheet(workbook: Workbook, table: Table) {
  const sheet = workbook.addWorksheet(table.name)
  sheet.columns = table.columns.map((column) => ({
    header: column.header,
    key: column.key,
    width: column.width,
    style: column.money ? { numFmt: '#,##0' } : {},
  }))
  sheet.addRows(table.rows)

  sheet.getRow(1).font = { bold: true }
  sheet.views = [{ state: 'frozen', ySplit: 1 }]
  sheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: table.columns.length },
  }
}

export async function toXlsx(summary: ReportSummary, tables: ReturnType<typeof buildTables>) {
  const workbook = new ExcelJS.Workbook()
  workbook.creator = '4Senz'
  workbook.created = new Date()

  addSummarySheet(workbook, summary)
  for (const table of [tables.transactions, tables.items, tables.products]) {
    addTableSheet(workbook, table)
  }

  const buffer = await workbook.xlsx.writeBuffer()
  return Buffer.from(buffer as unknown as ArrayBuffer)
}