// WorkLog 계산: 연차 (연차 연도, 발생, 이월, 남은 연차)

const ANNUAL_LEAVE_DAYS=20;
const HOURS_PER_DAY=7.6;
const ANNUAL_LEAVE_HOURS=ANNUAL_LEAVE_DAYS*HOURS_PER_DAY;
function getCurrentLeaveYear(leaveStartDate){if(!leaveStartDate)return null;const start=new Date(leaveStartDate+"T00:00:00");const now=new Date();let yearStart=new Date(start);while(true){const next=new Date(yearStart);next.setFullYear(next.getFullYear()+1);if(next>now)break;yearStart=next;}const yearEnd=new Date(yearStart);yearEnd.setFullYear(yearEnd.getFullYear()+1);return{start:yearStart,end:yearEnd};}
function normLeave(lv,joinDate){const base=joinDate||today;if(!lv)return{leaveStartDate:base,usedDays:0,noLeave:false,rateHistory:[{from:base,dailyRate:0}],usageRecords:[]};const usageRecords=Array.isArray(lv.usageRecords)?lv.usageRecords:[];const yr=getCurrentLeaveYear(lv.leaveStartDate||base);const yrStart=yr?(yr.start.getFullYear()+"-"+String(yr.start.getMonth()+1).padStart(2,"0")+"-"+String(yr.start.getDate()).padStart(2,"0")):"0000-01-01";const yrEnd=yr?(yr.end.getFullYear()+"-"+String(yr.end.getMonth()+1).padStart(2,"0")+"-"+String(yr.end.getDate()).padStart(2,"0")):"9999-12-31";const useRecs=usageRecords.filter(r=>(r.type||"use")==="use"&&r.date>=yrStart&&r.date<=yrEnd);const grantRecs=usageRecords.filter(r=>r.type==="grant"&&r.date>=yrStart&&r.date<=yrEnd);const usedDays=Math.round(useRecs.reduce((s,r)=>s+(+(r.days)||0),0)*100)/100;const grantDays=Math.round(grantRecs.reduce((s,r)=>s+(+(r.days)||0),0)*100)/100;if(lv.leaveStartDate!==undefined||lv.noLeave)return{...lv,usedDays,grantDays,usageRecords};return{leaveStartDate:base,usedDays,grantDays:0,noLeave:false,rateHistory:[{from:base,dailyRate:0}],usageRecords};}
function countWorkingDays(start,end){let count=0;const d=new Date(+start);const endTime=+end;while(+d<endTime){const day=d.getDay();if(day!==0&&day!==6)count++;d.setDate(d.getDate()+1);}return count;}
const WORKING_DAYS_PER_YEAR=260;
function calcAccruedDays(leaveStartDate){if(!leaveStartDate)return 0;const yr=getCurrentLeaveYear(leaveStartDate);if(!yr)return 0;const now=new Date();const cutoff=now<yr.end?now:yr.end;const elapsed=Math.max(0,+cutoff-+yr.start);const yearTotal=+yr.end-+yr.start;return Math.round(Math.min(elapsed/yearTotal,1)*ANNUAL_LEAVE_DAYS*100)/100;}
function getLeavePeriods(leaveStartDate,rateHistory){if(!leaveStartDate||!rateHistory||rateHistory.length<2)return[];const yr=getCurrentLeaveYear(leaveStartDate);if(!yr)return[];const{start,end}=yr;const yearTotalMs=end-start;const sorted=[...rateHistory].sort((a,b)=>a.from.localeCompare(b.from)).filter((r,i,arr)=>{const rEnd=i<arr.length-1?new Date(arr[i+1].from+"T00:00:00"):end;return new Date(r.from+"T00:00:00")<end&&rEnd>start;});if(sorted.length<2)return[];const periods=[];for(let i=0;i<sorted.length;i++){const pStart=new Date(Math.max(+new Date(sorted[i].from+"T00:00:00"),+start));const pEnd=i<sorted.length-1?new Date(Math.min(+new Date(sorted[i+1].from+"T00:00:00"),+end)):end;if(+pEnd<=+pStart)continue;const calDays=Math.round((pEnd-pStart)/(1000*60*60*24));const leaveDays=Math.round(((pEnd-pStart)/yearTotalMs)*ANNUAL_LEAVE_DAYS*100)/100;periods.push({from:(pStart.getFullYear()+"-"+String(pStart.getMonth()+1).padStart(2,"0")+"-"+String(pStart.getDate()).padStart(2,"0")),to:(pEnd.getFullYear()+"-"+String(pEnd.getMonth()+1).padStart(2,"0")+"-"+String(pEnd.getDate()).padStart(2,"0")),calDays,leaveDays,leaveHours:Math.round(leaveDays*HOURS_PER_DAY*100)/100,dailyRate:sorted[i].dailyRate});}return periods;}
function leaveYearLabel(leaveStartDate){const yr=getCurrentLeaveYear(leaveStartDate);if(!yr)return"";return`${(yr.start.getFullYear()+"-"+String(yr.start.getMonth()+1).padStart(2,"0")+"-"+String(yr.start.getDate()).padStart(2,"0"))} ~ ${(yr.end.getFullYear()+"-"+String(yr.end.getMonth()+1).padStart(2,"0")+"-"+String(yr.end.getDate()).padStart(2,"0"))}`;}
function getAccruedByPeriod(leaveStartDate,rateHistory){const yr=getCurrentLeaveYear(leaveStartDate);if(!yr||!rateHistory||rateHistory.length===0)return[];const{start,end}=yr;const now=new Date();const validRates=rateHistory.filter(r=>r.dailyRate&&+r.dailyRate>0);if(validRates.length===0)return[];const sorted=[...validRates].sort((a,b)=>(a.from||"").localeCompare(b.from||"")).filter((r,i,arr)=>{const rEnd=i<arr.length-1?new Date(arr[i+1].from+"T00:00:00"):end;return new Date(r.from+"T00:00:00")<end&&rEnd>start;});if(sorted.length===0)return[];return sorted.map((r,i)=>{const pStart=new Date(Math.max(+new Date(r.from+"T00:00:00"),+start));const pEnd=i<sorted.length-1?new Date(Math.min(+new Date(sorted[i+1].from+"T00:00:00"),+end)):end;if(+pEnd<=+pStart)return null;const todayCap=now<pEnd?now:pEnd;const elapsedMs=Math.max(0,+todayCap-+pStart);const totalPeriodMs=+pEnd-+pStart;const yearTotalMs=+end-+start;const calDaysElapsed=Math.round(elapsedMs/(1000*60*60*24));const calDaysTotal=Math.round(totalPeriodMs/(1000*60*60*24));const accruedDays=Math.round((elapsedMs/yearTotalMs)*ANNUAL_LEAVE_DAYS*100)/100;const accruedHours=Math.round(accruedDays*HOURS_PER_DAY*100)/100;const totalDays=Math.round((totalPeriodMs/yearTotalMs)*ANNUAL_LEAVE_DAYS*100)/100;return{from:(pStart.getFullYear()+"-"+String(pStart.getMonth()+1).padStart(2,"0")+"-"+String(pStart.getDate()).padStart(2,"0")),to:(pEnd.getFullYear()+"-"+String(pEnd.getMonth()+1).padStart(2,"0")+"-"+String(pEnd.getDate()).padStart(2,"0")),calDaysElapsed,calDaysTotal,accruedDays,accruedHours,totalDays,dailyRate:r.dailyRate,isActive:now>=pStart&&now<pEnd,isComplete:now>=pEnd};}).filter(Boolean).filter(p=>p.calDaysTotal>0);}
function getCompletedYears(leaveStartDate){if(!leaveStartDate)return 0;const start=new Date(leaveStartDate+"T00:00:00");if(isNaN(start.getTime()))return 0;const now=new Date();let count=0,curr=new Date(start);while(count<200){const next=new Date(curr);next.setFullYear(next.getFullYear()+1);if(next>now)break;curr=next;count++;}return count;}
// 전년도 이월: 완료된 각 연차연도의 (20일 + 지급 - 사용)을 구하되, 해마다 0 하한(마이너스 금지).
// 연말에 "20일 DONE"처럼 리셋한 해는 그 해 잔여가 ≤0 이 되어 자연히 0으로 처리됨.
function _isoD(d){return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");}
function calcCarryover(lv){if(!lv||!lv.leaveStartDate||lv.noLeave)return 0;const completed=getCompletedYears(lv.leaveStartDate);if(completed<=0)return 0;const recs=Array.isArray(lv.usageRecords)?lv.usageRecords:[];let total=0;let yStart=new Date(lv.leaveStartDate+"T00:00:00");for(let i=0;i<completed;i++){const yEnd=new Date(yStart);yEnd.setFullYear(yEnd.getFullYear()+1);const s=_isoD(yStart),e=_isoD(yEnd);let use=0,grant=0;recs.forEach(r=>{if(r.date>=s&&r.date<e){if(r.type==="grant")grant+=(+(r.days)||0);else use+=(+(r.days)||0);}});const net=ANNUAL_LEAVE_DAYS+grant-use;total+=Math.max(0,net);yStart=yEnd;}return Math.round(total*100)/100;}

// 웨이지(일당) 기준 FIFO 소진: 적립은 연단위(일당별 분할)로 쌓이고, 사용은 오래된(낮은) 일당분부터 소진.
// 남은 연차를 일당별로 반환. 총합은 calcCarryover 기반 remDays 와 일치(돈 변화 없이 일당 귀속만).
function leaveRemainingByRate(lv){
  if(!lv||lv.noLeave||!lv.leaveStartDate) return {total:0,list:[]};
  const rh=(Array.isArray(lv.rateHistory)?lv.rateHistory:Object.values(lv.rateHistory||{}))
    .filter(r=>r&&r.from&&+r.dailyRate>0).sort((a,b)=>(a.from<b.from?-1:1));
  if(!rh.length) return {total:0,list:[]};
  const recs=Array.isArray(lv.usageRecords)?lv.usageRecords:Object.values(lv.usageRecords||{});
  const uses=recs.filter(r=>r&&r.date&&(r.type||"use")!=="grant");
  const grants=recs.filter(r=>r&&r.date&&r.type==="grant");
  const MS=86400000, parse=s=>new Date(s+"T00:00:00");
  const iso=d=>d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
  const dcount=(a,b)=>Math.round((b-a)/MS);
  const addYear=(d,n)=>{const x=new Date(d);x.setFullYear(x.getFullYear()+n);return x;};
  const rateOn=ds=>{const ap=rh.filter(r=>r.from<=ds);return +(ap.length?ap[ap.length-1]:rh[0]).dailyRate;};
  const now=parse(today), lsd=parse(lv.leaveStartDate);
  const ylotsFor=(ys,ye,cap)=>{
    const yd=dcount(ys,ye), L=[], bset=new Set([iso(ys),iso(cap)]);
    rh.forEach(r=>{const rd=parse(r.from);if(rd>ys&&rd<cap)bset.add(r.from);});
    const bounds=[...bset].sort().map(parse);
    for(let i=0;i<bounds.length-1;i++){const s0=bounds[i],s1=bounds[i+1];const days=dcount(s0,s1)/yd*ANNUAL_LEAVE_DAYS;if(days>0)L.push({d:iso(s0),rate:rateOn(iso(s0)),days});}
    grants.forEach(gr=>{const gd=parse(gr.date);if(gd>=ys&&gd<ye)L.push({d:gr.date,rate:rateOn(gr.date),days:+(gr.days)||0});});
    L.sort((a,b)=>(a.d<b.d?-1:1));return L;
  };
  let carry=[], ys=lsd, guard=0, curStart=lsd;
  while(ys<now&&guard++<80){
    curStart=ys;
    const ye=addYear(ys,1), completed=ye<=now, cap=completed?ye:now;
    const yl=ylotsFor(ys,ye,cap), sIso=iso(ys), eIso=iso(ye);
    let yused=0; uses.forEach(r=>{if(r.date>=sIso&&r.date<eIso)yused+=(+(r.days)||0);});
    if(completed){
      let rem=yused; for(const lot of yl){if(rem<=0)break;const t=Math.min(lot.days,rem);lot.days-=t;rem-=t;}
      carry=carry.concat(yl.filter(l=>l.days>1e-9));
    }else{
      const pool=carry.concat(yl).sort((a,b)=>(a.d<b.d?-1:1)); let rem=yused;
      for(const lot of pool){if(rem<=0)break;const t=Math.min(lot.days,rem);lot.days-=t;rem-=t;}
      carry=pool.filter(l=>l.days>1e-9);
    }
    ys=ye;
  }
  // prev = 지난 연차연도(들)에서 넘어온 분, cur = 올해 적립분 (같은 일당이라도 나눠서 보여주기 위함)
  const cIso=iso(curStart), byRate={};
  carry.forEach(l=>{if(l.days<=1e-9)return;const b=byRate[l.rate]||(byRate[l.rate]={d:0,prev:0,cur:0});b.d+=l.days;if(l.d<cIso)b.prev+=l.days;else b.cur+=l.days;});
  const r2=x=>Math.round(x*100)/100;
  const list=Object.entries(byRate).map(([r,b])=>({rate:+r,days:r2(b.d),prev:r2(b.prev),cur:r2(b.cur)})).sort((a,b)=>a.rate-b.rate);
  const total=Math.round(list.reduce((s,x)=>s+x.days,0)*100)/100;
  return {total,list};
}
