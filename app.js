const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const STORE = "glowup_v1_cipher", SALT = "glowup_v1_salt";
let key = null, data = null, routineMode = "morning", productFilter = "all";

const defaults = () => ({
  water: 0, waterGoal: 2000, steps: 0, stepsGoal: 8000,
  day: today(),
  routines: {
    morning: ["Brush teeth","Wash face","Apply moisturiser","Apply SPF 30+ sunscreen","Eat a nourishing breakfast"],
    night: ["Cleanse face","Apply moisturiser","Brush teeth","Prepare clothes for tomorrow"],
    shower: ["Shower","Wash body","Use shampoo when needed","Condition hair when needed","Apply body moisturiser","Apply deodorant"],
    haircare: ["Brush or detangle gently","Wash hair when needed","Condition hair lengths","Use leave-in product if needed","Clean hairbrush"],
    oral: ["Brush teeth for two minutes","Floss","Clean tongue","Apply lip balm"],
    body: ["Apply body moisturiser","Apply deodorant","Put on clean clothes","Check and trim nails if needed"]
  },
  completed: {}, workouts: [], habits: [], sleepLog: [], journal: {}, reminders:[{label:"Morning routine",time:"08:00",enabled:true},{label:"Drink some water",time:"11:00",enabled:true},{label:"Night routine",time:"21:00",enabled:true}], moodLog:{}, weeklyGoal:"", activityDays:[],
});
function today(){return new Date().toLocaleDateString("en-CA")}
function prettyDate(){return new Date().toLocaleDateString(undefined,{weekday:"long",month:"long",day:"numeric"})}
function b64(bytes){return btoa(String.fromCharCode(...new Uint8Array(bytes)))}
function unb64(s){return Uint8Array.from(atob(s),c=>c.charCodeAt(0))}
async function derive(pin,salt){
  const material=await crypto.subtle.importKey("raw",new TextEncoder().encode(pin),"PBKDF2",false,["deriveKey"]);
  return crypto.subtle.deriveKey({name:"PBKDF2",salt,iterations:250000,hash:"SHA-256"},material,{name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
}
async function save(){
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const encrypted=await crypto.subtle.encrypt({name:"AES-GCM",iv},key,new TextEncoder().encode(JSON.stringify(data)));
  localStorage.setItem(STORE,JSON.stringify({iv:b64(iv),body:b64(encrypted)}));
}
async function unlock(pin,setup){
  // Web Crypto is disabled on file:// pages in modern browsers.
  if(!window.isSecureContext || !crypto?.subtle){
    throw new Error("SECURE_CONTEXT_REQUIRED");
  }
  let salt=localStorage.getItem(SALT);
  if(setup&&!salt){salt=b64(crypto.getRandomValues(new Uint8Array(16)));localStorage.setItem(SALT,salt);}
  if(!salt)throw new Error("MISSING_PIN_SALT");
  key=await derive(pin,unb64(salt));
  const stored=localStorage.getItem(STORE);
  if(stored){
    const obj=JSON.parse(stored);
    const plain=await crypto.subtle.decrypt({name:"AES-GCM",iv:unb64(obj.iv)},key,unb64(obj.body));
    data=JSON.parse(new TextDecoder().decode(plain));
  } else {data=defaults();await save();}
  // Upgrade older saved GLOWUP data without discarding existing entries.
  const fresh=defaults();
  data.routines=data.routines||{};
  for(const [mode,tasks] of Object.entries(fresh.routines)){
    if(!Array.isArray(data.routines[mode]))data.routines[mode]=tasks;
  }
  data.completed=data.completed||{};
  // Migrate v1 index-based completion keys to name-based keys.
  for(const mode of Object.keys(data.routines)){
    data.routines[mode].forEach((name,i)=>{
      const oldKey=`${mode}_${i}`,newKey=`${mode}_${encodeURIComponent(name)}`;
      if(data.completed[oldKey]&&!data.completed[newKey])data.completed[newKey]=true;
    });
  }
  data.workouts=data.workouts||[];data.habits=data.habits||[];data.sleepLog=data.sleepLog||[];data.journal=data.journal||{};data.reminders=data.reminders||[{label:"Morning routine",time:"08:00",enabled:true},{label:"Drink some water",time:"11:00",enabled:true},{label:"Night routine",time:"21:00",enabled:true}];data.moodLog=data.moodLog||{};data.weeklyGoal=data.weeklyGoal||"";data.activityDays=data.activityDays||[];data.walks=data.walks||[];data.gymPlans=data.gymPlans||[];data.gymLogs=data.gymLogs||[];data.meals=data.meals||[];data.sleepCheckins=data.sleepCheckins||[];data.winddownDone=data.winddownDone||[];data.eveningReviews=data.eveningReviews||{};
  if(data.day!==today()){data.day=today();data.water=0;data.steps=0;data.completed={};}
  await save();
  $("#lock").classList.add("hidden");$("#app").classList.remove("hidden");render();startReminderChecks();
}
const hasPin=()=>!!localStorage.getItem(SALT);
$("#lock-copy").textContent=hasPin()?"Enter your PIN to unlock your private space.":"Create a private PIN to secure your space.";
$("#pin-submit").textContent=hasPin()?"Unlock":"Create PIN";
$("#pin-form").addEventListener("submit",async e=>{
  e.preventDefault();const pin=$("#pin-input").value;
  if(!/^\d{4,8}$/.test(pin)){ $("#pin-error").textContent="Use a PIN between 4 and 8 digits.";return;}
  try{await unlock(pin,!hasPin());$("#pin-input").value="";$("#pin-error").textContent="";}
  catch(err){
    $("#pin-error").textContent=err?.message==="SECURE_CONTEXT_REQUIRED"
      ?"Open GLOWUP through its HTTPS link or a local web server. Double-clicking index.html disables secure storage."
      :hasPin()?"Incorrect PIN. Try again.":"Couldn't create your secure space.";
    key=null;
  }
});
function lock(){key=null;data=null;$("#app").classList.add("hidden");$("#lock").classList.remove("hidden");$("#pin-input").value="";$("#pin-error").textContent="";}
$("#lock-now").addEventListener("click",lock);

function tasksFor(mode){return data.routines[mode].map(name=>({name,id:`${mode}_${encodeURIComponent(name)}`}));}
function taskDone(id){return !!data.completed[id];}
function taskHtml(task){return `<label class="task ${taskDone(task.id)?"done":""}"><input type="checkbox" data-task="${escapeHtml(task.id)}" ${taskDone(task.id)?"checked":""}><span>${escapeHtml(task.name)}</span></label>`;}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function allTasks(){return Object.keys(data.routines).flatMap(tasksFor);}
function completedCount(){return allTasks().filter(t=>taskDone(t.id)).length;}
function completion(){const total=allTasks().length;return total?Math.round(completedCount()/total*100):0;}
function markActivity(){data.activityDays=data.activityDays||[];if(!data.activityDays.includes(today()))data.activityDays.push(today());data.activityDays=data.activityDays.slice(-400);}
function bindTasks(){ $$("[data-task]").forEach(el=>el.addEventListener("change",async()=>{data.completed[el.dataset.task]=el.checked;if(el.checked)markActivity();await save();render();}));}
function renderRoutine(){
  const tasks=tasksFor(routineMode);
  $("#routine-list").innerHTML=tasks.map(t=>`<div class="routine-row" draggable="true" data-name="${escapeHtml(t.name)}"><span class="drag-handle" title="Drag to reorder" aria-label="Drag to reorder">⠿</span>${taskHtml(t)}</div>`).join("")||'<p class="muted">No tasks yet. Add your first one below.</p>';
  bindTasks();
  let moving=null;
  const rows=$$("#routine-list .routine-row");
  rows.forEach(row=>{
    row.addEventListener("dragstart",e=>{moving=row;row.classList.add("dragging");e.dataTransfer.effectAllowed="move";});
    row.addEventListener("dragover",e=>{e.preventDefault();if(!moving||moving===row)return;const r=row.getBoundingClientRect();$("#routine-list").insertBefore(moving,e.clientY<r.top+r.height/2?row:row.nextSibling);});
    row.addEventListener("dragend",async()=>{row.classList.remove("dragging");moving=null;data.routines[routineMode]=[...$("#routine-list").querySelectorAll(".routine-row")].map(x=>x.dataset.name);await save();renderRoutine();});
    const grip=row.querySelector(".drag-handle");
    grip.addEventListener("touchstart",()=>{moving=row;row.classList.add("dragging");},{passive:true});
    grip.addEventListener("touchmove",e=>{if(!moving)return;const t=e.touches[0],target=document.elementFromPoint(t.clientX,t.clientY)?.closest(".routine-row");if(target&&target!==moving){const r=target.getBoundingClientRect();$("#routine-list").insertBefore(moving,t.clientY<r.top+r.height/2?target:target.nextSibling);}},{passive:true});
    grip.addEventListener("touchend",async()=>{if(!moving)return;moving.classList.remove("dragging");moving=null;data.routines[routineMode]=[...$("#routine-list").querySelectorAll(".routine-row")].map(x=>x.dataset.name);await save();renderRoutine();});
  });
}
const workoutPlans=[
  {name:"Core reset",meta:"Beginner · about 8 minutes",items:[
    ["Dead bug","Lie on your back with arms up and knees bent. Slowly lower the opposite arm and leg, then switch.",30],
    ["Rest","Breathe, relax your shoulders and get ready for the next move.",20],
    ["Glute bridge","Lie on your back, knees bent and feet flat. Lift your hips gently, squeeze, then lower.",35],
    ["Rest","Take a comfortable breather and sip water if you need it.",20],
    ["Bird dog","On hands and knees, extend opposite arm and leg. Keep your back steady, then switch.",35],
    ["Rest","Relax and prepare for the final move.",20],
    ["Forearm plank (knees down is fine)","Place forearms down and keep your body in a comfortable straight line. Stop before your form breaks.",20]
  ]},
  {name:"Full-body basics",meta:"Beginner · about 9 minutes",items:[
    ["Bodyweight squat","Feet about shoulder-width apart. Sit hips back and bend knees comfortably, then stand tall.",35],
    ["Rest","Breathe and shake out your legs.",20],
    ["Wall push-up","Hands on a wall at chest height. Bend elbows to bring chest closer, then push away.",35],
    ["Rest","Take a comfortable breather.",20],
    ["Glute bridge","Lie on your back with knees bent. Lift hips gently, then lower with control.",35],
    ["Rest","Relax your muscles.",20],
    ["Standing calf raise","Hold a wall for balance. Rise onto your toes, pause, then lower slowly.",30],
    ["Rest","Prepare for the last movement.",20],
    ["Bird dog","On hands and knees, extend opposite arm and leg. Switch sides slowly.",35]
  ]},
  {name:"Stretch & mobility",meta:"Gentle recovery · about 6 minutes",items:[
    ["Neck release","Sit tall. Gently tilt one ear toward your shoulder; keep the movement small and pain-free.",25],
    ["Rest","Return to neutral and breathe.",10],
    ["Shoulder circles","Roll shoulders slowly up, back and down, then reverse.",30],
    ["Rest","Relax your arms.",10],
    ["Cat-cow","On hands and knees, gently round your back, then soften into a comfortable arch.",35],
    ["Rest","Take a slow breath.",10],
    ["Standing side stretch","Reach one arm overhead and lean gently to the opposite side. Switch halfway.",35],
    ["Rest","Release the stretch.",10],
    ["Hamstring stretch","Place one heel forward and hinge gently at the hips with a soft knee. Switch halfway.",35]
  ]},
  {name:"Upper-body basics",meta:"Beginner · about 7 minutes",items:[
    ["Wall push-up","Hands on wall at chest height. Bend elbows, bring chest toward wall, then press away.",35],
    ["Rest","Shake out your arms.",20],
    ["Arm circles","Extend arms out and make small controlled circles, then reverse.",30],
    ["Rest","Relax your shoulders.",20],
    ["Bird dog","On hands and knees, extend opposite arm and leg. Keep hips steady and switch.",35],
    ["Rest","Breathe and reset.",20],
    ["Wall angel","Stand against a wall if comfortable. Slide arms up and down slowly within a pain-free range.",30]
  ]},
  {name:"Lower-body basics",meta:"Beginner · about 7 minutes",items:[
    ["Sit-to-stand","Sit on a sturdy chair and stand up smoothly, then sit down with control.",35],
    ["Rest","Relax your legs.",20],
    ["Glute bridge","Lie on your back, knees bent. Lift hips gently, then lower.",35],
    ["Rest","Take a breather.",20],
    ["Standing calf raise","Hold a wall for balance. Rise onto toes and lower slowly.",35],
    ["Rest","Prepare for the final move.",20],
    ["Side leg raise","Hold a chair. Lift one leg out to the side without leaning, then switch halfway.",35]
  ]}
];
let activePlan=null, activeExercise=0, secondsLeft=0, timerHandle=null, timerRunning=false;
function stopTimer(){if(timerHandle)clearInterval(timerHandle);timerHandle=null;timerRunning=false;}
function fmtTime(n){return `${String(Math.floor(n/60)).padStart(2,"0")}:${String(n%60).padStart(2,"0")}`;}
function demoClass(name){const n=name.toLowerCase();if(n.includes("squat")||n.includes("sit-to-stand"))return "demo-squat";if(n.includes("push-up"))return "demo-push";if(n.includes("bridge"))return "demo-bridge";if(n.includes("bird dog"))return "demo-bird";if(n.includes("stretch")||n.includes("neck")||n.includes("hamstring"))return "demo-stretch";if(n.includes("circle")||n.includes("angel"))return "demo-arms";if(n.includes("calf"))return "demo-calf";if(n.includes("dead bug"))return "demo-deadbug";return "demo-gentle";}
function updateDemo(name){const demo=$("#exercise-demo");demo.className="exercise-demo "+demoClass(name);$("#demo-caption").textContent=name.toUpperCase()+" · ANIMATED GUIDE";}
function updateTimerUI(){
  const item=activePlan?.items[activeExercise];if(!item)return;
  $("#exercise-name").textContent=item[0];$("#exercise-instructions").textContent=item[1];updateDemo(item[0]);
  $("#timer-display").textContent=fmtTime(secondsLeft);
  $("#exercise-count").textContent=`Exercise ${activeExercise+1} of ${activePlan.items.length}`;
  $("#exercise-number").textContent=String(activeExercise+1).padStart(2,"0");
  $("#exercise-progress-bar").style.width=((activeExercise+1)/activePlan.items.length*100)+"%";
  $("#timer-caption").textContent=item[0]==="Rest"?"REST TIME":"WORK TIME";
  $("#timer-start").textContent=timerRunning?"Timer running":"Start timer";
}
function startPlan(i){
  activePlan=workoutPlans[i];activeExercise=0;secondsLeft=activePlan.items[0][2];
  stopTimer();$("#guided-title").textContent=activePlan.name;$("#guided-workout").classList.remove("hidden");
  updateTimerUI();$("#guided-workout").scrollIntoView({behavior:"smooth",block:"start"});
}
function nextExercise(){
  if(!activePlan)return;stopTimer();
  if(activeExercise<activePlan.items.length-1){activeExercise++;secondsLeft=activePlan.items[activeExercise][2];updateTimerUI();}
  else {const name=activePlan.name;data.workouts.push({name,date:today()});markActivity();save().then(()=>renderWorkouts());$("#guided-title").textContent="Session complete";$("#exercise-name").textContent="You did it.";$("#exercise-instructions").textContent="Nice work showing up. Take a moment to cool down and drink some water.";$("#timer-display").textContent="✓";$("#exercise-count").textContent="Workout complete";$("#exercise-progress-bar").style.width="100%";$("#timer-caption").textContent="COMPLETED";$("#timer-start").disabled=true;}
}
function renderWorkouts(){
  $("#workout-list").innerHTML=workoutPlans.map((w,i)=>`<article class="workout"><div class="workout-symbol">${["◈","✳","⌁","◇","△"][i]}</div><div class="workout-info"><strong>${w.name}</strong><p>${w.meta}</p><small>${w.items.length} timed steps · instructions included</small></div><button data-workout="${i}">Start</button></article>`).join("");
  $$("[data-workout]").forEach(b=>b.addEventListener("click",()=>{const start=$("#timer-start");start.disabled=false;startPlan(+b.dataset.workout);}));
  const todayWorkouts=data.workouts.filter(w=>w.date===today());
  $("#workout-history").innerHTML=todayWorkouts.length?todayWorkouts.map(w=>`<div class="task"><span>${escapeHtml(w.name)}</span><small>Completed</small></div>`).join(""):'<p class="muted">No workouts logged yet today.</p>';
}
$("#timer-start").addEventListener("click",()=>{
  if(!activePlan||timerRunning)return;timerRunning=true;updateTimerUI();
  timerHandle=setInterval(()=>{secondsLeft--;$("#timer-display").textContent=fmtTime(Math.max(0,secondsLeft));if(secondsLeft<=0){stopTimer();nextExercise();}},1000);
});
$("#timer-pause").addEventListener("click",()=>{stopTimer();updateTimerUI();});
$("#timer-skip").addEventListener("click",nextExercise);
$("#close-workout").addEventListener("click",()=>{stopTimer();$("#guided-workout").classList.add("hidden");activePlan=null;});
const products=[
  {brand:"QV",name:"QV Face Gentle Cleanser 200g",type:"cleanser",price:"$9.39–$12.50",store:"Chemist Warehouse / Coles",url:"https://www.chemistwarehouse.com.au/search?searchtext=QV%20Face%20Gentle%20Cleanser",desc:"Gentle face cleanser option; prices vary by retailer and promotion."},
  {brand:"CeraVe",name:"Hydrating Cleanser 473ml",type:"cleanser",price:"$16.82–$23.49",store:"Chemist Warehouse",url:"https://www.chemistwarehouse.com.au/search?searchtext=CeraVe%20Hydrating%20Cleanser",desc:"Large bottle; check the price and size before buying."},
  {brand:"Cetaphil",name:"Gentle Skin Cleanser",type:"cleanser",price:"From $11.89",store:"Chemist Warehouse",url:"https://www.chemistwarehouse.com.au/search?searchtext=Cetaphil%20Gentle%20Skin%20Cleanser",desc:"Simple gentle cleanser; confirm the size matches the price."},
  {brand:"The Ordinary",name:"Natural Moisturizing Factors + HA",type:"moisturiser",price:"Around $19.90",store:"Myer / The Ordinary",url:"https://theordinary.com/en-au/search?q=Natural%20Moisturizing%20Factors%20HA",desc:"Straightforward daily moisturiser; compare sizes and shipping."},
  {brand:"QV",name:"Face Moisturising Day Cream SPF 30",type:"moisturiser",price:"Around $18–$20",store:"Chemist Warehouse / Coles",url:"https://www.chemistwarehouse.com.au/search?searchtext=QV%20Face%20Day%20Moisturiser",desc:"Day moisturiser with SPF 30; for stronger sun protection, choose broad-spectrum SPF 50+ sunscreen."},
  {brand:"CeraVe",name:"Moisturising Cream 454g",type:"moisturiser",price:"$17.45–$27.99",store:"Chemist Warehouse",url:"https://www.chemistwarehouse.com.au/search?searchtext=CeraVe%20Moisturising%20Cream",desc:"Large tub; richer texture may suit dry skin better than oily skin."},
  {brand:"Cancer Council",name:"Face Day Wear SPF 50+",type:"sunscreen",price:"Around $9.47–$20.49",store:"Chemist Warehouse / Priceline",url:"https://www.chemistwarehouse.com.au/search?searchtext=Cancer%20Council%20Face%20Day%20Wear%20SPF50",desc:"Australian sunscreen option; check exact finish, size and SPF 50+ label."},
  {brand:"NIVEA",name:"UV Face Shine Control SPF 50+",type:"sunscreen",price:"Around $7.50–$16.49",store:"Coles / Chemist Warehouse",url:"https://www.chemistwarehouse.com.au/search?searchtext=NIVEA%20UV%20Face%20Shine%20Control",desc:"Matte-finish option; check current formulation and stock."}
];
function renderProducts(){
  const filtered=products.filter(p=>productFilter==="all"||p.type===productFilter);
  $("#product-list").innerHTML=filtered.map(p=>`<article class="product"><div class="product-top"><div><div class="brand">${p.brand}</div><h3>${p.name}</h3></div><span class="type">${p.type}</span></div><p>${p.desc}</p><div class="product-buy"><strong>${p.price}</strong><small>${p.store} · indicative AUD price</small><a href="${p.url}" target="_blank" rel="noopener">Find / buy product ↗</a></div></article>`).join("");
}
function renderExtras(){
  data.habits=data.habits||[];data.sleepLog=data.sleepLog||[];data.journal=data.journal||{};
  $("#habit-list").innerHTML=data.habits.length?data.habits.map((h,i)=>`<label class="task habit-task"><input type="checkbox" data-habit="${i}" ${h.done?"checked":""}><span>${escapeHtml(h.name)}</span><button type="button" class="remove-habit" data-remove-habit="${i}" aria-label="Remove habit">×</button></label>`).join(""):'<p class="muted">Add your first habit above.</p>';
  $$("[data-habit]").forEach(el=>el.addEventListener("change",async()=>{data.habits[+el.dataset.habit].done=el.checked;if(el.checked)markActivity();await save();}));
  $$("[data-remove-habit]").forEach(el=>el.addEventListener("click",async()=>{data.habits.splice(+el.dataset.removeHabit,1);await save();renderExtras();}));
  $("#sleep-status").textContent=data.sleepLog[0]?.date===today()?`Saved: ${data.sleepLog[0].hours} hours`:"Log last night's sleep above.";
  $("#sleep-history").innerHTML=data.sleepLog.length?data.sleepLog.map(x=>`<div class="task"><span>${escapeHtml(x.date)}</span><strong>${x.hours} hrs</strong></div>`).join(""):'<p class="muted">Your sleep log will appear here.</p>';
  $("#journal-entry").value=data.journal[today()]||"";
  const entries=Object.entries(data.journal).sort((a,b)=>b[0].localeCompare(a[0])).filter(([d])=>d!==today());
  $("#journal-history").innerHTML=entries.length?entries.slice(0,10).map(([d,v])=>`<article class="journal-entry"><strong>${escapeHtml(d)}</strong><p>${escapeHtml(v)}</p></article>`).join(""):'<p class="muted">Your previous reflections will appear here.</p>';
}
function dateKey(d){return d.toLocaleDateString("en-CA");}
function activeStreak(){let n=0,d=new Date(),days=new Set(data.activityDays||[]);if(!days.has(dateKey(d))){d.setDate(d.getDate()-1);}for(let i=0;i<365;i++){if(!days.has(dateKey(d)))break;n++;d.setDate(d.getDate()-1);}return n;}
function renderInsights(){const now=new Date(),days=[];for(let i=6;i>=0;i--){const d=new Date(now);d.setDate(d.getDate()-i);const k=dateKey(d);const done=data.workouts.some(w=>w.date===k)||!!data.journal[k]||Object.values(data.completed||{}).some(Boolean)&&k===today();days.push({d,k,done});}$("#week-strip").innerHTML=days.map(x=>`<div class="week-day"><span>${x.d.toLocaleDateString(undefined,{weekday:"short"})}</span><b class="${x.done?"day-done":""}">${x.d.getDate()}</b><small>${x.done?"•":" "}</small></div>`).join("");const streak=activeStreak();$("#streak-label").textContent=streak+" day streak";$("#insight-streak").textContent=streak+" days";$("#insight-workouts").textContent=data.workouts.length;$("#insight-habits").textContent=data.habits.filter(h=>h.done).length;$("#insight-journal").textContent=Object.keys(data.journal).length;$("#weekly-reflection").textContent=`You've logged ${data.workouts.length} workouts and ${Object.keys(data.journal).length} journal entries in total. Keep the habits that feel helpful; it's okay to take rest days.`;$("#mood-status").textContent=data.moodLog[today()]?`Today's check-in: ${data.moodLog[today()]}`:"No check-in saved yet.";$("#weekly-goal").value=data.weeklyGoal||"";}
function renderReminders(){const perm=("Notification" in window)?Notification.permission:"unsupported";$("#notification-status").textContent=perm==="granted"?"Notifications are allowed. Reminders are checked while GLOWUP is open.":perm==="denied"?"Notifications are blocked in browser settings. You can change this in your browser's site settings.":"Allow notifications to receive reminders while GLOWUP is open.";$("#enable-notifications").textContent=perm==="granted"?"Notifications enabled":"Enable notifications";$("#reminder-list").innerHTML=data.reminders.map((r,i)=>`<div class="reminder-row"><div><strong>${escapeHtml(r.label)}</strong><small>${r.time}</small></div><label class="switch"><input type="checkbox" data-reminder="${i}" ${r.enabled?"checked":""}><span></span></label><button class="remove-habit" data-remove-reminder="${i}" aria-label="Delete reminder">×</button></div>`).join("");$$('[data-reminder]').forEach(el=>el.addEventListener('change',async()=>{data.reminders[+el.dataset.reminder].enabled=el.checked;await save();}));$$('[data-remove-reminder]').forEach(el=>el.addEventListener('click',async()=>{data.reminders.splice(+el.dataset.removeReminder,1);await save();renderReminders();}));}
let reminderLoop=null;function startReminderChecks(){if(reminderLoop)clearInterval(reminderLoop);reminderLoop=setInterval(async()=>{if(!data||!("Notification" in window)||Notification.permission!=="granted")return;const now=new Date(),hh=String(now.getHours()).padStart(2,"0"),mm=String(now.getMinutes()).padStart(2,"0"),stamp=today()+"_"+hh+":"+mm;for(const r of data.reminders||[]){if(r.enabled&&r.time===hh+":"+mm&&sessionStorage.getItem("glowup_fired_"+stamp+"_"+r.label)!=="1"){sessionStorage.setItem("glowup_fired_"+stamp+"_"+r.label,"1");const title="GLOWUP reminder";const body=r.label+" — take a moment for yourself.";if(navigator.serviceWorker?.controller){navigator.serviceWorker.ready.then(reg=>reg.showNotification(title,{body,icon:"./icon-192.png",tag:stamp+ r.label})).catch(()=>new Notification(title,{body}));}else new Notification(title,{body});}}},15000);}
function downloadBlob(blob,name){const a=document.createElement('a'),url=URL.createObjectURL(blob);a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function render(){
  $("#today-label").textContent=prettyDate().toUpperCase();
  $("#date-pill").textContent=new Date().toLocaleDateString(undefined,{month:"short",day:"numeric"});
  $("#completion").textContent=completion()+"%";$("#completion-bar").style.width=completion()+"%";
  $("#dash-water").textContent=data.water.toLocaleString()+" ml";$("#dash-water-goal").textContent="Goal: "+data.waterGoal.toLocaleString()+" ml";
  $("#dash-steps").textContent=data.steps.toLocaleString();$("#dash-steps-goal").textContent="Goal: "+data.stepsGoal.toLocaleString()+" steps";
  const workouts=data.workouts.filter(w=>w.date===today()).length;
  $("#dash-workouts").textContent=workouts;$("#dash-routines").textContent=completedCount()+"/"+allTasks().length;
  $("#dashboard-tasks").innerHTML=allTasks().slice(0,5).map(taskHtml).join("");bindTasks();
  $("#water-total").textContent=data.water.toLocaleString()+" ml";$("#water-percent").textContent=Math.min(100,Math.round(data.water/data.waterGoal*100))+"%";
  $("#water-ring").style.background=`conic-gradient(#eee ${Math.min(100,data.water/data.waterGoal*100)*3.6}deg,#333 0deg)`;
  $("#water-goal").value=data.waterGoal;$("#steps-total").textContent=data.steps.toLocaleString();
  $("#steps-bar").style.width=Math.min(100,data.steps/data.stepsGoal*100)+"%";
  $("#steps-remaining").textContent=Math.max(0,data.stepsGoal-data.steps).toLocaleString()+" steps to go";$("#steps-goal-label").textContent="Goal: "+data.stepsGoal.toLocaleString();
  $("#steps-goal").value=data.stepsGoal;
  $("#progress-water").textContent=data.water.toLocaleString()+" ml";$("#progress-steps").textContent=data.steps.toLocaleString();
  $("#progress-workouts").textContent=workouts;$("#progress-tasks").textContent=completion()+"%";
  renderRoutine();renderWorkouts();renderProducts();renderExtras();renderInsights();renderReminders();renderV5();
}
function showPage(page){
  $$(".page").forEach(p=>p.classList.toggle("active",p.id===page));
  $$(".nav-item").forEach(b=>b.classList.toggle("active",b.dataset.page===page));
  window.scrollTo({top:0,behavior:"smooth"});
}
$$(".nav-item").forEach(b=>b.addEventListener("click",()=>showPage(b.dataset.page)));
$$("[data-go]").forEach(b=>b.addEventListener("click",()=>showPage(b.dataset.go)));
$$("[data-routine]").forEach(b=>b.addEventListener("click",()=>{$$(".routine-tabs .chip").forEach(x=>x.classList.toggle("active",x===b));routineMode=b.dataset.routine;renderRoutine();}));
$("#add-task").addEventListener("click",async()=>{const input=$("#new-task"),v=input.value.trim();if(!v)return;data.routines[routineMode].push(v);input.value="";await save();render();});
$("#add-habit").addEventListener("click",async()=>{const input=$("#new-habit"),v=input.value.trim();if(!v)return;data.habits.push({name:v,done:false});input.value="";await save();renderExtras();});
$("#save-sleep").addEventListener("click",async()=>{const h=Number($("#sleep-hours").value);if(!Number.isFinite(h)||h<0||h>24)return;data.sleepLog.unshift({date:today(),hours:h});data.sleepLog=data.sleepLog.slice(0,30);await save();$("#sleep-hours").value="";renderExtras();});
$("#save-journal").addEventListener("click",async()=>{data.journal[today()]=$("#journal-entry").value;if(data.journal[today()].trim())markActivity();await save();$("#journal-status").textContent="Saved privately on this device.";renderExtras();});
$$("[data-water]").forEach(b=>b.addEventListener("click",async()=>{data.water+=+b.dataset.water;await save();render();}));
$("#save-water-goal").addEventListener("click",async()=>{data.waterGoal=Math.max(500,Math.min(6000,+$("#water-goal").value||2000));await save();render();});
$("#save-steps").addEventListener("click",async()=>{data.steps=Math.max(0,Math.min(100000,+$("#steps-input").value||0));await save();$("#steps-input").value="";render();});
$("#save-steps-goal").addEventListener("click",async()=>{data.stepsGoal=Math.max(1000,Math.min(30000,+$("#steps-goal").value||8000));await save();render();});
$$("[data-filter]").forEach(b=>b.addEventListener("click",()=>{productFilter=b.dataset.filter;$$("[data-filter]").forEach(x=>x.classList.toggle("active",x===b));renderProducts();}));
$("#reset-data").addEventListener("click",async()=>{if(confirm("Delete all GLOWUP data on this device? This cannot be undone.")){localStorage.removeItem(STORE);localStorage.removeItem(SALT);lock();$("#lock-copy").textContent="Create a new PIN to start again.";}});
$$("[data-mood]").forEach(b=>b.addEventListener("click",async()=>{data.moodLog[today()]=b.dataset.mood;markActivity();await save();renderInsights();}));
$("#enable-notifications").addEventListener("click",async()=>{if(!("Notification" in window)){alert("This browser does not support notifications.");return;}const permission=await Notification.requestPermission();renderReminders();if(permission==="granted"){startReminderChecks();new Notification("GLOWUP is ready",{body:"Your reminders are enabled while the app is open."});}});
$("#add-reminder").addEventListener("click",async()=>{const label=$("#reminder-label").value.trim(),time=$("#reminder-time").value;if(!label||!time)return;data.reminders.push({label,time,enabled:true});$("#reminder-label").value="";await save();renderReminders();});
$("#save-weekly-goal").addEventListener("click",async()=>{data.weeklyGoal=$("#weekly-goal").value.trim();await save();$("#goal-status").textContent="Your weekly focus has been saved.";});
$("#export-backup").addEventListener("click",()=>{const payload={format:"GLOWUP-ENCRYPTED-BACKUP",version:1,salt:localStorage.getItem(SALT),store:localStorage.getItem(STORE)};downloadBlob(new Blob([JSON.stringify(payload,null,2)],{type:"application/json"}),"glowup-encrypted-backup.json");});
$("#import-backup").addEventListener("change",async e=>{const file=e.target.files[0];if(!file)return;try{const b=JSON.parse(await file.text());if(b.format!=="GLOWUP-ENCRYPTED-BACKUP"||!b.salt||!b.store)throw new Error();if(!confirm("Restore this backup? It will replace the GLOWUP data in this browser."))return;localStorage.setItem(SALT,b.salt);localStorage.setItem(STORE,b.store);alert("Backup restored. Reload GLOWUP and enter the PIN used when the backup was created.");location.reload();}catch(_){alert("That backup file isn't valid.");}e.target.value="";});
let breathInterval=null,breathStep=0;$("#breathing-start").addEventListener("click",()=>{const el=$("#breathing-guide");el.classList.remove("hidden");if(breathInterval)clearInterval(breathInterval);const phases=["Breathe in gently…","Breathe out slowly…"];breathStep=0;el.textContent=phases[0];breathInterval=setInterval(()=>{breathStep++;if(breathStep>=8){clearInterval(breathInterval);breathInterval=null;el.textContent="One minute complete. Take that calm feeling with you.";return;}el.textContent=phases[breathStep%2];},7500);});
if("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("./sw.js").then(()=>{if(data)startReminderChecks();}).catch(()=>{});


/* GLOWUP v5 — movement, gym, nutrition, sleep, appearance, coach and focus studios */
function renderV5(){
  const walks=(data.walks||[]).filter(w=>w.date===today());
  const wh=document.querySelector('#walk-history');if(wh)wh.innerHTML=walks.length?walks.map(w=>`<div class="task"><span>${w.minutes} min walk · ${w.km||0} km</span><small>${w.date}</small></div>`).join(''):'<p class="muted">No walks logged today yet.</p>';
  const plans=document.querySelector('#custom-plans');if(plans)plans.innerHTML=(data.gymPlans||[]).length?data.gymPlans.map((x,i)=>`<div class="task"><span><b>${escapeHtml(x.exercise)}</b><small>${escapeHtml(x.plan)} · ${x.sets} sets × ${x.reps} reps</small></span><button class="remove-habit" data-del-plan="${i}">×</button></div>`).join(''):'<p class="muted">Create your first plan above.</p>';
  document.querySelectorAll('[data-del-plan]').forEach(b=>b.addEventListener('click',async()=>{data.gymPlans.splice(+b.dataset.delPlan,1);await save();renderV5();}));
  const gh=document.querySelector('#gym-history');if(gh)gh.innerHTML=(data.gymLogs||[]).slice().reverse().slice(0,20).map(x=>`<div class="task"><span><b>${escapeHtml(x.exercise)}</b><small>${x.sets} × ${x.reps} reps · ${x.weight} kg</small></span><small>${x.date}</small></div>`).join('')||'<p class="muted">Your gym performance log will appear here.</p>';
  const meals=(data.meals||[]).filter(x=>x.date===today());const sum=k=>meals.reduce((n,m)=>n+(Number(m[k])||0),0);
  for(const [id,val] of [['nutrition-cal',sum('cal')],['nutrition-protein',sum('protein')+' g'],['nutrition-carbs',sum('carbs')+' g'],['nutrition-fat',sum('fat')+' g']]){const el=document.getElementById(id);if(el)el.textContent=val;}
  const mh=document.querySelector('#meal-history');if(mh)mh.innerHTML=meals.map(m=>`<div class="task"><span><b>${escapeHtml(m.name)}</b><small>${m.cal} kcal · P ${m.protein}g · C ${m.carbs}g · F ${m.fat}g</small></span></div>`).join('')||'<p class="muted">No meals logged today.</p>';
  const q=data.sleepCheckins?.[0];if(q){const wake=document.querySelector('#sleep-wake'),notes=document.querySelector('#sleep-notes');if(wake)wake.value=q.wake||'Choose one';if(notes)notes.value=q.notes||'';document.querySelectorAll('[data-quality]').forEach(b=>b.classList.toggle('active',+b.dataset.quality===+q.quality));}
  const review=document.querySelector('#evening-review');if(review)review.value=data.eveningReviews?.[today()]||'';
}
const saveWalk=document.querySelector('#save-walk');if(saveWalk)saveWalk.addEventListener('click',async()=>{const minutes=+document.querySelector('#walk-minutes').value,km=+document.querySelector('#walk-distance').value||0;if(!minutes||minutes<1){alert('Enter your walk duration first.');return;}data.walks=data.walks||[];data.walks.push({date:today(),minutes,km});markActivity();await save();document.querySelector('#walk-minutes').value='';document.querySelector('#walk-distance').value='';document.querySelector('#walk-status').textContent='Walk saved. Nice work getting outside.';renderV5();});
const addSteps=document.querySelector('#add-steps');if(addSteps)addSteps.addEventListener('click',async()=>{const n=+document.querySelector('#steps-add-input').value;if(!n||n<1)return;data.steps=Math.min(100000,data.steps+n);document.querySelector('#steps-add-input').value='';markActivity();await save();render();});
const savePlan=document.querySelector('#save-plan');if(savePlan)savePlan.addEventListener('click',async()=>{const plan=document.querySelector('#plan-name').value.trim()||'My workout',exercise=document.querySelector('#plan-exercise').value.trim();if(!exercise){alert('Add an exercise name.');return;}data.gymPlans=data.gymPlans||[];data.gymPlans.push({plan,exercise,sets:Math.max(1,+document.querySelector('#plan-sets').value||3),reps:Math.max(1,+document.querySelector('#plan-reps').value||10)});document.querySelector('#plan-exercise').value='';await save();renderV5();});
const saveGym=document.querySelector('#save-gym-log');if(saveGym)saveGym.addEventListener('click',async()=>{const exercise=document.querySelector('#log-exercise').value.trim();if(!exercise){alert('Enter an exercise name.');return;}data.gymLogs=data.gymLogs||[];data.gymLogs.push({date:today(),exercise,weight:+document.querySelector('#log-weight').value||0,sets:+document.querySelector('#log-sets').value||1,reps:+document.querySelector('#log-reps').value||1});markActivity();await save();document.querySelector('#log-exercise').value='';renderV5();});
const saveMeal=document.querySelector('#save-meal');if(saveMeal)saveMeal.addEventListener('click',async()=>{const name=document.querySelector('#meal-name').value.trim();if(!name){alert('Enter a meal name.');return;}data.meals=data.meals||[];data.meals.push({date:today(),name,cal:+document.querySelector('#meal-cal').value||0,protein:+document.querySelector('#meal-protein').value||0,carbs:+document.querySelector('#meal-carbs').value||0,fat:+document.querySelector('#meal-fat').value||0});markActivity();await save();['meal-name','meal-cal','meal-protein','meal-carbs','meal-fat'].forEach(id=>document.getElementById(id).value='');renderV5();});
function bindLocalPreview(inputId,imgId){const input=document.getElementById(inputId),img=document.getElementById(imgId);if(!input||!img)return;input.addEventListener('change',()=>{const f=input.files?.[0];if(!f)return;if(!f.type.startsWith('image/'))return;const reader=new FileReader();reader.onload=()=>{img.src=reader.result;img.classList.remove('hidden');};reader.readAsDataURL(f);});}
bindLocalPreview('food-photo','food-preview');bindLocalPreview('physique-photo','physique-preview');bindLocalPreview('posture-photo','posture-preview');bindLocalPreview('outfit-photo','outfit-preview');
const outfitBtn=document.querySelector('#rate-outfit');if(outfitBtn)outfitBtn.addEventListener('click',()=>{const fit=document.querySelector('#outfit-fit').value,palette=document.querySelector('#outfit-colour').value;let tip=fit==='Too tight'?'Try a more comfortable fit with room to move.':fit==='Too loose'?'Try balancing a relaxed piece with a more structured item.':'Your fit choice sounds comfortable.';tip+=' '+(palette==='Monochrome'?'Keep contrast with different textures or shades.':palette==='Neutral'?'Neutrals are easy to coordinate; add one accent if you want.':palette==='Complementary'?'Keep one colour dominant and use the other as an accent.':'Choose two main colours and repeat one small detail.');document.querySelector('#outfit-feedback').textContent=tip+' This is a style checklist, not an AI photo rating.';});
const dailyPlanBtn=document.querySelector('#build-daily-plan');if(dailyPlanBtn)dailyPlanBtn.addEventListener('click',()=>{const f=document.querySelector('#plan-focus').value;const plans={'Balanced day':['Drink water regularly','Complete one morning routine','Take a short walk','Eat regular balanced meals','Wind down before bed'],'Fitness and movement':['Choose a manageable workout','Warm up and use comfortable form','Eat a meal with protein and carbohydrates','Take a recovery break','Log how the session felt'],'Study and focus':['Choose one priority task','Work for 25 minutes without distractions','Take a 5-minute break','Complete one more focused session','Prepare tomorrow’s first task'],'Confidence and social skills':['Practise speaking clearly for one minute','Start one friendly conversation','Ask someone a genuine question','Notice one thing you did well','Reflect without judging yourself'],'Rest and recovery':['Keep movement gentle','Eat regular meals','Take screen breaks','Do a calming activity','Aim for a consistent bedtime']};document.querySelector('#daily-plan-result').innerHTML=plans[f].map(x=>`<label><input type="checkbox"> ${x}</label>`).join('');});
const voiceBtn=document.querySelector('#voice-practice');if(voiceBtn)voiceBtn.addEventListener('click',()=>{const el=document.querySelector('#voice-status');el.textContent='60-second practice started. Read the prompt slowly, pause between sentences and focus on clear, comfortable speech.';let left=60;voiceBtn.disabled=true;const t=setInterval(()=>{left--;el.textContent=`Practice: ${left} seconds remaining. Keep your pace relaxed.`;if(left<=0){clearInterval(t);voiceBtn.disabled=false;el.textContent='Practice complete. What felt clearer this time?';}},1000);});
const saveReview=document.querySelector('#save-evening-review');if(saveReview)saveReview.addEventListener('click',async()=>{data.eveningReviews=data.eveningReviews||{};data.eveningReviews[today()]=document.querySelector('#evening-review').value;await save();document.querySelector('#evening-status').textContent='Evening review saved privately.';});
const saveSleepCheck=document.querySelector('#save-sleep-checkin');if(saveSleepCheck)saveSleepCheck.addEventListener('click',async()=>{const selected=document.querySelector('[data-quality].active');data.sleepCheckins=data.sleepCheckins||[];data.sleepCheckins.unshift({date:today(),quality:selected?.dataset.quality||3,wake:document.querySelector('#sleep-wake').value,notes:document.querySelector('#sleep-notes').value});data.sleepCheckins=data.sleepCheckins.slice(0,30);await save();document.querySelector('#sleep-status').textContent='Sleep check-in saved.';});
document.querySelectorAll('[data-quality]').forEach(b=>b.addEventListener('click',()=>document.querySelectorAll('[data-quality]').forEach(x=>x.classList.toggle('active',x===b))));
const saveWind=document.querySelector('#save-winddown');if(saveWind)saveWind.addEventListener('click',async()=>{data.winddownDone=[...document.querySelectorAll('#winddown-list input')].map(x=>x.checked);await save();document.querySelector('#winddown-status').textContent='Wind-down checklist saved.';});
const calcBed=document.querySelector('#calculate-bedtime');if(calcBed)calcBed.addEventListener('click',()=>{const [h,m]=document.querySelector('#wake-time').value.split(':').map(Number),hours=+document.querySelector('#sleep-target').value;let d=new Date();d.setHours(h,m,0,0);d=new Date(d.getTime()-hours*3600000);document.querySelector('#bedtime-result').textContent=`Aim to be asleep around ${d.toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})}. Allow extra time to wind down and fall asleep.`;});
document.querySelectorAll('[data-sound]').forEach(b=>b.addEventListener('click',()=>{document.querySelector('#sound-status').textContent=b.dataset.sound==='silence'?'Silence selected — enjoy a quiet reset.':`${b.dataset.sound[0].toUpperCase()+b.dataset.sound.slice(1)} selected. Ambient audio playback can be added in a later audio update.`;}));
let focusTicker=null,focusLeft=1500;const focusClock=document.querySelector('#focus-clock');function showFocus(){if(focusClock)focusClock.textContent=fmtTime(focusLeft);}const focusStart=document.querySelector('#focus-start');if(focusStart)focusStart.addEventListener('click',()=>{if(focusTicker)return;focusLeft=Math.max(60,(+document.querySelector('#focus-minutes').value||25)*60);showFocus();document.querySelector('#focus-status').textContent='Focus session running. One task at a time.';focusTicker=setInterval(()=>{focusLeft--;showFocus();if(focusLeft<=0){clearInterval(focusTicker);focusTicker=null;document.querySelector('#focus-status').textContent='Focus session complete. Take a short break.';if('Notification'in window&&Notification.permission==='granted')new Notification('GLOWUP',{body:'Focus session complete — take a short break.'});}},1000);});const focusReset=document.querySelector('#focus-reset');if(focusReset)focusReset.addEventListener('click',()=>{if(focusTicker)clearInterval(focusTicker);focusTicker=null;focusLeft=Math.max(60,(+document.querySelector('#focus-minutes').value||25)*60);showFocus();document.querySelector('#focus-status').textContent='Timer reset.';});
const estimateFood=document.querySelector('#estimate-food');if(estimateFood)estimateFood.addEventListener('click',()=>{const values={banana:[105,1.3,27,0.4],egg:[72,6.3,0.4,4.8],chicken:[165,31,0,3.6],rice:[205,4.3,45,0.4],oats:[152,5.3,27,2.7],yogurt:[100,17,6,0.7],toast:[90,4,16,1.2]};const v=values[document.querySelector('#food-estimate').value];if(!v){alert('Choose a food first.');return;}['meal-cal','meal-protein','meal-carbs','meal-fat'].forEach((id,i)=>document.getElementById(id).value=v[i]);if(!document.querySelector('#meal-name').value)document.querySelector('#meal-name').value=document.querySelector('#food-estimate').selectedOptions[0].textContent;});


// GLOWUP AI connection — requests go through the Cloudflare Worker; the API key stays server-side.
const GLOWUP_AI_ENDPOINT = 'https://glowup-ai.enzoaktree.workers.dev/api/analyze';
async function glowupAI(task, prompt, file, resultId, button) {
  const output = document.getElementById(resultId);
  if (!output) return;
  const original = button?.textContent || 'Analyse with AI';
  if (button) { button.disabled = true; button.textContent = 'Analysing…'; }
  output.textContent = 'Sending your request securely to GLOWUP AI…';
  try {
    let image = '';
    if (file) {
      if (!file.type.startsWith('image/')) throw new Error('Please choose an image file.');
      if (file.size > 4 * 1024 * 1024) throw new Error('Please choose an image smaller than 4 MB.');
      image = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error('Could not read that image.'));
        reader.readAsDataURL(file);
      });
    }
    const response = await fetch(GLOWUP_AI_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ task, prompt: prompt || '', image })
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || `AI request failed (${response.status}).`);
    output.textContent = payload.answer || 'No answer was returned.';
  } catch (error) {
    output.textContent = `Couldn't complete the AI request: ${error.message}`;
  } finally {
    if (button) { button.disabled = false; button.textContent = original; }
  }
}
function bindAIPhoto(buttonId, inputId, task, resultId, promptFn) {
  const button = document.getElementById(buttonId);
  if (!button) return;
  button.addEventListener('click', () => {
    const file = document.getElementById(inputId)?.files?.[0];
    if (!file) { document.getElementById(resultId).textContent = 'Choose a photo first.'; return; }
    glowupAI(task, promptFn ? promptFn() : '', file, resultId, button);
  });
}
bindAIPhoto('scan-food-ai', 'food-photo', 'food', 'food-ai-result', () => 'Identify the foods and estimate nutrition for the visible portion.');
bindAIPhoto('scan-physique-ai', 'physique-photo', 'physique', 'physique-ai-result', () => 'Give supportive observations about visible training progress. Avoid body-fat estimates or attractiveness judgments.');
bindAIPhoto('scan-posture-ai', 'posture-photo', 'posture', 'posture-ai-result', () => 'Describe only visible posture patterns and offer gentle general suggestions. This is not a medical assessment.');
bindAIPhoto('scan-outfit-ai', 'outfit-photo', 'outfit', 'outfit-ai-result', () => `Please review outfit colour coordination and styling. My fit preference: ${document.getElementById('outfit-fit')?.value || 'unspecified'}. Palette: ${document.getElementById('outfit-colour')?.value || 'unspecified'}.`);
const askCoach = document.getElementById('ask-ai-coach');
if (askCoach) askCoach.addEventListener('click', () => {
  const prompt = document.getElementById('ai-coach-prompt')?.value.trim();
  if (!prompt) { document.getElementById('ai-coach-result').textContent = 'Type a question first.'; return; }
  glowupAI('coach', prompt, null, 'ai-coach-result', askCoach);
});
