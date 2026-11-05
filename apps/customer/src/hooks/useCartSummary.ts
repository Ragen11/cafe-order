import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { resolveCart } from '../lib/cart'
import { menuQuery } from '../lib/queries'
import { useCart } from '../stores/cart'

export function useCartSummary() {
  const lines = useCart((state) => state.lines)
  const { data, isPending, isError, error, refetch } = useQuery(menuQuery)
  const summary = useMemo(() => resolveCart(lines, data), [lines, data])

  return { ...summary, isPending, isError, error, refetch }
}