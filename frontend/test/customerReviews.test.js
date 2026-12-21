import test from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'
import { fileURLToPath } from 'node:url'

test('review forms have five labelled choices, escape text and separate admin controls', async t => {
  const server = await createServer({
    root: fileURLToPath(new URL('../', import.meta.url)),
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  })
  t.after(() => server.close())
  const { OrderReviewItem } = await server.ssrLoadModule('/src/components/CustomerReviews.jsx')
  const render = (review, admin = false) => renderToStaticMarkup(createElement(OrderReviewItem, {
    item: { name: 'Wheat', review }, admin,
  }))
  const blank = render()
  assert.equal(blank.match(/type="radio"/g).length, 5)
  assert.match(blank, /aria-label="5 stars"/)
  assert.match(blank, /Post review/)
  const posted = { rating: 4, comment: '<b>Fresh</b>' }
  assert.match(render(posted), /&lt;b&gt;Fresh/)
  assert.match(render(posted), /Remove review/)
  assert.match(render(posted, true), /Hide review/)
  assert.doesNotMatch(render({ ...posted, hidden: true }), /Post review|Remove review/)
})
