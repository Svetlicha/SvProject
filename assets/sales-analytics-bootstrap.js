'use strict';
(() => {
 const gate=document.getElementById('analyticsGate'), app=document.getElementById('analyticsApp'), msg=document.getElementById('gateMessage'), err=document.getElementById('gateError'), input=document.getElementById('privateDataInput');
 let loaded=false;
 function validate(x){if(!x||!x.hotels||!['ALG','GRV','STM','AZR','MLN-S','MLN-W'].every(k=>x.hotels[k]?.snapshots&&Object.keys(x.hotels[k].snapshots).length))throw new Error('Невалиден архив Sales Analytics.');return x}
 function activate(x){if(loaded)return;validate(x);document.getElementById('data').textContent=JSON.stringify(x);let script=document.createElement('script');script.src='assets/sales-analytics.js';script.onload=()=>{loaded=true;gate.hidden=true;app.hidden=false;window.dispatchEvent(new Event('resize'))};script.onerror=()=>{err.textContent='Не може да се зареди модулът.';input.hidden=false};document.body.appendChild(script)}
 function fallback(){msg.textContent='Изберете локалния файл sales-analytics.local.json. Данните остават в браузъра и не се изпращат към сървър.';input.hidden=false}
 input.addEventListener('change',async()=>{try{err.textContent='';let f=input.files[0];if(f)activate(JSON.parse(await f.text()))}catch(e){err.textContent=e.message;fallback()}});
 if(['localhost','127.0.0.1','[::1]'].includes(location.hostname)){fetch('data/sales-analytics.local.json',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('Липсва локална база');return r.json()}).then(activate).catch(fallback)}else fallback();
 if(document.referrer.endsWith('/mobile.html'))document.querySelectorAll('.back-link').forEach(x=>x.href='mobile.html');
})();
