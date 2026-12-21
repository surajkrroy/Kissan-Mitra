async function loadCheckout() {
  if (window.Razorpay) return
  await new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://checkout.razorpay.com/v1/checkout.js'
    const failed = () => {
      clearTimeout(timer)
      script.remove()
      reject(Error('Razorpay could not load. Check your connection and retry the same checkout.'))
    }
    const timer = setTimeout(failed, 15000)
    script.onerror = failed
    script.onload = () => {
      clearTimeout(timer)
      resolve()
    }
    document.head.appendChild(script)
  })
}

export async function openTestCheckout(options, total) {
  if (!options.key?.startsWith('rzp_test_') || options.currency !== 'INR' ||
      options.amount !== Math.round(total * 100)) throw Error('Review the test amount and cart before retrying.')
  await loadCheckout()
  return new Promise((resolve, reject) => {
    const gateway = new window.Razorpay({
      key: options.key, order_id: options.order_id, amount: options.amount, currency: 'INR',
      name: 'Kissan Mitra', description: 'Test checkout · No real payment',
      theme: { color: '#087438' },
      handler: resolve,
      modal: { ondismiss: () => reject(Error('Test window closed. Retry the same checkout to check payment.')) },
    })
    gateway.open()
  })
}
