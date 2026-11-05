export type GatewayItem = {
  id: string
  name: string
  price: number
  quantity: number
}

export type CreateTransactionParams = {
  orderId: string
  grossAmount: number
  items: GatewayItem[]
  expiryMinutes: number
  finishUrl: string
}

export type CreateTransactionResult = {
  token: string
  redirectUrl: string
}

export interface PaymentGateway {
  createTransaction(params: CreateTransactionParams): Promise<CreateTransactionResult>
}

export function createMidtransGateway(opts: {
  serverKey: string
  isProduction: boolean
}): PaymentGateway {
  const baseUrl = opts.isProduction
    ? 'https://app.midtrans.com'
    : 'https://app.sandbox.midtrans.com'
  const auth = Buffer.from(`${opts.serverKey}:`).toString('base64')

  return {
    async createTransaction(params) {
      const res = await fetch(`${baseUrl}/snap/v1/transactions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Basic ${auth}`,
        },
        body: JSON.stringify({
          transaction_details: {
            order_id: params.orderId,
            gross_amount: params.grossAmount,
          },
          item_details: params.items.map((i) => ({
            id: i.id,
            name: i.name,
            price: i.price,
            quantity: i.quantity,
          })),
          expiry: { unit: 'minutes', duration: params.expiryMinutes },
          callbacks: { finish: params.finishUrl },
        }),
        signal: AbortSignal.timeout(10_000),
      })

      const data = (await res.json().catch(() => null)) as {
        token?: string
        redirect_url?: string
      } | null

      if (!res.ok || !data?.token || !data.redirect_url) {
        throw new Error(`Midtrans menolak permintaan (HTTP ${res.status}): ${JSON.stringify(data)}`)
      }
      return { token: data.token, redirectUrl: data.redirect_url }
    },
  }
}