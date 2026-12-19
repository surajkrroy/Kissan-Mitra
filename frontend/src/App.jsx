
import { BrowserRouter, Routes, Route, Link } from 'react-router-dom'
import Navbar from './components/Navbar'
import Home from './pages/Home'
import Marketplace from './pages/Marketplace'
import ProductDetails from './pages/ProductDetails'
import Cart from './pages/Cart'
import Checkout from './pages/Checkout'
import Orders from './pages/Orders'
import OrderTracking from './pages/OrderTracking'
import Login from './pages/Login'
import Register from './pages/Register'
import FarmerDashboard from './pages/FarmerDashboard'

function MandiPrices() {
  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />

      <div className="max-w-7xl mx-auto px-6 py-16">
        <h1 className="text-4xl font-bold text-green-700">
          Mandi Prices
        </h1>

        <p className="mt-3 text-gray-600">
          Check current mandi prices.
        </p>
      </div>
    </div>
  )
}

function About() {
  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />

      <div className="max-w-7xl mx-auto px-6 py-16">
        <h1 className="text-4xl font-bold text-green-700">
          About Kissan Mitra
        </h1>

        <p className="mt-3 text-gray-600">
          Connecting farmers and buyers directly.
        </p>
      </div>
    </div>
  )
}



function NotFound() {
  return <div className="min-h-screen bg-gray-50"><Navbar /><main className="mx-auto max-w-3xl px-6 py-20 text-center"><h1 className="text-3xl font-bold">Page not found</h1><Link className="mt-5 inline-block text-green-700 underline" to="/">Return home</Link></main></div>
}

function App() {
  return (
    <BrowserRouter>
      <Routes>

        <Route path="/" element={<Home />} />

        <Route
          path="/marketplace"
          element={
            <>
              <Navbar />
              <Marketplace />
            </>
          }
        />

        <Route
          path="/product/:id"
          element={
            <>
              <Navbar />
              <ProductDetails />
            </>
          }
        />

        <Route
          path="/cart"
          element={
            <>
              <Navbar />
              <Cart />
            </>
          }
        />

        <Route
            path="/orders"
           element={
              <>
                  <Navbar />
                  <Orders />
              </>
           }
        />

        <Route
            path="/order-tracking"
            element={
              <>
                 <Navbar />
                 <OrderTracking />
              </>
           }
         />

        <Route
           path="/checkout"
           element={
             <>
                <Navbar />
                <Checkout />
             </>
            }
          />

        <Route path="/mandi-prices" element={<MandiPrices />} />

        <Route path="/about" element={<About />} />

        <Route path="/login" element={<Login />} />

        <Route path="/register" element={<Register />} />

        <Route path="/farmer/dashboard" element={<FarmerDashboard />} />
        <Route path="*" element={<NotFound />} />

      </Routes>
    </BrowserRouter>
  )
}

export default App