/* Noor PWA (iPhone) web bridges — honest Safari limits */
(function(){
"use strict";
var LS=window.localStorage;
function dl(name,blob){var a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();setTimeout(function(){URL.revokeObjectURL(a.href);a.remove()},800)}
/* TTS via device speech synthesis (Arabic voice if Safari provides one) */
var ttsState='unavailable';
window.NoorTts={
 isAvailable:function(){return !!window.speechSynthesis},
 state:function(){return window.speechSynthesis?ttsState:'unavailable'},
 speak:function(text){this.speakId(text,null)},
 speakId:function(text,id){
   if(!window.speechSynthesis){ttsState='unavailable';if(id&&window.onNoorTtsDone)onNoorTtsDone(id);return}
   try{speechSynthesis.cancel();var u=new SpeechSynthesisUtterance(String(text));u.lang='ar-EG';u.rate=.92;
   var vs=speechSynthesis.getVoices().filter(function(v){return /^ar/i.test(v.lang)});if(vs.length)u.voice=vs[0];
   ttsState='speaking';
   u.onend=u.onerror=function(){ttsState='ready';if(id&&window.onNoorTtsDone)onNoorTtsDone(id)};
   speechSynthesis.speak(u);}catch(e){ttsState='unavailable';if(id&&window.onNoorTtsDone)onNoorTtsDone(id)}
 },
 stop:function(){try{speechSynthesis.cancel()}catch(e){}ttsState='ready'}
};
if(window.speechSynthesis){ttsState='ready';speechSynthesis.onvoiceschanged=function(){}}
/* Speech recognition where Safari supports it; otherwise typed commands remain */
var rec=null,lastErr='';
window.NoorSpeech={
 isAvailable:function(){return !!(window.SpeechRecognition||window.webkitSpeechRecognition)},
 diagnostics:function(){return JSON.stringify({available:this.isAvailable(),permission:true,service:'Safari Web Speech',onDevice:false,lastError:lastErr,attempts:0,lang:'ar-EG',durationMs:0,gotReady:false,gotBegin:false,gotPartial:false,maxRms:null,device:navigator.userAgent,sdk:0})},
 start:function(){
   var SR=window.SpeechRecognition||window.webkitSpeechRecognition;
   if(!SR){if(window.onSpeechEvent)onSpeechEvent({type:'error',code:'UNAVAILABLE'});return}
   try{rec=new SR();rec.lang='ar-EG';rec.interimResults=true;rec.maxAlternatives=3;rec.continuous=false;
   rec.onstart=function(){if(window.onSpeechEvent)onSpeechEvent({type:'ready'})};
   rec.onresult=function(e){var alts=[],partial='';
     for(var i=0;i<e.results.length;i++){var r=e.results[i];
       if(r.isFinal){for(var j=0;j<r.length;j++)alts.push(r[j].transcript)}
       else partial+=r[0].transcript}
     if(partial&&window.onSpeechEvent)onSpeechEvent({type:'partial',text:partial});
     if(alts.length&&window.onSpeechEvent)onSpeechEvent({type:'result',alternatives:alts,text:alts[0]})};
   rec.onerror=function(e){lastErr=e.error||'';var code=e.error==='not-allowed'?'PERMISSION_DENIED':e.error==='no-speech'?'NO_SPEECH':e.error==='network'?'NETWORK':'NO_MATCH';
     if(window.onSpeechEvent)onSpeechEvent({type:'error',code:code})};
   rec.start();}catch(e){if(window.onSpeechEvent)onSpeechEvent({type:'error',code:'UNAVAILABLE'})}
 },
 startGoogleWindow:function(){this.start()},
 cancel:function(){try{if(rec)rec.abort()}catch(e){}},
 openVoiceSettings:function(){var m='الإعدادات ← الخصوصية والأمان ← الميكروفون، وفعّل سفاري/نُور. لو التعرف الصوتي مش متاح في سفاري، اكتب أمرك في خانة الكتابة.';if(window.noorConfirm)noorConfirm({title:'إذن الميكروفون على الآيفون',body:m,ok:'حسنًا',hideCancel:true});else if(window.toast)toast(m)},
 openAppSettings:function(){this.openVoiceSettings()}
};
/* Backup via file download / share / picker */
window.NoorBackup={
 nativeDump:function(){return '{}'},nativeRestore:function(){},
 exportFile:function(json,name){dl(name,new Blob([json],{type:'application/json'}));LS.setItem('noor_pwa_last_backup',String(Date.now()));if(window.onBackupResult)onBackupResult({type:'export',ok:true})},
 shareFile:function(json,name){var f=new File([json],name,{type:'application/json'});
   if(navigator.canShare&&navigator.canShare({files:[f]})){navigator.share({files:[f],title:name}).catch(function(){});LS.setItem('noor_pwa_last_backup',String(Date.now()));return true}
   this.exportFile(json,name);return true},
 markDone:function(){LS.setItem('noor_pwa_last_backup',String(Date.now()))},
 pickRestore:function(){var inp=document.createElement('input');inp.type='file';inp.accept='.json,application/json';
   inp.onchange=function(){var f=inp.files[0];if(!f){if(window.onBackupResult)onBackupResult({type:'restore',cancelled:true});return}
     f.text().then(function(t){if(window.onBackupResult)onBackupResult({type:'restore',ok:true,text:t})})};
   inp.click()},
 saveSafety:function(json){try{LS.setItem('noor_pwa_safety',json)}catch(e){}},
 readSafety:function(){return LS.getItem('noor_pwa_safety')||''},
 safetyInfo:function(){var s=LS.getItem('noor_pwa_safety');if(!s)return '';try{var o=JSON.parse(s);return JSON.stringify({createdAt:o.createdAt||null})}catch(e){return ''}},
 reminderStatus:function(){return JSON.stringify({enabled:false,intervalDays:7,lastBackupAt:+LS.getItem('noor_pwa_last_backup')||0})},
 setReminder:function(){}
};

/* Dedicated adhan page inside the app (3.15). Honest iPhone limit:
   Safari cannot wake a closed app at prayer time, so this page opens
   when the app is open at prayer time, or from the test button in the
   banner. Stop stops the sound immediately; close returns. */
var adhanAudio=null, adhanTimer=null, adhanLastKey='';
function fmtClockMs(ms){var d=new Date(ms);var h=d.getHours(),m=d.getMinutes();
 var ap=h>=12?'م':'ص';h=h%12||12;return h+':'+(m<10?'0':'')+m+' '+ap}
window.noorAdhanPage=function(prayerName,atMs,test){
  var old=document.getElementById('adhanPage');if(old)old.remove();
  var d=document.createElement('div');d.id='adhanPage';
  d.style.cssText='position:fixed;inset:0;z-index:9999;overflow:auto;background:linear-gradient(180deg,#0b2a24,#071a16);color:#f3ead2;font-family:var(--uifont);text-align:center;padding:36px 20px;direction:rtl';
  var fajr=prayerName==='الفجر';
  d.innerHTML='<div style="width:76px;height:76px;margin:0 auto;border-radius:50%;background:#d9b45b;color:#123528;font-size:34px;font-weight:bold;line-height:76px">ن</div>'+
   '<h1 style="color:#f0d48a;font-size:32px;margin:18px 0 4px">'+(test?'تجربة الأذان':'حان وقت صلاة '+prayerName)+'</h1>'+
   '<p style="color:#b9c4b8">أذان '+prayerName+' • '+fmtClockMs(atMs||Date.now())+'</p>'+
   '<p id="adhanPageStatus" style="font-weight:bold">الله أكبر، الله أكبر — الأذان شغال</p>'+
   '<div style="background:#102e27;border:1px solid #2c5747;border-radius:20px;padding:16px;margin:14px auto;max-width:560px;font-size:20px;line-height:1.9">'+
   'الله أكبر، الله أكبر<br>أشهد أن لا إله إلا الله<br>أشهد أن محمدًا رسول الله<br>حي على الصلاة<br>حي على الفلاح<br>'+(fajr?'الصلاة خير من النوم<br>':'')+'الله أكبر، الله أكبر<br>لا إله إلا الله</div>'+
   '<div style="background:#0e2a22;border:1px solid #d9b45b;border-radius:20px;padding:16px;margin:14px auto;max-width:560px;line-height:1.9">'+
   '<b style="color:#f0d48a">الدعاء بعد الأذان</b><br>اللهم رب هذه الدعوة التامة، والصلاة القائمة، آت محمدًا الوسيلة والفضيلة، وابعثه مقامًا محمودًا الذي وعدته'+
   '<br><small style="color:#b9c4b8">حصن المسلم — الدعاء بعد الأذان (رواه البخاري)</small></div>'+
   '<button id="adhanPageStop" style="display:block;margin:14px auto;width:min(560px,100%);min-height:64px;border:0;border-radius:999px;background:#d9b45b;color:#1a1206;font-size:20px;font-weight:bold">⏹ إيقاف الأذان</button>'+
   '<button id="adhanPageClose" style="display:block;margin:8px auto;width:min(560px,100%);min-height:54px;border:1px solid #2c5747;border-radius:999px;background:transparent;color:#f3ead2;font-size:16px">إغلاق — رجوع للي كنت فيه</button>'+
   '<p style="color:#b9c4b8;font-size:13px">على الآيفون الصفحة دي بتفتح والتطبيق مفتوح؛ سفاري ما يقدرش يصحّي تطبيق مقفول وقت الصلاة.</p>';
  document.body.appendChild(d);
  try{if(adhanAudio)adhanAudio.pause();
   /* 4.05: optional 4th entry = Fajr cut («الصلاة خير من النوم»,
      Fajr only); the 1st URL is the regular cut for other prayers. */
   var VOICES={jazi:['https://cdn.jsdelivr.net/gh/kareemahmed22/noor-quran@main/voices/adhan-jazi-regular.mp3',0,'الشيخ محمد جازي عبدالله','https://cdn.jsdelivr.net/gh/kareemahmed22/noor-quran@main/voices/adhan-jazi-fajr.mp3'],
    abdulbasit_hq:['https://cdn.jsdelivr.net/gh/Kiwifu/adhan-mp3@main/Abdulbasit_Abdusamad_4_-_Egypt_%28%D8%B9%D8%A8%D8%AF_%D8%A7%D9%84%D8%A8%D8%A7%D8%B3%D8%B7_%D8%B9%D8%A8%D8%AF_%D8%A7%D9%84%D8%B5%D9%85%D8%AF_-_%D9%85%D8%B5%D8%B1%29.mp3',1.5,'الشيخ عبد الباسط عبد الصمد'],
    alafasy1:['https://cdn.aladhan.com/audio/adhans/a7.mp3',4.8,'مشاري راشد العفاسي — تسجيل ١'],
    alafasy2:['https://cdn.aladhan.com/audio/adhans/a9.mp3',0.8,'مشاري راشد العفاسي — تسجيل ٢'],
    alafasy_dubai:['https://cdn.aladhan.com/audio/adhans/a4.mp3',0,'مشاري راشد العفاسي — دبي وان'],
    zahrani:['https://cdn.aladhan.com/audio/adhans/a11-mansour-al-zahrani.mp3',0,'منصور الزهراني'],
    ozcan:['https://cdn.aladhan.com/audio/adhans/a2.mp3',0,'حافظ مصطفى أوزجان — تركيا'],
    madinah:['https://upload.wikimedia.org/wikipedia/commons/7/7c/33937_ejaz215_call-to-prayer-from-the-prophet-s-mo.ogg',0.8,'أذان المسجد النبوي']};
   var vid='default';
   try{for(var i=0;i<LS.length;i++){var k=LS.key(i);
     if(k&&/adhanVoice$/.test(k)){vid=JSON.parse(LS.getItem(k))||'default';break}}}catch(e){}
   if(vid==='abdulbasit')vid='abdulbasit_hq';
   var vv=VOICES[vid];
   adhanAudio=new Audio(vv?(fajr&&vv[3]?vv[3]:vv[0]):'adhan.mp3');
   if(vv){var stEl=document.getElementById('adhanPageStatus');
     if(stEl)stEl.textContent='الله أكبر، الله أكبر — الأذان شغال بصوت '+vv[2];
     adhanAudio.addEventListener('loadedmetadata',function(){
       try{if(vv[1])adhanAudio.currentTime=vv[1]}catch(e){}})}
   adhanAudio.onended=function(){var st=document.getElementById('adhanPageStatus');
     if(st)st.textContent='خلص الأذان — تقبل الله، وردّد الدعاء اللي تحت';
     var b=document.getElementById('adhanPageStop');if(b){b.disabled=true;b.textContent='خلص الأذان ✓'}};
   adhanAudio.play().catch(function(){});
  }catch(e){}
  document.getElementById('adhanPageStop').onclick=function(){
    try{if(adhanAudio){adhanAudio.pause();adhanAudio.currentTime=0}}catch(e){}
    var st=document.getElementById('adhanPageStatus');
    if(st)st.textContent='وقف الأذان — تقبل الله منك';
    this.disabled=true;this.textContent='وقف الأذان ✓'};
  document.getElementById('adhanPageClose').onclick=function(){d.remove()};
};
/* While the app is open, open the adhan page at prayer time (once). */
function adhanPoll(){
  try{
    if(typeof prayerTimes!=='function'||typeof city!=='function')return;
    var c=city(),now=new Date(),t=prayerTimes(now,c[1],c[2]);
    var names=['الفجر','الظهر','العصر','المغرب','العشاء'];
    var idx=[0,2,3,4,5],nowMs=now.getTime();
    for(var i=0;i<5;i++){
      var at=new Date(now.getFullYear(),now.getMonth(),now.getDate(),
        Math.floor(t[idx[i]]),Math.round((t[idx[i]]%1)*60)).getTime();
      var key=now.toDateString()+'-'+i;
      if(nowMs>=at&&nowMs<at+60000&&adhanLastKey!==key){
        adhanLastKey=key;window.noorAdhanPage(names[i],at,false);return;
      }
    }
  }catch(e){}
}
adhanTimer=setInterval(adhanPoll,15000);

/* Install + limits banner (iPhone) */
function standalone(){return window.matchMedia('(display-mode: standalone)').matches||window.navigator.standalone===true}
function banner(){
 if(LS.getItem('noor_pwa_banner_off'))return;
 var d=document.createElement('div');d.id='pwaBanner';
 d.style.cssText='margin:12px auto;max-width:760px;background:linear-gradient(160deg,var(--card2),var(--card));border:1px solid var(--gold);border-radius:16px;padding:14px 16px;color:var(--txt);font-family:var(--uifont);line-height:1.8';
 d.innerHTML='<b style="color:var(--gold2)">📱 نسخة الآيفون (PWA)</b><br>'+
  (standalone()?'التطبيق مثبّت على شاشتك الرئيسية وبيشتغل بملء الشاشة، وبياناتك محفوظة على جهازك.':
   'للتثبيت على الآيفون: افتح الرابط في <b>سفاري</b> ← زر <b>المشاركة</b> ⬆️ ← <b>إضافة إلى الشاشة الرئيسية</b> ← إضافة.')+
  '<br><small>بصراحة: على الآيفون الأذان والإشعارات والعد التنازلي والويدجت مش زي الأندرويد ومش بيشتغلوا والتطبيق مقفول؛ المواقيت والعد التنازلي جوه التطبيق شغالين. الصوت والميكروفون حسب دعم سفاري، والتلاوة محتاجة نت أول مرة. نسخة متجر آبل الأصلية محتاجة حساب مطور آبل وماك.</small>'+
  '<div style="margin-top:8px"><button id="pwaAdhanTest" style="background:#d9b45b;border:0;color:#1a1206;font-weight:bold;border-radius:999px;padding:6px 14px;margin-inline-end:8px">▶ جرّب صفحة الأذان</button><button id="pwaBannerOff" style="background:transparent;border:1px solid var(--line);color:var(--txt);border-radius:999px;padding:6px 14px">تمام، اخفي الرسالة</button></div>';
 var main=document.querySelector('main');if(main)main.prepend(d);else document.body.prepend(d);
 var at=document.getElementById('pwaAdhanTest');
 if(at)at.onclick=function(){window.noorAdhanPage('الصلاة',Date.now(),true)};
 document.getElementById('pwaBannerOff').onclick=function(){LS.setItem('noor_pwa_banner_off','1');d.remove()};
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',banner);else banner();
/* 4.02: never trap the user in an old cached version. Check for a
   new service worker on load and whenever the app returns to the
   foreground; when the new worker takes control, reload once so the
   fresh shell (and sign-in fix) actually runs. localStorage/data
   are untouched by a reload. */
if('serviceWorker' in navigator){
 var hadController=!!navigator.serviceWorker.controller;
 navigator.serviceWorker.addEventListener('controllerchange',function(){
  if(!hadController)return;
  try{if(sessionStorage.getItem('noor_sw_reloaded'))return;
   sessionStorage.setItem('noor_sw_reloaded','1')}catch(e){}
  location.reload()});
 window.addEventListener('load',function(){
  navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).then(function(reg){
   var check=function(){reg.update().catch(function(){})};
   check();
   document.addEventListener('visibilitychange',function(){
    if(document.visibilityState==='visible')check()});
  }).catch(function(){})});
}
if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(function(){});
})();
