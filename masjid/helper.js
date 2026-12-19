/* NOOR · masjid/helper.js · the session helper for volunteers who are not teachers.
   Five steps: what, group, plan, run, print. One question per screen. The plan is built by
   rules from the choices, the minutes always add up to the time chosen, and every block can be
   swapped, removed or moved. Activity ideas are proposed and say so; the two stories and their
   quiz answers are the library's own words (Path chapter 8 and chapter 11) and say so.
   Ported from the Atlas preview (masjid.js) with its flow, copy and content kept as they were;
   only the hooks changed: no phone shell, no drawn art, a light run screen, native print.
   HELPER CONTENT: written for the Atlas preview, awaiting the owner's review. Every line is
   listed in /root/audit/handoff/helper-content.md. */
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const IC={chev:'<path d="M9.2 5.5l6.5 6.5-6.5 6.5"/>',back:'<path d="M14.8 5.5L8.3 12l6.5 6.5"/>',plus:'<path d="M12 5.5v13M5.5 12h13"/>',minus:'<path d="M5.5 12h13"/>',
 play:'<path d="M8 5.8v12.4a.8.8 0 0 0 1.2.7l9.4-6.2a.8.8 0 0 0 0-1.4L9.2 5.1A.8.8 0 0 0 8 5.8Z"/>',pause:'<rect x="6" y="5" width="4.2" height="14" rx="1.6"/><rect x="13.8" y="5" width="4.2" height="14" rx="1.6"/>',
 check:'<path d="M5.5 12.6l4.4 4.4 8.6-9.6"/>',up:'<path d="M12 18.5V6M6.5 11.5L12 6l5.5 5.5"/>',down:'<path d="M12 5.5V18M6.5 12.5L12 18l5.5-5.5"/>',
 swap:'<path d="M5 9h12.5M14 5.5 17.5 9 14 12.5M19 15H6.5M10 11.5 6.5 15 10 18.5"/>',trash:'<path d="M4.5 8h15M9.5 8V5.5h5V8M6.4 8l.9 11a1.6 1.6 0 0 0 1.6 1.4h6.2a1.6 1.6 0 0 0 1.6-1.4l.9-11"/>'};
const ic=(n,c)=>'<svg class="ic ic-'+n+(c?' '+c:'')+'" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+(IC[n]||'')+'</g></svg>';
/* ---------- At the masjid: a guided session helper for volunteers who are not teachers ----------
   Five steps: what, group, plan, run, print. The plan is built by rules from the choices, the minutes always add up to the
   time chosen, and every block can be swapped, removed or moved. Activity ideas are ours and tagged as proposed;
   stories and religious text come only from NOOR's own files and say so. */
const strip=t=>t.replace(/\{\{[a-z]:[^|}]*\|([^}]*)\}\}/g,'$1');
const PROP='<span class="tag tp">Proposed activity ideas, for review</span>';
const FROMN=p=>'<span class="tag tg">From NOOR: '+esc(p)+'</span>';
const TOPREP='<span class="tag tw">Story to be prepared from NOOR sources</span>';
const POLICY='Follow your masjid’s own child safety policy';
const STORIES=[
 {id:'judi',t:'Judi Mountain, the dove and the olive branch',src:'/path/8',text:"The disembarkation order is one of the gentlest verses after one of the most terrible scenes: \"O Nuh, disembark in peace from Us, and blessings upon you and upon nations from those with you.\" Salam and barakah, peace and blessing, were the first two words of the new world. Every nation of mankind after the flood is, in the Qur'an's phrase, \"from those with him.\" Humanity is a family of flood survivors.",qs:[
  {q:'Who was told to disembark in peace?',a:'Nuh',ev:'O Nuh, disembark in peace from Us'},
  {q:'What were the first two words of the new world?',a:'Salam and barakah, peace and blessing',ev:'Salam and barakah, peace and blessing, were the first two words of the new world.'},
  {q:'Humanity is a family of what?',a:'Flood survivors',ev:'Humanity is a family of flood survivors.'}]},
 {id:'hajar',t:'Hajar, the running and the spring',src:'/path/11',text:"When the water ran out and the child was writhing with thirst, she climbed as-Safa, then al-Marwah, running through the valley between them, seven times, and heaven answered with the angel striking the ground until Zamzam sprang. \"May Allah have mercy on the mother of Isma'il,\" the Prophet ﷺ said; \"had she left it, Zamzam would have been a flowing spring.\" Her desperate search became a pillar of Hajj: every pilgrim who runs the sa'i to this day is walking in the footsteps of a trusting mother.",qs:[
  {q:'Which two places did she climb?',a:'As-Safa and al-Marwah',ev:'she climbed as-Safa, then al-Marwah'},
  {q:'How many times did she run between them?',a:'Seven times',ev:'running through the valley between them, seven times'},
  {q:'What sprang up in the valley?',a:'Zamzam',ev:'until Zamzam sprang'},
  {q:'What did her search become, every time a pilgrim runs the sa\'i?',a:'A pillar of Hajj',ev:'Her desperate search became a pillar of Hajj'}]},
 {id:'tbp',t:'A story, to be prepared',src:null,text:'',qs:[]}];
const KINDS=[
 {k:'ramadan',t:'Ramadan night',s:'Children while the adults pray taraweeh'},
 {k:'camp',t:'Holiday class or camp day',s:'A day with a start and an end'},
 {k:'daycare',t:'Daycare or drop-in hour',s:'Children come and go'},
 {k:'weekend',t:'Weekend class',s:'The same group, week by week'},
 {k:'eid',t:'Eid or family event',s:'Children with their families'}];
const AGES=['4 to 6','7 to 9','10 to 12','Mixed ages'];
const SPACES=[['hall','Corner of the prayer hall'],['room','A separate room'],['out','Outdoors']];
const BT={arrive:{t:'Arrival and headcount',w:1,lo:2,hi:10},open:{t:'Opening and three simple rules',w:1,lo:2,hi:8},story:{t:'Story',w:4,lo:4,hi:20},coop:{t:'Cooperative activity',w:5,lo:4,hi:40},move:{t:'Movement break',w:1.5,lo:3,hi:15},quiz:{t:'Quiz',w:2,lo:3,hi:15},snack:{t:'Water or snack pause',w:1.2,lo:3,hi:15},prayer:{t:'Prayer pause',w:1.2,lo:4,hi:15},wind:{t:'Quiet wind-down',w:1,lo:2,hi:10},close:{t:'Close and pickup',w:1,lo:2,hi:10},reset:{t:'Reset: shake it out',w:1,lo:2,hi:2}};
const MS={q:1,step:1,kind:'ramadan',ages:'7 to 9',n:12,helpers:2,mins:45,space:'room',quiet:false,blocks:null,removed:[],sig:'',cur:0,late:5,msg:'',uid:0,t:{left:0,run:false,id:0,end:0,b:''},pr:{name:'',title:'',date:'',inc:{sign:1,tags:1,color:1,quiz:1,cert:1,note:1}}};
const TIMES=[20,30,45,60,90];
const timeOpts=()=>MS.kind==='camp'?TIMES.concat([180]):TIMES;
const MOVEOK=()=>MS.space!=='hall'&&!MS.quiet;
/* the rules: which blocks, in which order */
function tmpl(){const m=MS.mins,half=m===180,L=[];const add=(t)=>L.push(t);
 add('arrive');add('open');add('story');add('coop');
 if((MS.kind==='camp'&&m>=45)||(MS.kind==='ramadan'&&m>=45)||m>=90||half)add('prayer');
 if(m>=30)add('snack');
 if(MOVEOK()&&m>=30)add('move');
 if(m>=75||half)add('coop');
 if(half){add('story');add('move_h')}
 add('quiz');add('wind');add('close');
 return L.filter(t=>t!=='move_h'||MOVEOK()).map(t=>t==='move_h'?'move':t)}
/* spread the minutes by weight, never below a block's floor, never above its cap, summing exactly to the total */
function alloc(types,total){const n=types.length,lo=types.map(t=>BT[t].lo),hi=types.map(t=>BT[t].hi),w=types.map(t=>BT[t].w);let slo=lo.reduce((a,b)=>a+b,0);
 let res=lo.slice();if(slo>=total){const r=lo.slice();let over=slo-total;for(let i=n-1;over>0&&i>=0;i--){const c=Math.min(over,r[i]-1);r[i]-=c;over-=c}return r}
 let rest=total-slo;const free=types.map((_,i)=>i);
 for(let pass=0;pass<8&&rest>0&&free.length;pass++){const sw=free.reduce((a,i)=>a+w[i],0);let used=0;const fr=[];
  free.forEach(i=>{const share=rest*w[i]/sw,room=hi[i]-res[i],add=Math.min(Math.floor(share),room);res[i]+=add;used+=add;fr.push([share-Math.floor(share),i])});
  rest-=used;fr.sort((a,b)=>b[0]-a[0]);for(const f of fr){if(rest<=0)break;if(res[f[1]]<hi[f[1]]){res[f[1]]++;rest--}}
  for(let k=free.length-1;k>=0;k--)if(res[free[k]]>=hi[free[k]])free.splice(k,1)}
 if(rest>0){let i=0;while(rest>0){res[i%n]++;rest--;i++}}
 return res}
const sigOf=()=>[MS.kind,MS.ages,MS.n,MS.helpers,MS.mins,MS.space,MS.quiet].join('|');
function newId(t){return t+'-'+(++MS.uid)}
function defStory(){return MS.kind==='ramadan'?0:MS.kind==='weekend'?1:2}
function genPlan(){const ty=tmpl(),m=alloc(ty,MS.mins);let first=true;const seenStory=[];
 MS.blocks=ty.map((t,i)=>{const b={id:newId(t),type:t,min:m[i],opt:0};if(t==='story'){b.opt=seenStory.length?(defStory()===0?1:0):defStory();seenStory.push(b.opt)}return b});
 MS.removed=[];MS.sig=sigOf();MS.cur=0;MS.msg='';stopTimer()}
function refit(){const ty=MS.blocks.map(b=>b.type),m=alloc(ty,MS.mins);MS.blocks.forEach((b,i)=>b.min=m[i])}
const sum=()=>MS.blocks.reduce((a,b)=>a+b.min,0);
/* ---- the content of each block: what to say, what to do, what to bring. Ours, proposed. ---- */
const teamsN=()=>Math.max(1,Math.ceil(MS.n/5)),perTeam=()=>Math.ceil(MS.n/teamsN());
function story(b){return STORIES[b.opt]||STORIES[2]}
function opts(b){const q=MS.quiet,t=teamsN();
 switch(b.type){
 case 'arrive':return [
  {t:'Name tags and headcount',say:'Welcome. Please take a name tag and come and sit with me.',do:['Greet each child at the door.','Count the children and write the number down.','Check every child is on the sign-in sheet.'],mat:['Name tags and sign-in sheet (Print step)','A pen']},
  {t:'Sign-in table and free drawing',say:'Welcome. While we wait for everyone, draw anything you like.',do:['One helper stays at the sign-in table.','The others sit with early arrivals and paper.','Count the group once everyone is here.'],mat:['Paper and crayons','Sign-in sheet (Print step)']}];
 case 'open':return [
  {t:'Three simple rules',say:(q?'Quietly: ':'')+'We have three rules. We listen when someone is speaking. We walk. We are kind with our hands and our words.',do:['Say each rule and let the children repeat it'+(q?' in a whisper':'')+'.','Ask one child to show what walking looks like.'],mat:[]},
  {t:'Three rules with a quiet signal',say:'When I raise my hand, you raise yours and stop talking. Let us practise.',do:['Practise the hand signal twice.','Then say the three rules: listen, walk, be kind.'],mat:[]},
  {t:'Three rules as a chant',say:'Listen, walk, be kind. Say it with me.',do:['Say the chant '+(q?'in a whisper':'three times, quieter each time')+'.','Tell the children what happens next.'],mat:[]}];
 case 'story':{const s=story(b);return STORIES.map(x=>x.id==='tbp'?{t:'Another story (to be prepared)',say:'Open with one sentence that tells the children what the story is about.',do:['Choose a short story from NOOR sources, such as a Path chapter.','Read it aloud in short parts and pause after each part.','Write three questions that the story text itself answers.'],mat:['The chosen story, printed or on a phone'],tbp:true}:{t:x.t,say:'Read the passage aloud, slowly. Stop after each sentence and look up.',do:['Read the passage once, word for word.','Ask the children what they noticed.'],mat:['This page, or the story printed'],story:x})}
 case 'coop':return [
  {t:'The boat crew',say:'In your teams, draw a plain boat. Each of you adds one kind thing you can do today.',do:['Make '+t+' team'+(t>1?'s':'')+' of about '+perTeam()+'.','Give each team a sheet of paper and pens.','Each team draws a boat outline. Draw boats only, no faces or people.','Each team reads its boat aloud.'],mat:[t+' sheet'+(t>1?'s':'')+' of paper','Pens or pencils']},
  {t:'Team lantern',say:'Each team is building one paper lantern. Each of you adds one strip.',do:['Helpers cut coloured paper into strips beforehand.','Each child glues one strip on their team’s lantern.','Hang the lanterns where the children can see them.'],mat:['Coloured paper strips','Glue sticks','Scissors (helpers only)']},
  {t:'Kindness chain',say:'Write or draw one kind thing on a strip of paper. We will join them into a chain.',do:['Each child makes one strip.','Helpers join the strips into a chain.','Hang the chain up and read a few out.'],mat:['Paper strips','Pens','Tape or a stapler (helpers only)']}];
 case 'move':return [
  {t:'Walk like the story',say:'Stand up. We walk very slowly, like we are carrying something precious.',do:['Walk slowly around the space, then freeze.','Repeat three times, faster then slower.'],mat:[]},
  {t:'Freeze and stretch',say:'When I say stretch, reach up high. When I say freeze, stay still.',do:['Alternate stretch and freeze for two minutes.','End with three slow breaths.'],mat:[]},
  {t:'Follow the leader',say:'Watch the leader and copy the movement.',do:['A helper leads simple movements.','Let each team choose one movement to lead.'],mat:[]}];
 case 'quiz':{const s=story(b),has=s.qs.length>0;return [
  {t:'Team answers',say:has?'Talk in your team for thirty seconds, then give me one answer.':'Questions are written once a story has been prepared.',do:has?['Read each question aloud.','Teams talk for thirty seconds, then give one answer.','Check each answer with the passage, line by line.']:['Prepare three questions that the story text answers.','Check each answer against the text before the session.'],mat:['The quiz sheet (Print step)'],quiz:s},
  {t:'Circle questions',say:has?'I will ask one question each. Take your time.':'Questions are written once a story has been prepared.',do:has?['Sit in a circle. Ask one question per child.','If a child is not sure, the circle may help.','Check the answer with the passage.']:['Prepare the questions first.'],mat:['The quiz sheet (Print step)'],quiz:s},
  {t:'Quiet answer cards',say:has?'Show your answer on your card. No calling out.':'Questions are written once a story has been prepared.',do:has?['Give each child a card to write or draw an answer.','Read the question, wait, then ask to show cards.','Check the answer with the passage.']:['Prepare the questions first.'],mat:['Blank cards','Pens'],quiz:s}]}
 case 'snack':return [
  {t:'Water only',say:'Water break. Sit down while you drink.',do:['Offer water in cups.','Children sit while they drink.'],mat:['Water and cups']},
  {t:'Water and a small snack',say:'Water and a small snack. Please sit down to eat.',do:['Look at the sign-in sheet for allergies before you open the snack.','Ask children to wash or wipe their hands first.','Collect the rubbish together.'],mat:['Water and cups','A small snack (check allergies first)','Wipes or tissues']}];
 case 'prayer':return [
  {t:'Quiet pause with a helper',say:'We pause now. We sit quietly for a few minutes.',do:['Pause the activity.','Children sit quietly with a helper.','Ask the imam or organiser how they would like children handled at prayer time.'],mat:[]},
  {t:'Join at the back, if the imam agrees',say:'Those who want to may stand at the back with a helper.',do:['Ask the imam or organiser first.','A helper stays with the children who join.','Another helper stays with those who prefer to rest.'],mat:[]},
  {t:'Quiet colouring while others pray',say:'We colour quietly while the prayer happens.',do:['Hand out colouring pages (Print step).','Keep voices off.'],mat:['Colouring pages','Crayons']}];
 case 'wind':return [
  {t:'Quiet drawing',say:'Draw one thing you liked today. Nobody has to show it.',do:['Hand out paper and crayons.','Play nothing, keep the room calm.'],mat:['Paper','Crayons']},
  {t:'Listening game',say:'Close your eyes if you like. Count the sounds you hear.',do:['Wait one minute, then ask how many sounds.','Thank each child who shares.'],mat:[]},
  {t:'Pass the thank-you',say:'Say one thing you are thankful for and pass it on.',do:['Pass an object around the circle.','A child may pass.'],mat:['A soft object to pass']}];
 case 'close':return [
  {t:'Thank-you circle and pickup',say:'Thank you for coming. Please stay seated until your grown-up arrives.',do:['Thank the children together.','Hand out take-home sheets.','Release each child only to the person on the pickup sheet.'],mat:['Pickup sheet (Print step)','Take-home sheets']},
  {t:'Certificates and pickup',say:'Thank you for coming. Here is something to take home.',do:['Give out the certificates.','Check each pickup against the sheet.'],mat:['Certificates (Print step)','Pickup sheet']}];
 case 'reset':return [{t:'Shake it out',say:q?'Quietly: stand, shake your hands, stretch up, three slow breaths.':'Stand up. Shake your hands. Stretch up high. Three slow breaths.',do:['Do it standing '+(q?'and whisper':'together')+'.','Sit down and carry on.'],mat:[]}]}
 return []}
const bo=b=>{const o=opts(b);return o[Math.min(b.opt,o.length-1)]||o[0]};
/* gentle proposed guidance that reacts to the choices: always a suggestion */
function guidance(){const g=[],per=MS.n/MS.helpers;
 if(per>8)g.push('You have about '+Math.round(per)+' children for each helper. A suggestion: ask for one more helper, or split into smaller groups so every child is seen.');
 if(MS.helpers===1)g.push('With one helper, consider asking another adult to stay close by. Your masjid’s policy may say how many adults should be in the room.');
 if(MS.ages==='Mixed ages')g.push('Mixed ages: a suggestion is buddy pairs. Pair each younger child with an older one, and let the older child help read the cards.');
 if(MS.ages==='4 to 6')g.push('For 4 to 6 year olds, shorter blocks and more movement usually help. You can use “Try another” to pick the simplest option.');
 if(MS.quiet)g.push('People are praying nearby: keep voices low, use cards instead of calling out answers, and skip the movement break.');
 else if(MS.space==='hall')g.push('In a corner of the prayer hall: keep to the corner, use mats, and keep balls and loud games away.');
 if(MS.space==='out')g.push('Outdoors: agree where the edge of the play area is, and keep water close.');
 if(MS.mins>=90)g.push('This is a long session: the plan includes breaks. Short blocks with a change of activity keep attention.');
 if(MS.kind==='ramadan')g.push('Ramadan night: some children are tired and fasting may be new to them. Keep the plan gentle and let any child rest.');
 g.push(POLICY+'.');return g}
const fmtT=s=>String(Math.floor(s/60)).padStart(2,'0')+':'+String(Math.max(0,s)%60).padStart(2,'0');
function stopTimer(){if(MS.t.id)clearInterval(MS.t.id);MS.t.id=0;MS.t.run=false}
function setTimerFor(b){stopTimer();MS.t.left=b.min*60;MS.t.b=b.id}
/* the live helpers: both change the plan that is left */
function trimFrom(from,amt){const idx=[];for(let i=from;i<MS.blocks.length;i++)idx.push(i);const rep=[];let rem=amt;
 for(const floor of ['lo','one']){if(rem<=0)break;const sl=idx.map(i=>{const b=MS.blocks[i];return Math.max(0,b.min-(floor==='lo'?BT[b.type].lo:1))});const ts=sl.reduce((a,b)=>a+b,0);if(!ts)continue;const take=Math.min(rem,ts),cut=sl.map(s=>take*s/ts),fl=cut.map(Math.floor);let left=take-fl.reduce((a,b)=>a+b,0);cut.map((c,k)=>[c-fl[k],k]).sort((a,b)=>b[0]-a[0]).forEach(p=>{if(left>0&&fl[p[1]]<sl[p[1]]){fl[p[1]]++;left--}});
  idx.forEach((i,k)=>{if(fl[k]>0){const b=MS.blocks[i];const ex=rep.find(r=>r.i===i);if(ex)ex.to-=fl[k];else rep.push({i:i,t:BT[b.type].t,from:b.min,to:b.min-fl[k]});b.min-=fl[k]}});rem-=take}
 return {rep:rep,short:rem}}
const repTxt=r=>r.rep.map(x=>x.t+' '+x.from+' to '+x.to+' min').join(', ');
function liveRestless(){const i=MS.cur,b={id:newId('reset'),type:'reset',min:2,opt:0};MS.blocks.splice(i,0,b);const r=trimFrom(i+1,2);const was=MS.t.run;MS.msg='Inserted a 2 minute reset now. '+(r.rep.length?'Took the time from: '+repTxt(r)+'.':'There was no other block to take time from.')+(r.short>0?' The plan is '+r.short+' min longer than planned.':'');setTimerFor(b);if(was)startTimer()}
function liveLate(){const a=MS.late,r=trimFrom(MS.cur+1,a),cut=a-r.short;MS.msg=cut>0?'Trimmed '+cut+' min from the blocks that are left: '+repTxt(r)+'.':'There is nothing left to trim after this block.';if(r.short>0&&cut>0)MS.msg+=' Could only trim '+cut+' of '+a+' min.'}
function startTimer(){stopTimer();MS.t.run=true;MS.t.end=Date.now()+MS.t.left*1000;MS.t.id=setInterval(()=>{const l=Math.max(0,Math.ceil((MS.t.end-Date.now())/1000));MS.t.left=l;const el=document.querySelector('[data-ft]');if(el)el.textContent=fmtT(l);if(l<=0){stopTimer();APP.refresh()}},250)}
/* ---------- views ---------- */
const STEPS=['What','Group','Plan','Run it','Print'];
function stepper(){const idx=MS.step===1?1:MS.step===2?1+MS.q:MS.step+3,tot=8;const lab=idx<=5?'Question '+idx+' of 5':['Your plan','Run it','Print'][idx-6];return '<div class="mprog"><span class="mprog-l">'+lab+'</span><div class="mprog-b" aria-hidden="true">'+Array.from({length:tot},(_,i)=>'<i class="'+(i<idx?'on':'')+'"></i>').join('')+'</div></div>'}
const chipset=(act,key,list,cur,fmt)=>'<div class="chs" role="group">'+list.map(x=>{const v=Array.isArray(x)?x[0]:x,l=Array.isArray(x)?x[1]:(fmt?fmt(x):x);return '<button type="button" class="ch press'+(String(v)===String(cur)?' on':'')+'" data-act="'+act+'" data-key="'+key+'" data-v="'+esc(v)+'" aria-pressed="'+(String(v)===String(cur))+'">'+esc(l)+'</button>'}).join('')+'</div>';
const stp=(key,v,min,max,unit)=>'<div class="stp"><button type="button" class="stb press" data-act="mstep" data-key="'+key+'" data-d="-1" aria-label="Fewer"'+(v<=min?' disabled':'')+'>'+ic('minus')+'</button><b><span data-sv="'+key+'">'+v+'</span><small>'+unit+'</small></b><button type="button" class="stb press" data-act="mstep" data-key="'+key+'" data-d="1" aria-label="More"'+(v>=max?' disabled':'')+'>'+ic('plus')+'</button></div>';
const minLbl=m=>m===180?'Half day':m+' min';
const optRow=(act,key,v,label,sub,on)=>'<button type="button" class="opt press'+(on?' on':'')+'" data-act="'+act+'" data-key="'+key+'" data-v="'+esc(v)+'" aria-pressed="'+on+'"><span class="opt-t"><b>'+esc(label)+'</b>'+(sub?'<small>'+esc(sub)+'</small>':'')+'</span><i class="opt-ck" aria-hidden="true">'+ic('check')+'</i></button>';
const qHead=(t,hint)=>'<h2 class="qh">'+t+'</h2>'+(hint?'<p class="qhint">'+hint+'</p>':'');
function mStep1(){return qHead('What are you running?','Tap one. You can change it later.')+'<div class="opts">'+KINDS.map(k=>optRow('mkind','kind',k.k,k.t,k.s,MS.kind===k.k).replace('<span class="opt-t">','<img class="opt-img" src="/assets/atlas/masjid-'+k.k+'.webp" width="240" height="240" alt="" decoding="async"><span class="opt-t">')).join('')+'</div>'}
const SPACE_SUB={hall:'People may be praying nearby, so we keep it quiet',room:'Room to move and play',out:'Fresh air, more space to run'};
function mStep2(){
 if(MS.q===1)return qHead('How old are the children?','Pick the closest.')+'<div class="opts">'+AGES.map(x=>optRow('mpick','ages',x,x==='Mixed ages'?x:x+' years',x==='Mixed ages'?'Different ages together':'',MS.ages===x)).join('')+'</div>';
 if(MS.q===2)return qHead('How many people?','A rough number is fine.')+'<div class="cnt"><div class="cnt-r"><span class="cnt-l">Children</span>'+stp('n',MS.n,3,40,'')+'</div><div class="cnt-r"><span class="cnt-l">Grown-up helpers</span>'+stp('helpers',MS.helpers,1,6,'')+'</div></div>';
 if(MS.q===3)return qHead('How much time do you have?','')+'<div class="opts">'+timeOpts().map(m=>optRow('mpick','mins',m,minLbl(m),m===180?'Several blocks with breaks':'',MS.mins===m)).join('')+'</div>';
 return qHead('Where will you be?','')+'<div class="opts">'+SPACES.map(x=>optRow('mpick','space',x[0],x[1],SPACE_SUB[x[0]],MS.space===x[0])).join('')+'</div>'}
function blockCard(b,i,at){const o=bo(b),fixed=b.type==='arrive'||b.type==='close';const n=opts(b).length;
 return '<li class="blk" data-i="'+i+'"><div class="blk-t"><span class="blk-at">'+at+'</span><b>'+BT[b.type].t+'</b><span class="blk-m">'+b.min+' min</span></div><p class="blk-o">'+esc(o.t)+'</p>'+(b.type==='story'?(o.story?FROMN(o.story.src):TOPREP):'')+'<div class="blk-c"><button type="button" class="sm press" data-act="mswap" data-i="'+i+'"'+(n<2?' disabled':'')+'>'+ic('swap')+'Try another</button>'+(MS.edit?'<span class="blk-ed"><button type="button" class="sm ico press" data-act="mmove" data-i="'+i+'" data-d="-1" aria-label="Move up"'+(i<=1||fixed?' disabled':'')+'>'+ic('up')+'</button><button type="button" class="sm ico press" data-act="mmove" data-i="'+i+'" data-d="1" aria-label="Move down"'+(i>=MS.blocks.length-2||fixed?' disabled':'')+'>'+ic('down')+'</button><button type="button" class="sm ico press" data-act="mrm" data-i="'+i+'" aria-label="Remove this block"'+(fixed?' disabled':'')+'>'+ic('trash')+'</button></span>':'')+'</div></li>'}
function mStep3(){if(!MS.blocks||MS.sig!==sigOf())genPlan();let at=0;const total=sum();
 const lis=MS.blocks.map((b,i)=>{const h=blockCard(b,i,fmtMin(at));at+=b.min;return h}).join('');
 const bar='<div class="tbar" aria-hidden="true">'+MS.blocks.map((b,i)=>'<span style="flex:'+b.min+'" class="tb-'+b.type+'"><i>'+b.min+'</i></span>').join('')+'</div>';
 const rem=MS.removed.length?'<div class="addb"><small>Add back</small>'+MS.removed.map((t,i)=>'<button type="button" class="ch press" data-act="madd" data-i="'+i+'">'+ic('plus')+BT[t].t+'</button>').join('')+'</div>':'';
 return '<div class="plan-h"><div><h2 class="qh">Your plan</h2><p class="qhint"><b data-tot>'+total+'</b> of '+MS.mins+' minutes'+(total===MS.mins?'':' (live changes applied)')+'. Ideas to review, not rules.</p></div><button type="button" class="sm press'+(MS.edit?' on':'')+'" data-act="medit" aria-pressed="'+!!MS.edit+'">'+(MS.edit?'Done':'Edit')+'</button></div><ol class="tl">'+lis+'</ol>'+rem+'<aside class="gd" aria-label="Proposed guidance"><b>Proposed guidance</b><ul>'+guidance().map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul></aside>'}
const fmtMin=m=>m>=60?Math.floor(m/60)+':'+String(m%60).padStart(2,'0'):'0:'+String(m).padStart(2,'0');
function mStep4(){if(!MS.blocks||MS.sig!==sigOf())genPlan();const b=MS.blocks[Math.min(MS.cur,MS.blocks.length-1)];if(MS.t.b!==b.id)setTimerFor(b);const o=bo(b),left=MS.t.left;
 const upNext=MS.blocks[MS.cur+1];
 return '<div class="run"><div class="run-top"><span>Block '+(MS.cur+1)+' of '+MS.blocks.length+'</span><b>'+b.min+' min</b></div><div class="run-bar" aria-hidden="true"><i style="width:'+Math.round((MS.cur+1)/MS.blocks.length*100)+'%"></i></div><h2 class="run-h">'+BT[b.type].t+'</h2><p class="run-o">'+esc(o.t)+'</p>'+(b.type==='story'&&!o.story&&o.tbp?TOPREP:b.type==='story'&&o.story?FROMN(o.story.src):'')
 +(o.story?'<blockquote class="story" lang="en">'+esc(o.story.text)+'</blockquote>':'')
 +'<div class="rsec"><small>What to say</small><p class="say">'+esc(o.say)+'</p></div><div class="rsec"><small>What to do</small><ol>'+o.do.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ol></div>'+(o.mat.length?'<div class="rsec"><small>Materials</small><p>'+o.mat.map(esc).join(' · ')+'</p></div>':'')
 +(o.quiz&&o.quiz.qs.length?'<div class="rsec"><small>Questions, from the story above</small><ol class="qz">'+o.quiz.qs.map(q=>'<li><b>'+esc(q.q)+'</b><span class="ans">'+esc(q.a)+'</span><span class="ev">Passage: “'+esc(q.ev)+'”</span></li>').join('')+'</ol></div>':'')
 +'<div class="clock" aria-live="off"><span class="ft" data-ft>'+fmtT(left)+'</span><small>'+(left<=0?'Time is up for this block. Move on when you are ready.':MS.t.run?'Counting down':'Timer is paused')+'</small><div class="clk-b"><button type="button" class="btn btn-p press" data-act="mtimer">'+ic(MS.t.run?'pause':'play')+(MS.t.run?'Pause':left===b.min*60?'Start timer':'Resume')+'</button><button type="button" class="btn press" data-act="mtreset">Reset</button></div></div>'
 +'<div class="live-h"><b>Live help</b><button type="button" class="btn lh press" data-act="mrest">Children are restless</button><div class="late"><button type="button" class="btn lh press" data-act="mlate">We are running late</button><div class="chs sm" role="group" aria-label="How late">'+[3,5,10].map(x=>'<button type="button" class="ch press'+(MS.late===x?' on':'')+'" data-act="mlates" data-v="'+x+'" aria-pressed="'+(MS.late===x)+'">'+x+' min</button>').join('')+'</div></div>'+(MS.msg?'<p class="lmsg" role="status">'+esc(MS.msg)+'</p>':'')+'</div>'
 +(upNext?'<p class="muted nx">Next: '+BT[upNext.type].t+', '+upNext.min+' min</p>':'<p class="muted nx">This is the last block.</p>')+'<div class="tags">'+PROP+'</div></div>'}
/* ---- print sheets: plain, ink friendly, blank lines to fill by hand ---- */
const U=(n)=>'<span class="ln'+(n?' l'+n:'')+'"></span>';
const bl=v=>v?esc(v):'<span class="ln l2"></span>';
function lineArt(kind){return '<div class="la" aria-hidden="true"></div>'}
function sheets(){const p=MS.pr,nm=bl(p.name),ti=p.title?esc(p.title):'Children’s session',dt=p.date?esc(p.date):'',st=story(MS.blocks?(MS.blocks.find(b=>b.type==='story')||{opt:2}):{opt:2}),hd=(t)=>'<header class="sh-hd"><b>'+esc(t)+'</b><span>'+(p.name?esc(p.name):'Your masjid')+(dt?' · '+dt:'')+'</span></header>';
 const out=[];const inc=p.inc;
 if(inc.sign)out.push(['sign','Sign-in and pickup','<div class="a4 sheet" lang="en">'+hd(ti+': sign-in and pickup')+'<table class="tb"><thead><tr><th>Child’s name</th><th>Age</th><th>Grown-up and phone</th><th>Notes (allergies)</th><th>Picked up by</th></tr></thead><tbody>'+Array(10).fill('<tr><td></td><td></td><td></td><td></td><td></td></tr>').join('')+'</tbody></table><p class="tiny">Fill in by hand. '+POLICY+'.</p></div>']);
 if(inc.tags)out.push(['tags','Name tags','<div class="a4 sheet" lang="en">'+hd('Name tags')+'<div class="tagsg">'+Array(8).fill('<div class="ntag"><small>Hello, my name is</small><span class="ln l3"></span><em>'+(p.name?esc(p.name):'')+'</em></div>').join('')+'</div></div>']);
 if(inc.color)out.push(['color','Colouring page','<div class="a4 sheet" lang="en">'+hd('Colour me')+lineArt()+'<p class="tiny">Draw the story, then colour it in. Name: '+U(3)+'</p></div>']);
 if(inc.quiz)out.push(['quiz','Quiz sheet','<div class="a4 sheet" lang="en">'+hd('Quiz')+'<p>Name: '+U(3)+'</p>'+(st.qs.length?'<ol class="qzs">'+st.qs.map(q=>'<li>'+esc(q.q)+'<br>'+U(4)+'</li>').join('')+'</ol><p class="tiny">Questions are taken from the story text: '+esc(st.t)+' (from NOOR: '+esc(st.src)+').</p>':'<p>The questions are written from the story once it is prepared.</p><ol class="qzs"><li>'+U(4)+'</li><li>'+U(4)+'</li><li>'+U(4)+'</li></ol>')+'</div>']);
 if(inc.cert)out.push(['cert','Certificate','<div class="a4 sheet cert" lang="en"><div class="cert-in"><small>'+(p.name?esc(p.name):'Your masjid')+'</small><h3>Certificate of taking part</h3><p>This is to say that</p><p class="big">'+U(5)+'</p><p>took part in <b>'+ti+'</b>'+(dt?' on '+dt:'')+'</p><p class="sg">Signed '+U(3)+'</p></div></div>']);
 if(inc.note)out.push(['note','Note to parents','<div class="a4 sheet" lang="en">'+hd('A note for parents and carers')+'<p>Dear parents and carers,</p><p>Today your child took part in <b>'+ti+'</b>'+(p.name?' at '+esc(p.name):'')+(dt?' on '+dt:'')+'. We shared a story, did an activity together and finished with a quiz.</p>'+(st.src?'<p>The story was “'+esc(st.t)+'”. You can read it together at noorcodex.com'+esc(st.src)+'.</p>':'')+'<p>If you have a question about the session, please speak to one of the helpers.</p><p>Thank you for coming.</p></div>']);
 return out}
const PRN=[['sign','Sign-in and pickup'],['tags','Name tags'],['color','Colouring page'],['quiz','Quiz sheet'],['cert','Certificate'],['note','Note to parents']];
function mStep5(){const p=MS.pr;if(!MS.blocks)genPlan();
 return '<h2 class="mh">Print and take-home</h2><div class="pf"><label for="pf-name">Masjid name</label><input id="pf-name" type="text" data-pf="name" value="'+esc(p.name)+'" autocomplete="off"><label for="pf-title">Session title</label><input id="pf-title" type="text" data-pf="title" value="'+esc(p.title)+'" autocomplete="off"><label for="pf-date">Date</label><input id="pf-date" type="text" data-pf="date" value="'+esc(p.date)+'" autocomplete="off" placeholder="For example 14 March"></div><p class="muted">These words stay in memory only. Nothing is stored or sent.</p>'
 +'<div class="fld"><label>Sheets to include</label><div class="chs" role="group">'+PRN.map(x=>'<button type="button" class="ch press'+(p.inc[x[0]]?' on':'')+'" data-act="minc" data-s="'+x[0]+'" aria-pressed="'+!!p.inc[x[0]]+'">'+(p.inc[x[0]]?ic('check'):'')+x[1]+'</button>').join('')+'</div></div><p class="prn-l"><b>Use your browser’s print.</b> The sheets below are plain black and white.</p><p class="pr-act"><button type="button" class="btn press" data-act="mprint">'+ic('chev')+'Print the sheets</button></p><div class="pv" id="pv">'+pvHTML()+'</div>'}
function pvHTML(){const s=sheets();return s.length?s.map(x=>'<figure class="pvs" data-s="'+x[0]+'"><figcaption>'+x[1]+'</figcaption>'+x[2]+'</figure>').join(''):'<p class="empty">No sheets chosen.</p>'}

/* ---------- the page: one screen at a time, a bar of two buttons at the foot ---------- */
const APP={refresh:()=>render()};
const stepperHtml=stepper;
function barHtml(){
 const nxt=MS.step===4?(MS.cur>=MS.blocks.length-1?'Print and take-home':'Next block'):MS.step===5?'Done':MS.step===2&&MS.q===4?'Make my plan':MS.step===3?'Start the session':'Next';
 const first=MS.step===1;
 return (first?'':'<button type="button" class="btn mb-back press" data-act="mback" aria-label="Back to the previous screen">'+ic('back')+'</button>')+'<button type="button" class="btn btn-p mb-next press" data-act="mnext">'+nxt+(MS.step===5?'':ic('chev'))+'</button>'}
const SUB='A guided plan for running a children\u2019s session';
let lastKey='';
function render(keepFocus){
 const app=document.getElementById('hp-app'),bar=document.getElementById('hp-bar');
 const ae=document.activeElement,fk=ae&&ae.getAttribute&&(ae.getAttribute('data-act')||'')+'|'+(ae.getAttribute('data-key')||'')+'|'+(ae.getAttribute('data-v')||ae.getAttribute('data-i')||ae.getAttribute('data-s')||'')+'|'+(ae.id||''),fpos=ae&&ae.selectionStart;
 const key=MS.step+':'+MS.q+':'+MS.cur;const screenChanged=key!==lastKey;lastKey=key;
 app.innerHTML=(MS.step===1&&MS.q===1?'<p class="hp-sub">'+SUB+'</p>':'')+stepperHtml()+'<div class="mbody" data-screen="'+key+'">'+[mStep1,mStep2,mStep3,mStep4,mStep5][MS.step-1]()+'</div>';
 bar.innerHTML=barHtml();
 document.body.setAttribute('data-step',MS.step);
 if(screenChanged){window.scrollTo(0,0);const h=app.querySelector('.qh,.run-h,.mh');if(h){h.setAttribute('tabindex','-1');h.focus({preventScroll:true})}}
 else if(fk){const all=document.querySelectorAll('[data-act],input[data-pf]');for(const e of all){const k=(e.getAttribute('data-act')||'')+'|'+(e.getAttribute('data-key')||'')+'|'+(e.getAttribute('data-v')||e.getAttribute('data-i')||e.getAttribute('data-s')||'')+'|'+(e.id||'');if(k===fk&&!e.disabled){e.focus({preventScroll:true});if(fpos!=null&&e.setSelectionRange)try{e.setSelectionRange(fpos,fpos)}catch(x){}break}}}
}
const goTop=()=>{};
const ACTS={
 mkind(el){MS.kind=el.dataset.v;if(MS.kind!=='camp'&&MS.mins===180)MS.mins=90;render()},
 mpick(el){const k=el.dataset.key;MS[k]=k==='mins'?+el.dataset.v:el.dataset.v;if(k==='space')MS.quiet=MS.space==='hall';render()},
 medit(){MS.edit=!MS.edit;render()},
 mstep(el){const k=el.dataset.key,lim=k==='n'?[3,40]:[1,6];MS[k]=Math.min(lim[1],Math.max(lim[0],MS[k]+ +el.dataset.d));render()},
 mnext(){if(MS.step===5){stopTimer();location.href='/masjid';return}if(MS.step===1){MS.step=2;MS.q=1;render();return}if(MS.step===2&&MS.q<4){MS.q++;render();return}if(MS.step===4&&MS.cur<MS.blocks.length-1){MS.cur++;MS.msg='';setTimerFor(MS.blocks[MS.cur]);render();return}MS.step++;if(MS.step===3&&(!MS.blocks||MS.sig!==sigOf()))genPlan();if(MS.step===4){MS.cur=Math.min(MS.cur,MS.blocks.length-1);MS.msg='';setTimerFor(MS.blocks[MS.cur])}if(MS.step===5)stopTimer();render()},
 mback(){if(MS.step===2&&MS.q>1){MS.q--;render();return}if(MS.step===3){MS.step=2;MS.q=4;render();return}if(MS.step===4&&MS.cur>0){MS.cur--;MS.msg='';setTimerFor(MS.blocks[MS.cur]);render();return}if(MS.step>1){if(MS.step===4)stopTimer();MS.step--;render()}},
 mswap(el){const b=MS.blocks[+el.dataset.i];b.opt=(b.opt+1)%opts(b).length;render()},
 mmove(el){const i=+el.dataset.i,j=i+ +el.dataset.d;if(j<1||j>MS.blocks.length-2)return;const t=MS.blocks[i];MS.blocks[i]=MS.blocks[j];MS.blocks[j]=t;render()},
 mrm(el){const i=+el.dataset.i,b=MS.blocks[i];if(b.type==='arrive'||b.type==='close')return;MS.blocks.splice(i,1);MS.removed.push(b.type);refit();render()},
 madd(el){const t=MS.removed.splice(+el.dataset.i,1)[0];const at={story:2,coop:3}[t]||MS.blocks.length-2;MS.blocks.splice(Math.min(at,MS.blocks.length-1),0,{id:newId(t),type:t,min:BT[t].lo,opt:0});refit();render()},
 mtimer(){if(MS.t.run){stopTimer();render();return}if(MS.t.left<=0)return;startTimer();render()},
 mtreset(){setTimerFor(MS.blocks[MS.cur]);render()},
 mrest(){liveRestless();render()},
 mlate(){liveLate();render()},
 mlates(el){MS.late=+el.dataset.v;render()},
 minc(el){const s=el.dataset.s;MS.pr.inc[s]=MS.pr.inc[s]?0:1;render()},
 mprint(){window.print()}
};
document.addEventListener('click',e=>{const el=e.target.closest&&e.target.closest('[data-act]');if(!el||el.disabled)return;const f=ACTS[el.dataset.act];if(f){e.preventDefault();f(el)}});
document.addEventListener('input',e=>{const t=e.target;if(t&&t.dataset&&t.dataset.pf){MS.pr[t.dataset.pf]=t.value;const pv=document.getElementById('pv');if(pv)pv.innerHTML=pvHTML()}});
window.addEventListener('pagehide',stopTimer);
window.MASJID_HELPER={MS:MS,opts:opts,tmpl:tmpl,alloc:alloc,genPlan:genPlan,sheets:sheets,guidance:guidance,KINDS:KINDS,AGES:AGES,SPACES:SPACES,TIMES:TIMES,STORIES:STORIES,BT:BT,mStep5:mStep5,render:render,sigOf:sigOf};
if(document.getElementById('hp-app'))render();
