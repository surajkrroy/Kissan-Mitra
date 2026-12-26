import test from 'node:test'
import assert from 'node:assert/strict'
import { createElement as el } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'
import { MemoryRouter } from 'react-router-dom'

test('buyer, farmer and support navigation and delivery disclosures',async t=>{
  const server=await createServer({server:{middlewareMode:true,hmr:false,watch:null},optimizeDeps:{noDiscovery:true}})
  t.after(()=>server.close())
  const {default:Navbar}=await server.ssrLoadModule('/src/components/Navbar.jsx')
  const {SessionContext}=await server.ssrLoadModule('/src/services/apiClient.js')
  const {InboxContext}=await server.ssrLoadModule('/src/services/inbox.js')
  const {Terms,OrderHelp,DeliveryEditor}=await server.ssrLoadModule('/src/components/Delivery.jsx')
  const nav=role=>renderToStaticMarkup(el(MemoryRouter,null,el(SessionContext.Provider,{value:{user:{role,name:'Test'}}},el(InboxContext.Provider,{value:{unread:0}},el(Navbar)))))
  assert.match(nav('buyer'),/Order history/)
  assert.doesNotMatch(nav('buyer'),/Dashboard|Analytics/)
  assert.match(nav('admin'),/Support desk/)
  assert.doesNotMatch(nav('admin'),/All Orders|href="\/orders"|href="\/notifications"/)
  assert.match(nav('farmer'),/My listings/)
  const form={paymentMode:'cod',delivery:{rangeKm:30,minimumKg:2,stepKg:3}}
  assert.match(renderToStaticMarkup(el(Terms,{product:form})),/Cash on delivery only/)
  assert.match(renderToStaticMarkup(el(DeliveryEditor,{form})),/at least 8 kg/)
  assert.match(renderToStaticMarkup(el(MemoryRouter,null,el(OrderHelp,{order:{items:[],settlement:{state:'held'}}}))),/48-hour hold/)
})
