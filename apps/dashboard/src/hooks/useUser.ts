import { useOutletContext } from 'react-router'
import type { User } from '../lib/types'

// Dipakai di halaman yang sudah dilindungi RequireAuth, jadi pengguna pasti ada
export const useUser = () => useOutletContext<User>()