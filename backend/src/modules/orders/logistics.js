const {area}=require('../catalogue/nearby')
const whole=(n,max,min=1)=>Number.isSafeInteger(n)&&n>=min&&n<=max
const axes=['lengthCm','widthCm','heightCm']

// Whole cm and kg. Packed loads reserve space and tare for the final partial box too.
function capacity(v) {
  if (!v || !axes.every(k=>whole(v[k],3000)) || !whole(v.payloadKg,100000) ||
      !whole(v.maxTrips,100)) return 0
  if(v.kind==='loose' && whole(v.density,5000)) {
    const volume=v.lengthCm*v.widthCm*v.heightCm
    return Math.min(v.payloadKg,Math.floor(volume*v.density/1e6))
  }
  if(v.kind!=='packed'||!axes.every(k=>whole(v.pack?.[k],3000))||
     !whole(v.pack.netKg,5000)||!whole(v.pack.tareG,100000)) return 0
  const slots=axes.reduce((count,k)=>count*Math.floor(v[k]/v.pack[k]),1)
  const byWeight=Math.floor(v.payloadKg*1000/(v.pack.netKg*1000+v.pack.tareG))
  return Math.min(slots,byWeight)*v.pack.netKg
}

function validRoad(rule) {
  return whole(rule.rangeKm,500) && whole(rule.maxMinutes,1440) &&
    Array.isArray(rule.bands)&&rule.bands.length===6 &&
    rule.bands.every((kg,i)=>whole(kg,5000,5)&&(!i||kg>=rule.bands[i-1])) &&
    capacity(rule.vehicle)>0
}

function roadMinimum(bands, metres) {
  const index=[10000,20000,30000,50000,100000].findIndex(end=>metres<=end)
  return bands[index<0?5:index]
}

// Only a server-configured service receives approximate coordinates. Never send addresses.
async function route(from,to) {
  if(!process.env.KM_OSRM_URL) return null
  try {
    const url=new URL(process.env.KM_OSRM_URL)
    if(url.protocol!=='https:' && !(url.protocol==='http:' && ['localhost','127.0.0.1','[::1]'].includes(url.hostname))) return null
    url.pathname=url.pathname.replace(/\/$/,'')+'/route/v1/driving/'+from.lng+','+from.lat+';'+to.lng+','+to.lat
    url.searchParams.set('overview','false')
    url.searchParams.set('radiuses','1000;1000')
    const response=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(4500)})
    if(!response.ok)return null
    const data=await response.json()
    const r=data.routes?.[0]
    if(data.code!=='Ok'||![r?.distance,r?.duration].every(n=>Number.isFinite(n)&&n>=0))return null
    return {metres:r.distance,seconds:r.duration}
  } catch { return null }
}

const key=p=>JSON.stringify(area(p.farmArea))
async function routesFor(products,center,pickup) {
  const routes=new Map()
  const to=area(center)
  if(pickup||!to)return routes
  const farms=new Map(products.filter(p=>p.delivery?.bands&&area(p.farmArea)).map(p=>[key(p),area(p.farmArea)]))
  await Promise.all([...farms].map(async ([id,from])=>routes.set(id,await route(from,to))))
  return routes
}

function roadQuote(product,result,routes,kg,sample) {
  const rule=product.delivery
  const trip=routes?.get(key(product))
  const capacityKg=capacity(rule.vehicle)
  if(!trip||!capacityKg)return {...result,issue:'Road route unavailable. Try later or choose pickup if offered.'}
  const trips=kg?Math.ceil(kg/capacityKg):undefined
  const q={...result,distanceKm:Math.ceil(trip.metres/100)/10,minutes:Math.ceil(trip.seconds/60),
    minimumKg:roadMinimum(rule.bands,trip.metres),capacityKg,trips,maxTrips:rule.vehicle.maxTrips}
  if(trip.metres>rule.rangeKm*1000)q.issue='Outside the road delivery range.'
  else if(trip.seconds>rule.maxMinutes*60)q.issue='Travel time exceeds the farm limit.'
  else if(!sample && q.minimumKg>capacityKg*q.maxTrips)q.issue='The delivery minimum exceeds available vehicle capacity.'
  else if(trips>q.maxTrips)q.issue='Vehicle limit is '+capacityKg*q.maxTrips+' kg across '+q.maxTrips+' trip(s).'
  return q
}
module.exports={capacity,validRoad,roadMinimum,routesFor,roadQuote}
