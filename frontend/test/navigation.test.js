import test from 'node:test'
import assert from 'node:assert/strict'
import {createElement as h} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {MemoryRouter} from 'react-router-dom'
import {createServer} from 'vite'

test('compact navigation, farm empty state and accessible price units', async t=>{
  const server=await createServer({server:{middlewareMode:true,hmr:false,watch:null,ws:false},optimizeDeps:{noDiscovery:true}})
  t.after(()=>server.close())
  const load=path=>server.ssrLoadModule('/src/'+path)
  const {SessionContext}=await load('services/apiClient.js')
  const {InboxContext}=await load('services/inbox.js')
  const {default:Nav}=await load('components/Navbar.jsx')
  const {default:Farm}=await load('components/FarmOverview.jsx')
  const {MandiBoard}=await load('components/MarketHighlights.jsx')
  const render=child=>renderToStaticMarkup(h(MemoryRouter,null,child))
  const menu=role=>render(h(SessionContext.Provider,{value:{user:{role,name:'Test'}}},h(InboxContext.Provider,{value:{unread:0}},h(Nav))))
  for(const role of ['buyer','farmer'])assert.match(menu(role),/aria-expanded="false" aria-controls="km-navigation"/)
  assert.doesNotMatch(menu('admin'),/km-more/)
  const farm=render(h(Farm,{products:[],name:'Test'}))
  assert.match(farm,/Add new crop/)
  assert.doesNotMatch(farm,/Stock by category|Sales &amp; demand/)
  const prices=render(h(MandiBoard))
  assert.match(prices,/₹\/quintal/)
  assert.match(prices,/₹\/kg/)
})
