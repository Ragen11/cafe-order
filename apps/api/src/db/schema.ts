import { sql } from 'drizzle-orm'
import {
  pgTable,
  pgEnum,
  pgSequence,
  integer,
  varchar,
  text,
  boolean,
  timestamp,
  jsonb,
  index,
} from 'drizzle-orm/pg-core'

// ---------- Enum ----------
export const userRole = pgEnum('user_role', ['admin', 'cashier'])
export const orderStatus = pgEnum('order_status', [
  'pending',
  'confirmed',
  'completed',
  'cancelled',
])
export const orderPaymentStatus = pgEnum('order_payment_status', [
  'unpaid',
  'paid',
  'failed',
  'expired',
  'refunded',
])
export const paymentStatus = pgEnum('payment_status', [
  'pending',
  'success',
  'failed',
  'expired',
  'refunded',
])

// ---------- Sequence untuk nomor order (ORD-00001) ----------
export const orderNumberSeq = pgSequence('order_number_seq', { startWith: 1 })

// ---------- Kolom waktu yang dipakai bersama ----------
const timestamps = {
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
}

// ---------- users: admin dan kasir ----------
export const users = pgTable('users', {
  id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
  name: varchar('name', { length: 100 }).notNull(),
  email: varchar('email', { length: 150 }).notNull().unique(),
  password: varchar('password', { length: 255 }).notNull(),
  role: userRole('role').notNull(),
  isActive: boolean('is_active').notNull().default(true),
  ...timestamps,
})

// ---------- sessions: sesi login admin dan kasir ----------
export const sessions = pgTable(
  'sessions',
  {
    id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: varchar('token_hash', { length: 64 }).notNull().unique(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('idx_sessions_user_id').on(t.userId),
    index('idx_sessions_expires_at').on(t.expiresAt),
  ],
)

// ---------- tables: meja + token QR ----------
export const cafeTables = pgTable('tables', {
  id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
  tableNumber: varchar('table_number', { length: 10 }).notNull().unique(),
  token: varchar('token', { length: 64 }).notNull().unique(),
  isActive: boolean('is_active').notNull().default(true),
  ...timestamps,
})

// ---------- categories ----------
export const categories = pgTable('categories', {
  id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
  name: varchar('name', { length: 100 }).notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true),
  ...timestamps,
})

// ---------- products ----------
export const products = pgTable(
  'products',
  {
    id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
    categoryId: integer('category_id')
      .notNull()
      .references(() => categories.id),
    name: varchar('name', { length: 150 }).notNull(),
    description: text('description'),
    price: integer('price').notNull(),
    image: varchar('image', { length: 255 }),
    isAvailable: boolean('is_available').notNull().default(true),
    sortOrder: integer('sort_order').notNull().default(0),
    ...timestamps,
  },
  (t) => [index('idx_products_category_id').on(t.categoryId)],
)

// ---------- product_variant_groups: "Ukuran", "Suhu" ----------
export const productVariantGroups = pgTable('product_variant_groups', {
  id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
  productId: integer('product_id')
    .notNull()
    .references(() => products.id, { onDelete: 'cascade' }),
  name: varchar('name', { length: 100 }).notNull(),
  isRequired: boolean('is_required').notNull().default(true),
  sortOrder: integer('sort_order').notNull().default(0),
})

// ---------- product_variants: "S", "L", "Hot", "Ice" ----------
export const productVariants = pgTable('product_variants', {
  id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
  variantGroupId: integer('product_variant_group_id')
    .notNull()
    .references(() => productVariantGroups.id, { onDelete: 'cascade' }),
  name: varchar('name', { length: 100 }).notNull(),
  priceAdjustment: integer('price_adjustment').notNull().default(0),
  isAvailable: boolean('is_available').notNull().default(true),
  sortOrder: integer('sort_order').notNull().default(0),
})

// ---------- orders ----------
export const orders = pgTable(
  'orders',
  {
    id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
    orderNumber: varchar('order_number', { length: 20 }).notNull().unique(),
    publicToken: varchar('public_token', { length: 64 })
      .notNull()
      .unique()
      .default(sql`replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')`),
    tableId: integer('table_id')
      .notNull()
      .references(() => cafeTables.id),
    tableNumberSnapshot: varchar('table_number_snapshot', { length: 10 }).notNull(),
    subtotal: integer('subtotal').notNull(),
    total: integer('total').notNull(),
    status: orderStatus('status').notNull().default('pending'),
    paymentStatus: orderPaymentStatus('payment_status').notNull().default('unpaid'),
    notes: text('notes'),
    ...timestamps,
  },
  (t) => [
    index('idx_orders_status').on(t.status),
    index('idx_orders_payment_status').on(t.paymentStatus),
    index('idx_orders_created_at').on(t.createdAt),
  ],
)

// ---------- order_items: snapshot harga dan varian ----------
export const orderItems = pgTable(
  'order_items',
  {
    id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
    orderId: integer('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    productId: integer('product_id').references(() => products.id, {
      onDelete: 'set null',
    }),
    productNameSnapshot: varchar('product_name_snapshot', { length: 150 }).notNull(),
    priceSnapshot: integer('price_snapshot').notNull(),
    variantSnapshot: jsonb('variant_snapshot').$type<Record<string, string>>(),
    priceAdjustmentSnapshot: integer('price_adjustment_snapshot').notNull().default(0),
    quantity: integer('quantity').notNull(),
    subtotal: integer('subtotal').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('idx_order_items_order_id').on(t.orderId)],
)

// ---------- payments ----------
export const payments = pgTable('payments', {
  id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
  orderId: integer('order_id')
    .notNull()
    .unique()
    .references(() => orders.id),
  gateway: varchar('gateway', { length: 50 }).notNull(),
  gatewayOrderId: varchar('gateway_order_id', { length: 100 }).notNull().unique(),
  snapToken: varchar('snap_token', { length: 255 }),
  redirectUrl: varchar('redirect_url', { length: 500 }),
  paymentReference: varchar('payment_reference', { length: 200 }),
  paymentMethod: varchar('payment_method', { length: 50 }),
  amount: integer('amount').notNull(),
  status: paymentStatus('status').notNull().default('pending'),
  paidAt: timestamp('paid_at', { withTimezone: true }),
  rawResponse: jsonb('raw_response'),
  ...timestamps,
})