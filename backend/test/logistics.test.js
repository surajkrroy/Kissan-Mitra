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
