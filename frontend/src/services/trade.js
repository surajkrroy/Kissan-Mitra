import { floorFor, tradeQuotes, linePaise } from '../../../backend/src/modules/catalogue/trade.mjs'
export { floorFor, perKg, validateTrade, linePaise } from '../../../backend/src/modules/catalogue/trade.mjs'

export function priceCart(items) {
  const products = items.map(i=>({...i,_id:i.id,farmer:i.farmerId || i.id}))
  const quotes = tradeQuotes(products,new Map(items.map(i=>[i.id,i.quantity])))
  return items.map(item=>{
    const rate=quotes.get(item.id)
    if(!rate) return item
    return {...item,rate,price:rate.price}
  })
}
export const lineAmount = item => (item.rate?.linePaise ?? linePaise(item.price,item.quantity))/100
export function stepBy(item,direction) {
  const kg=item.rate?.groupKg
  if(!kg || kg<item.rate.threshold) return direction
  const remainder=kg%5
  if(direction>0) return 5-remainder
  return kg===item.rate.threshold ? -1 : -(remainder || 5)
}
export const newRates = category=>({unitKg:1,retail:'',wholesale:'',variety:'',grade:'',minimum:5,maximum:5000,threshold:floorFor(category)})
