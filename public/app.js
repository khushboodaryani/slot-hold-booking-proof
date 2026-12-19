let selected=null, countdownTimer=null, allSlots=[], activeCourt='Court 1';
const $=id=>document.getElementById(id);
function toast(msg){const t=$('toast');t.textContent=msg;t.classList.remove('hidden');setTimeout(()=>t.classList.add('hidden'),3400);}
function result(msg,warn){const r=$('actionResult');r.innerHTML=msg;r.className='result'+(warn?' warn':'');}
function fmt(label){const[h]=label.split(':');const hr=+h;const f=x=>((x+11)%12+1)+' '+(x>=12?'PM':'AM');return f(hr)+' – '+f(hr+1);}
async function load(){
  allSlots=await (await fetch('/api/slots')).json();
  const courts=[...new Set(allSlots.map(s=>s.court))];
  $('courtTabs').innerHTML=courts.map(c=>`<button class="tab ${c===activeCourt?'active':''}" data-court="${c}">${c}</button>`).join('');
  document.querySelectorAll('.tab').forEach(b=>b.onclick=()=>{activeCourt=b.dataset.court;load();});
  $('datePill').textContent='Today · '+new Date().toLocaleDateString('en-IN',{day:'numeric',month:'short',weekday:'short'});
  const grid=$('grid');grid.innerHTML='';
  for(const slot of allSlots.filter(s=>s.court===activeCourt)){
    const btn=document.createElement('button');
    btn.className=`slot ${slot.state}`+(selected&&selected.id===slot.id?' selected':'');
    btn.disabled=slot.state!=='available';
    const stateLabel={available:'Available',past:'Past',held:'Held',booked:'Booked'}[slot.state];
    btn.innerHTML=`<div class="time">${fmt(slot.label)}</div><div class="price">₹${slot.price}</div><div class="state">${stateLabel}</div>`;
    btn.onclick=()=>hold(slot);
    grid.appendChild(btn);
  }
}
async function hold(slot){
  const res=await fetch('/api/hold',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({slotId:slot.id,userId:'you'})});
  const data=await res.json();
  if(!data.ok){toast('❌ Could not hold: '+data.reason);load();return;}
  selected=slot;
  $('emptySummary').classList.add('hidden');$('filledSummary').classList.remove('hidden');
  $('sumCourt').textContent=slot.court;$('sumTime').textContent='Today, '+fmt(slot.label);
  $('sumFee').textContent='₹'+slot.price;$('sumTotal').textContent='₹'+slot.price;
  result('✅ <b>Slot held for you.</b> Nobody else can book or be charged for it now.');
  toast('✅ Slot held — complete payment within 5 minutes');
  startCountdown(data.hold.expiresAt);load();
}
function startCountdown(expiresAt){
  clearInterval(countdownTimer);
  const tick=()=>{
    const left=Math.max(0,expiresAt-Date.now());
    const m=Math.floor(left/60000),s=Math.floor(left%60000/1000);
    $('countdown').textContent=left>0?`Held for you · expires in ${m}:${String(s).padStart(2,'0')}`:'Hold expired — slot released.';
    $('holdBar').style.width=(left/300000*100)+'%';
    if(left<=0){clearInterval(countdownTimer);selected=null;$('filledSummary').classList.add('hidden');$('emptySummary').classList.remove('hidden');load();}
  };tick();countdownTimer=setInterval(tick,250);
}
$('secondUserBtn').onclick=async()=>{
  if(!selected)return;
  const res=await fetch('/api/hold',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({slotId:selected.id,userId:'another-user'})});
  const data=await res.json();
  if(data.ok){result('⚠️ Second user got the slot (should not happen)',true);}
  else{result('🛡️ <b>Second user blocked.</b> They see the slot as unavailable and are never charged — no refund, no angry review.',true);toast('🛡️ Second user blocked, not charged');}
};
$('payBtn').onclick=async()=>{
  if(!selected)return;
  $('payBtn').textContent='Processing…';$('payBtn').disabled=true;
  const res=await fetch('/api/pay',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({slotId:selected.id,userId:'you'})});
  const data=await res.json();
  $('payBtn').textContent='Pay & confirm →';$('payBtn').disabled=false;
  if(data.ok){
    result(`🎉 <b>Booked for ₹${data.amount}.</b><br>Gateway sent the webhook twice:<br>1) ${data.first.message}<br>2) ${data.second.message}`);
    toast('🎉 Booking confirmed');
    clearInterval(countdownTimer);$('countdown').textContent='Booking confirmed ✓';$('holdBar').style.width='100%';
  }else result('❌ Payment failed: '+data.reason,true);
  load();
};
load();
