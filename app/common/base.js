// WorkLog 공통: 기기 저장(localStorage), 초기값, 날짜·숫자 표시, 근무시간 상수

if (!window.storage) {
  window.storage = {
    get: function(k) { return Promise.resolve(localStorage.getItem(k) ? {value: localStorage.getItem(k)} : null); },
    set: function(k, v) { localStorage.setItem(k, v); return Promise.resolve({key:k,value:v}); },
    delete: function(k) { localStorage.removeItem(k); return Promise.resolve({key:k,deleted:true}); },
    list: function() { return Promise.resolve({keys: Object.keys(localStorage)}); },
  };
}
const { useState, useEffect, useCallback, useRef } = React;
function lsGet(k,d){try{const v=localStorage.getItem(k);return v?JSON.parse(v):d;}catch{return d;}}
function lsSave(k,v){try{localStorage.setItem(k,JSON.stringify(v));}catch{}}
function lsDel(k){try{localStorage.removeItem(k);}catch{}}
async function sessionGet(){return lsGet("wm_session",null);}
async function sessionSave(v){lsSave("wm_session",v);}
async function sessionRemove(){lsDel("wm_session");}
async function legacyGet(key){try{const r=await window.storage.get(key);return r?JSON.parse(r.value):null;}catch{return null;}}

const SEED_COMPANIES=[{id:"co1",name:"K&M Tiling Bathurst Pty Ltd",address:"10/51 Hampden Park Rd, Kelso NSW 2795",email:"accounts@knmtilingbathurst.com",abn:"",phone:""},{id:"co2",name:"회사 2",address:"",email:"",abn:"",phone:""}];
const SEED_USERS=[{id:"admin",name:"관리자",role:"admin",pw:"admin123",dept:"경영지원",joinDate:"2022-01-01"},{id:"emp1",name:"김민준",role:"employee",pw:"1234",dept:"개발팀",joinDate:"2023-03-15"},{id:"emp2",name:"이서연",role:"employee",pw:"1234",dept:"마케팅팀",joinDate:"2022-07-01"},{id:"emp3",name:"박도현",role:"employee",pw:"1234",dept:"영업팀",joinDate:"2024-01-10"}];
const SEED_LEAVES={emp1:{leaveStartDate:"2023-03-15",usedDays:4.5,rateHistory:[{from:"2023-03-15",dailyRate:200}],usageRecords:[{id:"ur1",date:"2023-12-22",days:2,note:"크리스마스 연휴"},{id:"ur2",date:"2024-01-26",days:1,note:"Australia Day"},{id:"ur3",date:"2024-04-05",days:1.5,note:"개인 사유"}]},emp2:{leaveStartDate:"2022-07-01",usedDays:7,rateHistory:[{from:"2022-07-01",dailyRate:180},{from:"2023-01-15",dailyRate:215}],usageRecords:[{id:"ur4",date:"2025-08-12",days:3,note:"연름 휴가"},{id:"ur5",date:"2025-10-06",days:2,note:"Labour Day 연휴"},{id:"ur6",date:"2026-01-27",days:2,note:"Australia Day"}]},emp3:{leaveStartDate:"2024-01-10",usedDays:1,rateHistory:[{from:"2024-01-10",dailyRate:195}],usageRecords:[{id:"ur7",date:"2024-04-19",days:1,note:"Good Friday"}]}};
const today=(()=>{const d=new Date();const y=d.getFullYear();const m=String(d.getMonth()+1).padStart(2,"0");const dd=String(d.getDate()).padStart(2,"0");return y+"-"+m+"-"+dd;})();

// 비자/근무 기간 일수 계산 (주말 포함). 시작·종료일 모두 포함.
// 종료일이 금요일(getDay=5)이면 토·일까지 자동 포함 (풀타임=7일 룰).
// to 가 비어있으면 오늘까지(진행중).
function calcVisaDays(from, to) {
  if (!from) return 0;
  const fromD = new Date(from + "T00:00:00");
  let toStr = to || today;
  let toD = new Date(toStr + "T00:00:00");
  // 금요일 종료면 일요일까지 연장
  if (to && toD.getDay() === 5) { toD.setDate(toD.getDate() + 2); }
  const diffMs = toD - fromD;
  return Math.max(0, Math.floor(diffMs / (1000*60*60*24)) + 1);
}

// 생일이 오늘인지 확인 (birthDate = "YYYY-MM-DD")
function isBirthdayToday(birthDate) {
  if (!birthDate || birthDate.length < 10) return false;
  return birthDate.slice(5) === today.slice(5);
}
// 다음 생일까지 남은 일수 (0=오늘). 생일 없거나 포맷 이상이면 null
function daysUntilBirthday(birthDate) {
  if (!birthDate || birthDate.length < 10) return null;
  const mm = parseInt(birthDate.slice(5,7),10), dd = parseInt(birthDate.slice(8,10),10);
  const now = new Date(today + "T00:00:00");
  const t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let next = new Date(now.getFullYear(), mm-1, dd);
  if (next < t0) next = new Date(now.getFullYear()+1, mm-1, dd);
  return Math.round((next - t0) / 86400000);
}
const APP_START_DATE = "2026-04-13";

function calcHours(s,e){if(!s||!e)return 0;const[sh,sm]=s.split(":").map(Number);const[eh,em]=e.split(":").map(Number);return Math.max(0,(eh*60+em-sh*60-sm)/60);}
function fmt(n){return n%1===0?n:n.toFixed(1);}
function uid(){return Date.now().toString(36)+Math.random().toString(36).slice(2);}
// 호주식 날짜 표시: "26/05/2026 (Tue)"
function korDate(d){const dt=new Date(d+"T00:00:00");const dd=String(dt.getDate()).padStart(2,"0");const mm=String(dt.getMonth()+1).padStart(2,"0");const yy=dt.getFullYear();const wk=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"][dt.getDay()];return `${dd}/${mm}/${yy} (${wk})`;}
// 짧은 호주식 날짜: ISO "YYYY-MM-DD" 또는 그 이상 길이 문자열 → "dd/mm/yyyy" (이미 변환됐거나 빈 값이면 그대로)
function auD(s){if(!s)return s||"";const str=String(s);if(/^\d{4}-\d{2}-\d{2}/.test(str)){const [y,m,d]=str.slice(0,10).split("-");return `${d}/${m}/${y}`;}return str;}
function auDShort(s){if(!s)return s||"";const str=String(s);if(/^\d{4}-\d{2}-\d{2}/.test(str)){const [y,m,d]=str.slice(0,10).split("-");return `${d}/${m}/${y.slice(-2)}`;}return str;}
const FULLTIME_START="07:00";
const FULLTIME_END="16:30";
const FULLTIME_HOURS=calcHours(FULLTIME_START,FULLTIME_END)-0.5;
const EMP_COLORS=["#3B82F6","#10B981","#F59E0B","#EF4444","#4A4A4A","#EC4899","#06B6D4","#84CC16","#F97316","#6366F1"];

const DAY_KO = ["일","월","화","수","목","금","토"];
function dayStr(dateStr) {
  const d = new Date(dateStr + "T00:00:00");
  return dateStr.slice(5) + "(" + DAY_KO[d.getDay()] + ")";
}
function localDateStr(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth()+1).padStart(2,"0");
  const dd = String(d.getDate()).padStart(2,"0");
  return y + "-" + m + "-" + dd;
}
const ddmm = d => d ? `${d.slice(8,10)}/${d.slice(5,7)}` : "";
