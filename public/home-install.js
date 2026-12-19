const get=id=>document.getElementById(id);
const {brand,host}=document.body.dataset;
const ua=navigator.userAgent;
const apple=/iPhone|iPad|iPod/i.test(ua)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const android=/Android/i.test(ua);
const embedded=/Instagram|FBAN|FBAV|FB_IAB|TikTok|musical_ly|Snapchat|LinkedInApp|; wv\)/i.test(ua);
const standalone=matchMedia('(display-mode: standalone)').matches||navigator.standalone||window.Capacitor?.isNativePlatform?.();
function record(event_type,variant){
 if(![host,'www.'+host].includes(location.hostname))return;
 try{
 const key=brand+':install-id';
 const visitor_key=localStorage.getItem(key)||crypto.randomUUID();
 localStorage.setItem(key,visitor_key);
 fetch('https://wfkohcwxxsrhcxhepfql.supabase.co/functions/v1/marketing-event-capture',{method:'POST',keepalive:true,headers:{'Content-Type':'application/json'},body:JSON.stringify({brand_key:brand,event_type,visitor_key,metadata:{app:brand,variant,path:'/get/',event_id:crypto.randomUUID()}})}).catch(()=>{});
 }catch{}
}
let pending,finished=false;
function show(){
 get('setup').hidden=!!standalone||finished;
 get('install').hidden=!pending||embedded;
 get('copy').hidden=!embedded;
 get('qr').hidden=apple||android||embedded;
 get('steps').textContent=embedded?'Tap the browser menu and choose Open in '+(apple?'Safari':'Chrome')+'. If unavailable, copy this link into your browser.':pending?'Confirm the installation in your browser.':apple?'In Safari, tap Share (under ••• if hidden).\nChoose Add to Home Screen.\nKeep Open as Web App on if shown, then tap Add.':android?'In Chrome, tap ⋮, then Install app or Add to Home screen. Confirm to finish.':'Scan with your phone camera to add it to your Home Screen.';
}
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();pending=e;show()});
window.addEventListener('appinstalled',()=>{
 if(finished)return;
 finished=true;pending=null;show();get('status').textContent='Your browser confirmed installation.';record('app_install','browser_confirmed');
});
get('install').onclick=async()=>{
 const p=pending;if(!p)return;pending=null;show();
 try{const result=p.prompt();record('app_install_click','native_prompt');await result}
 catch{get('status').textContent='Use your browser menu to add this site.'}
};
get('copy').onclick=async()=>{
 const link=location.origin+location.pathname;
 try{await navigator.clipboard.writeText(link);get('status').textContent='Link copied.'}
 catch{get('status').textContent=link}
};
show();record('page_view',standalone?'standalone':'install_page');
