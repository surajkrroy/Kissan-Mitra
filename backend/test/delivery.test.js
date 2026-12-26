const test = require('node:test')
const assert = require('node:assert/strict')
const {settlement, enforce, quote, validPolicy} = require('../src/modules/orders/delivery')
test('Delivery bands and farmer payment mode are enforced on server',()=>{
 const p = {name:'Rice', farmArea:{lat:0,lng:0},delivery:{rangeKm:25,minimumKg:2,stepKg:3}, paymentMode:'online'}
 assert.equal(validPolicy({...p.delivery,stepKg:0}),false)
 assert.equal(quote(p,p.farmArea).minimumKg,2)
 assert.equal(quote(p,{lat:0.1,lng:0}).minimumKg,5)
 assert.equal(enforce(p,{lat:0.2,lng:0},8,'razorpay-test').minimumKg,8)
 assert.throws(()=>enforce(p,null,8,'razorpay-test'),/area/)
 assert.throws(()=>enforce(p,{lat:1,lng:0},50,'razorpay-test'),/Outside/)
 assert.throws(()=>enforce(p,p.farmArea,8,'cod'),/online/)
})
test('Test settlement waits exactly 48 hours and respects complaints and returns',()=>{
 const o={status:'delivered',statusHistory:[{status:'delivered',at:new Date(100)}],testPaymentId:'demo'}
 const due=100+48*3600000
 assert.equal(settlement(o,false,due-1).state,'held')
 assert.equal(settlement(o,false,due).state,'eligible')
 assert.equal(settlement(o,true,due).state,'disputed')
 assert.equal(settlement({...o,returnStatus:'return_requested'},false,due).state,'disputed')
 assert.equal(settlement({...o,returnStatus:'returned'},false,due).state,'excluded')
 assert.equal(settlement({...o,testPaymentId:null}),undefined)
})
