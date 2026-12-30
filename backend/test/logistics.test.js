const {test}=require('node:test')
const assert=require('node:assert/strict')
const {capacity,roadMinimum,validRoad}=require('../src/modules/orders/logistics')
const vehicle={lengthCm:400,widthCm:200,heightCm:100,payloadKg:1540,maxTrips:2,
  kind:'packed',pack:{lengthCm:50,widthCm:40,heightCm:50,netKg:20,tareG:2000}}
const rule={rangeKm:150,maxMinutes:180,bands:[5,10,15,20,30,30],vehicle}
test('payload includes tare and usable space contains only whole boxes',()=>{
  assert.equal(capacity(vehicle),1400)
  assert.equal(capacity({...vehicle,payloadKg:2000}),1600)
  assert.equal(capacity({...vehicle,lengthCm:399,payloadKg:2000}),1400)
  assert.equal(capacity({...vehicle,heightCm:49}),0)
})
test('loose load respects both volume and payload',()=>{
  const loose={...vehicle,kind:'loose',density:150}
  assert.equal(capacity(loose),1200)
  assert.equal(capacity({...loose,density:300}),1540)
  assert.equal(capacity({...loose,density:0}),0)
})
test('road bands are inclusive, configurable, non-decreasing and bounded',()=>{
  assert.equal(validRoad(rule),true)
  assert.equal(validRoad({...rule,bands:[5,10,15,10,30,40]}),false)
  assert.equal(validRoad({...rule,maxMinutes:0}),false)
  const bands=[5,10,15,20,30,45]
  for(const [i,end] of [10000,20000,30000,50000,100000].entries()){
    assert.equal(roadMinimum(bands,end),bands[i])
    assert.equal(roadMinimum(bands,end+0.1),bands[i+1])
  }
  assert.equal(roadMinimum(rule.bands,500000),30)
})

const {quantityWindow,policyIssue}=require('../src/modules/catalogue/load.mjs')
test('distance, grouped increments, capacity and available stock share one set of bounds',()=>{
  const options={stock:321,threshold:100,minimum:102,maximum:253,quantity:5}
  assert.deepEqual(quantityWindow(options),{minimumKg:105,maximumKg:250,possible:true,suggestedKg:105})
  assert.equal(quantityWindow({...options,stock:104}).possible,false)
  assert.equal(quantityWindow({...options,otherKg:3}).minimumKg,102)
  assert.equal(quantityWindow({...options,otherKg:3,quantity:143}).suggestedKg,147)
  assert.equal(quantityWindow({...options,cashOnly:true}).possible,false)
  assert.equal(quantityWindow({...options,minimum:5,cashOnly:true,quantity:101}).suggestedKg,99)
  const truck={...vehicle,kind:'loose',density:10}
  assert.equal(quantityWindow({...options,vehicle:truck,quantity:161}).suggestedKg,160)
  assert.equal(quantityWindow({...options,vehicle:truck,otherKg:3}).maximumKg,157)
  assert.equal(quantityWindow({...options,vehicle,stock:6000,maximum:5000}).maximumKg,2800)
})
test('listed bounds and suggested weights agree with exhaustive grouped quantities',()=>{
  for(const otherKg of [0,3,8,107]) for(const minimum of [5,98,102]) for(const cashOnly of [true,false]) {
    const valid=Array.from({length:118},(_,k)=>k+1).filter(n=>n>=minimum &&
      (n+otherKg<100 || (!cashOnly && (n+otherKg)%5===0)))
    for(const quantity of [1,20,99,102,118,125]){
      const b=quantityWindow({stock:118,otherKg,minimum,threshold:100,cashOnly,quantity})
      assert.equal(b.possible,valid.length>0)
      if(b.possible) {
        assert.equal(b.minimumKg,valid[0])
        assert.equal(b.maximumKg,valid.at(-1))
        assert.ok(valid.includes(b.suggestedKg ?? quantity))
      } else assert.equal(b.suggestedKg,undefined)
    }
  }
})
test('contradictory farmer settings fail before publication',()=>{
  const trade={minimum:5,maximum:102,threshold:100}
  assert.match(policyIssue({trade,pickupKg:101}),/Pickup/)
  assert.match(policyIssue({trade,paymentMode:'cod',pickupKg:100}),/Pickup/)
  assert.match(policyIssue({trade:{...trade,minimum:100},paymentMode:'cod'}),/online/)
  assert.equal(policyIssue({trade,pickupKg:100}),undefined)
})
