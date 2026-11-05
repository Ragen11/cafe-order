import { Route, Routes } from 'react-router'
import { Shell } from './components/Shell'
import Cart from './pages/Cart'
import Home from './pages/Home'
import Menu from './pages/Menu'
import Order from './pages/Order'
import TableEntry from './pages/TableEntry'

export default function App() {
  return (
    <Shell>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/t/:token" element={<TableEntry />} />
        <Route path="/menu" element={<Menu />} />
        <Route path="/cart" element={<Cart />} />
        <Route path="/order/:publicToken" element={<Order />} />
        <Route path="*" element={<Home />} />
      </Routes>
    </Shell>
  )
}