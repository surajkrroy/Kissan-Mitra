const test = require('node:test')
const assert = require('node:assert/strict')
const {floorFor,validateTrade,perKg,linePaise,tradeQuotes}=require('../src/modules/catalogue/trade.mjs')
const trade={unitKg:5,retail:150,wholesale:120,threshold:100,minimum:5,maximum:5000,variety:'Local',grade:'A'}
const p={_id:'1',farmer:'F',category:'Grains',name:'Rice',trade}
const pair=(a,b,other={})=>tradeQuotes([p,{...p,_id:'2',...other}],new Map([['1',a],['2',b]])).get('1')
test('unit conversion and half paisa rounding on line total',()=>{
  assert.equal(perKg(30,1),30)
  assert.equal(perKg(150,5),30)
  assert.equal(perKg(3000.1,100),30.001)
  assert.equal(linePaise(perKg(3000.1,100),5),15001)
})
test('category floors and farmer limits',()=>{
  for(const [category,n] of Object.entries({Grains:100,Fruits:50,Vegetables:50,Spices:25,Pulses:50,Other:50})){
    assert.equal(floorFor(category),n)
    assert.ok(validateTrade({...trade,threshold:n-5},category))
    assert.equal(validateTrade({...trade,threshold:n+5},category),undefined)
  }
  for(const change of [{unitKg:10},{minimum:4},{maximum:5001},{threshold:101},{grade:''},{retail:1.111}])
    assert.ok(validateTrade({...trade,...change},'Grains'))
  assert.ok(pair(60,45,{trade:{...trade,maximum:100}}).issue)
})
test('only matching batches combine',()=>{
  assert.equal(pair(50,50,{name:' rice ',farmer:{_id:'F'}}).tier,'wholesale')
  for(const change of [{name:'Wheat'},{farmer:'G'},{trade:{...trade,grade:'B'}},{trade:{...trade,variety:'B'}}])
    assert.equal(pair(50,50,change).tier,'retail')
  assert.ok(pair(50,50,{trade:{...trade,threshold:105}}).issue)
})
test('crop cap spans grades but stays separate per farmer',()=>{
  assert.equal(pair(2500,2500).issue,'')
  assert.ok(pair(2500,2505,{trade:{...trade,grade:'B'}}).issue)
  assert.equal(pair(2500,2505,{farmer:'G'}).issue,'')
})
test('legacy listings retain existing pricing',()=>{
  assert.equal(tradeQuotes([{...p,trade:undefined}],new Map([['1',100]])).size,0)
})
test('lower farmer crop cap applies across varieties without combining their price tiers',()=>{
  const second={trade:{...trade,maximum:80,grade:'B'}}
  assert.equal(pair(45,35,second).maximumKg,45)
  assert.match(pair(46,35,second).issue,/80 kg/)
  assert.equal(pair(45,35,second).tier,'retail')
  assert.equal(pair(70,35,{...second,farmer:'Other'}).issue,'')
})
