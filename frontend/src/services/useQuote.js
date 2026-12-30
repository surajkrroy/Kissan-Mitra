import { useContext, useEffect, useState } from 'react'
import { AreaContext, apiRequest } from './apiClient'

export function useQuote(ids,quantities,sample=false,pickup=false,offerId) {
  const [area,setArea]=useContext(AreaContext)
  const [response,setResponse]=useState(null)
  const body=JSON.stringify({ids,quantities,sample,pickup,offerId,center:pickup?undefined:area?.center})
  useEffect(()=>{
    if (!JSON.parse(body).ids.length) return
    const controller=new AbortController()
    apiRequest('/orders/quote',{method:'POST',body,signal:controller.signal})
      .then(({data})=>setResponse({body,rows:data}))
      .catch(err=>{if(!controller.signal.aborted)setResponse({body,error:err.message})})
    return ()=>controller.abort()
  },[body])
  return {area,setArea,...(response?.body===body?response:{})}
}
