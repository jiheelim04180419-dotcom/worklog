// WorkLog 계산: 급여 (세금, 2주 급여 구간, ABN/TFN 기간, 정산완료 잠금, 미제출 일지, 세금 부족분, 반복 공제)

// ─── ATO 2025-26 Tax Calculation ─────────────────────────────────────────────
// 세금 원천징수 계산 (기본 구간세율 - LITO/Medicare는 세금신고 때 처리)
function calcAnnualTaxResident(annual){
  // 일반 거주자: ATO 기본 구간세율만 적용
  if(annual<=18200) return 0;
  if(annual<=45000) return (annual-18200)*0.19;
  if(annual<=120000) return 5092+(annual-45000)*0.325;
  if(annual<=180000) return 29467+(annual-120000)*0.37;
  return 51667+(annual-180000)*0.45;
}
function calcAnnualTaxWHV(annual){
  // WHV (417/462/WHV1-3): 15% 고정율로 원천징수
  if(annual<=45000) return annual*0.15;
  if(annual<=120000) return 6750+(annual-45000)*0.325;
  if(annual<=180000) return 31125+(annual-120000)*0.37;
  return 53325+(annual-180000)*0.45;
}
function isWHVVisa(vt){ if(!vt) return false; const u=String(vt).toUpperCase(); return u.includes('WHV')||u.includes('WH1')||u.includes('WH2')||u.includes('WH3')||vt==='417'||vt==='462'; }
function calcFortnightlyTax(gross, visaType){
  const isWHV = isWHVVisa(visaType);
  const annual = gross * 26;
  return (isWHV ? calcAnnualTaxWHV(annual) : calcAnnualTaxResident(annual)) / 26;
}

// ─── 🔐 정산완료 잠금 헬퍼 ─────────────────────────────────────
// DST(서머타임) 안전 격주 인덱스: 로컬 자정끼리 ms 차이로 나누면 서머타임 1시간 때문에
//   구간 경계일이 이전 구간으로 밀림. 날짜(연·월·일)만 뽑아 UTC 기준으로 계산해 해결.
function _fnDiff(dateLike){
  const d = (dateLike instanceof Date) ? dateLike : new Date(String(dateLike)+"T00:00:00");
  return Math.floor((Date.UTC(d.getFullYear(),d.getMonth(),d.getDate()) - Date.UTC(2026,3,13)) / (14*24*60*60*1000));
}
function getPeriodStartForDate(dateStr) {
  const BASE = new Date("2026-04-13T00:00:00");
  const d = new Date(dateStr + "T00:00:00");
  const diff = _fnDiff(d);
  const ps = new Date(BASE);
  ps.setDate(ps.getDate() + diff * 14);
  return localDateStr(ps);
}

// ABN/TFN 기간 자동 판별: 고정급여(fixedPayHistory/hasFlatPay) 있으면 TFN, 없으면 ABN.
//   계약자→직원 전환자는 계약기간(ABN) + 고정급여 시작~현재(TFN) 둘 다 도출.
function deriveTaxPeriods(lv){
  lv = lv || {};
  const toArr = x => Array.isArray(x) ? x : Object.values(x||{});
  const froms = a => toArr(a).map(e => e && e.from).filter(Boolean).sort();
  const fixedFroms = froms(lv.fixedPayHistory);
  const contractorFroms = froms(lv.contractorRateHistory);
  const whFroms = toArr(lv.workHistory).map(e => e && e.from).filter(Boolean).sort();
  const hasFixed = fixedFroms.length > 0 || !!lv.hasFlatPay;
  const tfnStart = fixedFroms[0] || (lv.hasFlatPay ? (lv.leaveStartDate || whFroms[0]) : null);
  const abnStart = contractorFroms[0] || null;
  const out = [];
  if (hasFixed && tfnStart) {
    if (abnStart && abnStart < tfnStart) out.push({ type:"ABN", from:abnStart, to:tfnStart, auto:true });
    out.push({ type:"TFN", from:tfnStart, to:"", auto:true });
  } else if (abnStart) {
    out.push({ type:"ABN", from:abnStart, to:"", auto:true });
  } else if (lv.noLeave) {
    const s = whFroms[0] || lv.leaveStartDate || null;   // 순수 계약자: rate 이력 없으면 근무시작으로 추정
    if (s) out.push({ type:"ABN", from:s, to:"", auto:true });
  } else if (hasFixed) {
    out.push({ type:"TFN", from:(lv.leaveStartDate || whFroms[0] || ""), to:"", auto:true });
  }
  return out;
}
// 수동 입력(taxHistory)이 있으면 그것을, 없으면 자동판별 결과를 사용.
function effectiveTaxPeriods(lv){
  lv = lv || {};
  const manual = Array.isArray(lv.taxHistory) ? lv.taxHistory : Object.values(lv.taxHistory||{});
  return manual.length ? manual : deriveTaxPeriods(lv);
}
// 격주 정기(periodStart~+13일)의 수동 ABN/TFN 구분. 정기 마지막 날 기준 (정기 중간 전환은 전환 후 구분으로).
//   수동 입력(taxHistory)이 없거나 해당 기간이 없으면 null → 기존 고정급여/계약자 판별 그대로.
function manualTaxTypeForPeriod(lv, periodStart){
  lv = lv || {};
  const manual = (Array.isArray(lv.taxHistory) ? lv.taxHistory : Object.values(lv.taxHistory||{})).filter(e => e && e.from);
  if (!manual.length || !periodStart) return null;
  const d = new Date(periodStart + "T00:00:00"); d.setDate(d.getDate() + 13);
  const ref = d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
  const hit = manual.filter(e => e.from <= ref && (!e.to || ref <= e.to)).sort((a,b) => b.from.localeCompare(a.from))[0];
  return hit ? ((hit.type||"ABN") === "TFN" ? "TFN" : "ABN") : null;
}

function isLogLocked(userId, date, leaves) {
  if (!userId || !date || !leaves) return null;
  const ps = getPeriodStartForDate(date);
  const lv = leaves[userId] || {};
  const hist = lv.keepBalanceHistory || [];
  const arr = Array.isArray(hist) ? hist : Object.values(hist);
  const entry = arr.find(h => h.periodStart === ps);
  return entry ? { periodStart: ps, lockedAt: entry.savedAt } : null;
}

// ── 미제출 근무일지 계산 ─────────────────────────────────────────────────
function getMissingLogs(users, logs, periodStart, periodEnd) {
  const results = [];
  const start = new Date(periodStart + "T00:00:00");
  const end   = new Date(periodEnd   + "T00:00:00");
  const today = new Date();
  today.setHours(0,0,0,0);

  // 활성 직원만
  const activeEmps = users.filter(u =>
    (!u.resignedDate || u.resignedDate >= periodStart) &&
    u.role === "employee" &&
    u.joinDate && new Date(u.joinDate + "T00:00:00") <= end
  );

  for (const emp of activeEmps) {
    const empStart = new Date(Math.max(start, new Date(emp.joinDate + "T00:00:00")));
    const missing = [];
    for (let d = new Date(empStart); d <= end && d <= today; d.setDate(d.getDate()+1)) {
      const dow = d.getDay();
      if (dow === 0 || dow === 6) continue; // 주말 제외
      const ds = d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
      if (emp.resignedDate && ds > emp.resignedDate) break; // 퇴사일 이후는 제외
      if (Array.isArray(emp.noLogDates) && emp.noLogDates.includes(ds)) continue; // 일지 없이 두는 날 (관리자 지정)
      const hasLog = logs.some(l => l.userId === emp.id && l.date === ds);
      if (!hasLog) missing.push(ds);
    }
    if (missing.length > 0) results.push({ emp, missing });
  }
  return results;
}

function getAESTDate() {
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Australia/Sydney', year:'numeric', month:'2-digit', day:'2-digit'
  }).formatToParts(now);
  return `${parts.find(p=>p.type==='year').value}-${parts.find(p=>p.type==='month').value}-${parts.find(p=>p.type==='day').value}`;
}

function calcMgmtPeriod(dateStr) {
  const BASE = new Date('2026-04-13T00:00:00');
  const target = new Date(dateStr + 'T00:00:00');
  const diff = _fnDiff(target);
  const ps = new Date(BASE); ps.setDate(ps.getDate() + diff*14);
  const pe = new Date(ps); pe.setDate(pe.getDate() + 13);
  // ⚠️ toISOString() 은 UTC 변환이라 호주 기준 하루 밀려나옴 — 로컬 포매터 사용.
  const fmt = d => localDateStr(d);
  return { ps: fmt(ps), pe: fmt(pe), diff };
}

// 한 직원의 Tax 부족 진단 — fixedPay 직원 (거주자/WHV).
// 현재 회계연도에 '실제로 지급된' 격주 정기들의 누적(Net+Tax) 기준 (연환산 ×26 예측 아님).
// 반환: null (부족 없음) 또는 { ... 진단 정보 }
function computeTaxShortfall(user, lv, logs) {
  if (!lv) return null;
  const isContractor = !!lv.noLeave;
  const fixedSum = (parseFloat(lv.fixedNet)||0) + (parseFloat(lv.fixedTax)||0) + (parseFloat(lv.fixedSuper)||0);
  const hasHist = Array.isArray(lv.fixedPayHistory) && lv.fixedPayHistory.length > 0;
  const useFixedPay = (!isContractor || lv.hasFlatPay || hasHist) && (fixedSum > 0 || hasHist);
  if (!useFixedPay) return null;

  // ── 현재 회계연도(7/1~다음해 6/30) 실제 누적 — 근무로그가 있는 격주 정기만, 정기 시점 고정값으로 Net+Tax 합산 ──
  const fyKeyFor = (s) => { const [y,m] = s.split('-').map(Number); return m >= 7 ? y : y - 1; };
  const FORT_BASE = new Date("2026-04-13T00:00:00");
  const periodStartOf = (s) => {
    const d = new Date(s + "T00:00:00");
    const idx = _fnDiff(d);
    const ps = new Date(FORT_BASE); ps.setDate(ps.getDate() + idx*14);
    return `${ps.getFullYear()}-${String(ps.getMonth()+1).padStart(2,"0")}-${String(ps.getDate()).padStart(2,"0")}`;
  };
  const fixedPayAt = (ps) => {
    if (manualTaxTypeForPeriod(lv, ps) === "ABN") return { net: 0, tax: 0 };  // ABN 기간 — 고정급여 없음
    const h = (lv.fixedPayHistory || []).slice().sort((a,b)=>(b.from||"").localeCompare(a.from||""));
    if (h.length === 0) return { net: parseFloat(lv.fixedNet)||0, tax: parseFloat(lv.fixedTax)||0 };
    const e = h.find(x => x.from <= ps);
    if (!e || e.end) return { net: 0, tax: 0 };  // 첫 이력일 이전 기간·고정급 종료 — 미적용(소급 방지)
    return { net: parseFloat(e.net)||0, tax: parseFloat(e.tax)||0 };
  };
  const curFy = fyKeyFor(today);
  const periods = new Set();
  (logs || []).forEach(l => {
    if (l && l.userId === user.id && l.date) {
      const ps = periodStartOf(l.date);
      if (fyKeyFor(ps) === curFy) periods.add(ps);
    }
  });
  if (periods.size === 0) return null;
  let grossYTD = 0, taxYTD = 0;
  periods.forEach(ps => { const fp = fixedPayAt(ps); grossYTD += fp.net + fp.tax; taxYTD += fp.tax; });
  if (grossYTD <= 0) return null;

  const visaType = (user && user.visa) ? user.visa.type : null;
  const isWHV = visaType && (visaType.toUpperCase().includes('WHV') || visaType==='417' || visaType==='462' || visaType.toUpperCase().includes('WH1') || visaType.toUpperCase().includes('WH2') || visaType.toUpperCase().includes('WH3'));
  const reqTax = isWHV ? calcAnnualTaxWHV(grossYTD) : calcAnnualTaxResident(grossYTD);
  const shortfall = reqTax - taxYTD;
  if (shortfall <= 200) return null;  // 노이즈 컷 (충분히 떼고 있거나 과세 전)
  const periodCount = periods.size;
  return {
    grossYTD, reqTax, taxYTD, shortfall, periodCount,
    suggestFortnightlyTax: reqTax / periodCount,
    isWHV, crossedBracket: grossYTD > 45000,
  };
}

// 격주(또는 지정 간격) 자동 반복 공제 생성기.
// recurringDeductions 설정 배열을 받아, startDate 부터 오늘까지 간격마다의 날짜에
// 각 직원 savedDeductions 에 (같은 날짜+항목명이 없으면) 항목을 추가한 새 leaves 반환.
// 변경 없으면 null (멱등 — 여러 번 돌려도 중복 안 생김).
function computeRecurringDeductions(configs, leaves, todayStr) {
  if (!configs || !configs.length || !leaves) return null;
  const newLeaves = {...leaves};
  let changed = false;
  configs.forEach(cfg => {
    if (!cfg || cfg.active === false) return;
    const desc = (cfg.desc || "").trim();
    const emps = cfg.employees || [];
    if (!desc || !cfg.startDate || !emps.length) return;
    const monthly = cfg.intervalType === 'monthly';   // 매월 같은 '일'(day-of-month)
    const step = parseInt(cfg.intervalDays) || 14;
    const amount = parseFloat(cfg.amount) || 0;
    // startDate ~ today: monthly 면 매월 같은 날, 아니면 step(일) 간격
    const dates = [];
    const end = new Date(todayStr + "T00:00:00");
    let d = new Date(cfg.startDate + "T00:00:00"), guard = 0;
    while (d <= end && guard < 520) {
      dates.push(d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"));
      if (monthly) d.setMonth(d.getMonth() + 1);
      else d.setDate(d.getDate() + step);
      guard++;
    }
    emps.forEach(uid => {
      const lv = newLeaves[uid];
      if (!lv) return;
      const sd = Array.isArray(lv.savedDeductions) ? [...lv.savedDeductions] : Object.values(lv.savedDeductions || {});
      let uChanged = false;
      dates.forEach(ds => {
        const exists = sd.some(x => x && x.date === ds && (x.desc || "").trim() === desc);
        if (!exists) {
          sd.push({ id: Date.now() + Math.random(), date: ds, desc, amount, recurId: cfg.id || true });
          uChanged = true; changed = true;
        }
      });
      if (uChanged) newLeaves[uid] = {...lv, savedDeductions: sd};
    });
  });
  return changed ? newLeaves : null;
}
