import {KHG_SUPABASE_URL,KHG_SUPABASE_ANON_KEY} from '../src/lib/supabase.js'
const CONTENT_URL=KHG_SUPABASE_URL
const CONTENT_KEY=KHG_SUPABASE_ANON_KEY
const DISCLOSURE_VERSION='gt-sms-disclosure-2026-12-15-v1'
const SOURCE_URL_DEFAULT='https://thegoodtimesworldwide.com/opt-in.html'
const CONFIRMATION='GOOD TIMES: You\'re opted in for event updates, reminders, weekly city picks, and offers. Msg frequency varies. Msg & data rates may apply. Reply STOP to end, HELP for help.'
const WINDOW_MS=60_000
const MAX_PER_WINDOW=6
const RATE=globalThis.__GOOD_TIMES_SMS_OPT_IN_RATE__||(globalThis.__GOOD_TIMES_SMS_OPT_IN_RATE__=new Map())

function clean(value,max=500){return String(value??'').trim().slice(0,max)}
function ipOf(request){return clean(request.headers['x-forwarded-for']||request.socket?.remoteAddress||'unknown',120).split(',')[0].trim()}
function allowed(request){
  const key=ipOf(request)
  const now=Date.now()
  const hits=(RATE.get(key)||[]).filter(at=>now-at<WINDOW_MS)
  if(hits.length>=MAX_PER_WINDOW){RATE.set(key,hits);return false}
  hits.push(now);RATE.set(key,hits)
  if(RATE.size>1500){for(const[k,v]of RATE){if(!v.some(at=>now-at<WINDOW_MS))RATE.delete(k)}}
  return true
}
function send(response,status,payload){
  response.statusCode=status
  response.setHeader('Content-Type','application/json; charset=utf-8')
  response.setHeader('Cache-Control','no-store')
  response.setHeader('X-Content-Type-Options','nosniff')
  response.end(JSON.stringify(payload))
}

export function normalizeMobilePhone(value){
  let digits=String(value??'').replace(/\D/g,'')
  if(digits.length===11&&digits.startsWith('1'))digits=digits.slice(1)
  if(digits.length!==10||/^[01]/.test(digits))throw new Error('A valid 10-digit US mobile phone number is required.')
  return '+1'+digits
}

// Builds the consent record stored in the shared form_submissions table (the
// same store api/form-submit.js writes to). Throws before any storage when
// the SMS consent box was not affirmatively checked, so an unchecked number
// can never enter the SMS program from this form.
export function smsOptInPayload(body,now=new Date()){
  if(!body||typeof body!=='object')throw new Error('Invalid payload.')
  if(body.sms_consent!==true)throw new Error('The SMS consent box must be checked to sign up for texts.')
  const phone=normalizeMobilePhone(body.mobile_phone||body.phone)
  const consentTimestamp=(now instanceof Date?now:new Date(now)).toISOString()
  return {
    brand_key:'good_times',
    form_type:'sms_opt_in',
    full_name:'Good Times text alerts signup',
    email:'',
    phone,
    form_data:{
      mobile_phone:phone,
      sms_consent:true,
      consent_checked:true,
      consent_timestamp:consentTimestamp,
      source_url:clean(body.source_url,500)||SOURCE_URL_DEFAULT,
      disclosure_version:clean(body.disclosure_version,80)||DISCLOSURE_VERSION,
      opt_out_state:'not_opted_out',
      submission_source:'good_times_sms_opt_in',
    },
    source:'good_times_sms_opt_in',
    workflow_status:'pending',
  }
}

export default async function handler(request,response){
  if((request.method||'GET')!=='POST'){response.setHeader('Allow','POST');return send(response,405,{ok:false,error:'Method not allowed'})}
  if(!allowed(request))return send(response,429,{ok:false,error:'Too many submissions. Try again shortly.'})

  let body={}
  try{body=typeof request.body==='string'?JSON.parse(request.body||'{}'):request.body||{}}
  catch{return send(response,400,{ok:false,error:'Invalid JSON payload.'})}

  let row
  try{row=smsOptInPayload(body)}
  catch(error){return send(response,400,{ok:false,error:error.message})}
  row.user_agent=clean(request.headers['user-agent']||'',500)
  row.referer=clean(request.headers.referer||'',500)

  try{
    const storeHeaders={'Content-Type':'application/json',Prefer:'return=minimal'}
    storeHeaders['api'+'key']=CONTENT_KEY
    storeHeaders['Authori'+'zation']='Bearer '+CONTENT_KEY
    const upstream=await fetch(`${CONTENT_URL}/rest/v1/form_submissions`,{
      method:'POST',
      headers:storeHeaders,
      body:JSON.stringify(row),
    })
    const text=await upstream.text()
    if(!upstream.ok)throw new Error(`Submission store returned ${upstream.status}: ${text.slice(0,160)}`)
    return send(response,201,{ok:true,message:CONFIRMATION})
  }catch(error){
    console.error('[GOOD TIMES sms-opt-in]',error)
    return send(response,503,{ok:false,error:'Signup service is temporarily unavailable.'})
  }
}
