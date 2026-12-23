// WorkLog 계산: 급여 화면의 급여 계산 (일당, 기준시간, 근무 집계, 킵 잔액, 2주 급여)
//
// 급여 화면(PayrollTab)이 그릴 때마다 makeWageCalc(...)를 불러 아래 함수들을 받아 씁니다.
// 화면 상태(useState)나 저장(persist)은 여기 넣지 않습니다. 받은 자료로 계산만 합니다.
//
// ⚠️ 킵 변동분(variable) 계산식은 여기 없고 네 군데에 조금씩 다르게 있습니다. 결과가 달라지므로 합치지 마세요.
//    정산 저장(PayrollTab의 saveCarryover), 정산 표시(PayrollTab의 "Keep / Cash - 변동분 관리"),
//    정산 요약의 직원별 줄과 합계(SummarySection의 rows, totKeep)

// leaves: 직원별 급여·연차 설정, users: 직원 목록, logs: 근무일지, periodStart~periodEnd: 보고 있는 2주 구간
function makeWageCalc({ leaves, users, logs, periodStart, periodEnd }) {
  // 일당 조회 — 기간(pStart)을 주면 그 시점에 유효한 history rate 가 우선.
  // (contractorRateHistory 가 있으면 ci.dailyRate 보다 우선 적용해서 인상 반영)
  const getDailyRate = (userId, pStart) => {
    const lv = leaves[userId] || {};
    const ci = lv.contractorInfo;
    const rhArr   = Array.isArray(lv.rateHistory) ? lv.rateHistory : Object.values(lv.rateHistory || {});
    const crhArr  = Array.isArray(lv.contractorRateHistory) ? lv.contractorRateHistory : Object.values(lv.contractorRateHistory || {});
    const allHist = [...rhArr, ...crhArr]
      .filter(r => r && r.from && r.dailyRate && parseFloat(r.dailyRate) > 0);
    if (allHist.length > 0) {
      const ref = pStart || today;
      // ref 시점에 적용되는 가장 최근 rate (r.from <= ref)
      const applicable = [...allHist]
        .filter(r => r.from <= ref)
        .sort((a, b) => (b.from || "").localeCompare(a.from || ""))[0];
      if (applicable) return parseFloat(applicable.dailyRate);
      // ref 이전 기록이 없으면 가장 빠른(=최초) rate 사용 (입사 전 조회 등)
      const earliest = [...allHist].sort((a, b) => (a.from || "").localeCompare(b.from || ""))[0];
      if (earliest) return parseFloat(earliest.dailyRate);
    }
    // history 가 없을 때만 ci.dailyRate 폴백
    if (ci && parseFloat(ci.dailyRate) > 0) return parseFloat(ci.dailyRate);
    return 0;
  };

  const getReqDays = (userId) => (leaves[userId] || {}).reqDays || 8;
  const getReqExtraHours = (userId) => (leaves[userId] || {}).reqExtraHours || 0;
  const getCarryover = (userId) => (leaves[userId] || {}).wageCarryover || { fullDays: 0, partHours: 0, otHours: 0 };
  const getKeepBalance = (userId) => parseFloat((leaves[userId] || {}).keepBalance) || 0;
  // 해당 기간 입금 합계
  const getPeriodDeposits = (userId, ps) => {
    const lv = leaves[userId] || {};
    const BASE = new Date("2026-04-13T00:00:00");
    const idx = _fnDiff(ps);
    const peDate = new Date(BASE); peDate.setDate(peDate.getDate()+(idx+1)*14-1);
    const pe = peDate.getFullYear()+"-"+String(peDate.getMonth()+1).padStart(2,"0")+"-"+String(peDate.getDate()).padStart(2,"0");
    return (lv.keepDeposits||[]).filter(d=>d.date>=ps&&d.date<=pe).reduce((s,d)=>s+(parseFloat(d.amount)||0),0);
  };

  // 이 기간 정산 완료 여부 및 결과 확인
  const getSettledBalance = (userId, ps) => {
    const hist = (leaves[userId] || {}).keepBalanceHistory || [];
    const entry = hist.find(h => h.periodStart === ps);
    return entry ? parseFloat(entry.balance || 0) : null;
  };

  const getKeepBalanceAtPeriod = (userId, ps) => {
    const lv = leaves[userId] || {};
    const hist = lv.keepBalanceHistory || [];
    const sorted = [...hist].sort((a,b) => b.periodStart.localeCompare(a.periodStart));
    // 이 기간 시작 잔액 = 직전 기간 (ps 보다 이전) 정산 후 잔액
    const prevEntry = sorted.find(h => h.periodStart < ps);
    if (prevEntry) return parseFloat(prevEntry.balance || 0);
    // 이전 기록이 없으면 → keepBalance가 최초 시작 잔액
    // (히스토리 이전부터 쌓인 잔액이므로 항상 keepBalance 사용)
    return parseFloat(lv.keepBalance || 0);
  };

  // 급여기간별 기준 조회 (이력 기반 - 기간 변경해도 과거 기준 유지)
  const getReqForPeriod = (userId, pStart) => {
    const lv = leaves[userId] || {};
    const history = lv.reqHistory || [];
    if (history.length > 0) {
      const sorted = [...history].sort((a, b) => b.from.localeCompare(a.from));
      const match = sorted.find(h => h.from <= pStart);
      if (match) return { days: match.days || 0, hours: match.hours || 0 };
      const earliest = sorted[sorted.length - 1];
      return { days: earliest.days || 0, hours: earliest.hours || 0 };
    }
    // 이력 없으면 현재 설정값 사용
    return { days: lv.reqDays || 8, hours: lv.reqExtraHours || 0 };
  };

  const getPeriodLogs = (userId) =>
    logs.filter(l => l.userId === userId && l.date >= periodStart && l.date <= periodEnd)
        .sort((a, b) => a.date.localeCompare(b.date));

  const calcWorkStats = (periodLogs) => {
    let fullDays = 0, partHours = 0, otHours = 0, travelTotal = 0;
    periodLogs.forEach(l => {
      if (l.workType === "fulltime" || l.workType === "publicholiday" || !l.workType) fullDays++;
      else if (l.workType === "overtime") { fullDays++; otHours += calcHours(l.otStart || FULLTIME_END, l.otEnd || FULLTIME_END); }
      else if (l.workType === "parttime") partHours += (l.hours || 0);
      if (l.travel && l.travel.allowance) travelTotal += l.travel.allowance;
      if (l.travel && l.travel.hasDinner) travelTotal += 25;
    });
    return { fullDays, partHours, otHours, travelTotal };
  };

  const calcWage = (userId) => {
    const lv = leaves[userId] || {};
    // 계약자→직원 전환자: noLeave=false 라도 전환일(leaveStartDate) 이전 기간은 계약자로 판정.
    // (계약자 이력이 있는 직원만 해당 — 일반 직원/계약자는 영향 없음. 과거 지급기간 소급 방지)
    const _crhLen = (Array.isArray(lv.contractorRateHistory) ? lv.contractorRateHistory : Object.values(lv.contractorRateHistory||{})).length;
    // 수동 ABN/TFN 기간에서 이 정기가 ABN 이면 계약자 + 고정급 미적용 (TFN→ABN 전환 반영)
    const _isAbnPeriod = manualTaxTypeForPeriod(lv, periodStart) === "ABN";
    const isContractor = _isAbnPeriod || !!lv.noLeave || (_crhLen > 0 && !!lv.leaveStartDate && periodStart < lv.leaveStartDate);
    // fixedPay 기간별 조회 — 이력(fixedPayHistory)이 있으면 그 기간에 해당하는 이력만 적용.
    // ⚠️ 첫 이력일(from) 이전 기간엔 고정급여 미적용(0) — 날짜지정한 고정급여가 지난 기간에 소급되던 버그 방지.
    const _fph = Array.isArray(lv.fixedPayHistory) ? lv.fixedPayHistory : Object.values(lv.fixedPayHistory||{});
    const _fpEntry = _fph.length
      ? [..._fph].sort((a,b)=>(b.from||"").localeCompare(a.from||"")).find(h => (h.from||"") <= periodStart)
      : null;
    // 이 기간에 고정급여 적용 여부: 이력 있으면 해당 기간 이력 존재 여부, 이력 없으면 hasFlatPay 플래그
    //   단, 이력 항목에 end:true(고정급 종료 마커)면 그 시점부터 고정급 미적용(TFN→ABN 전환 등).
    const hasFlatPay = _isAbnPeriod ? false : _fph.length ? (!!_fpEntry && !_fpEntry.end) : !!lv.hasFlatPay;
    const getFixedPayForPeriod = () => {
      // 기간별 고정급 오버라이드(부분근무 기간 등) 우선 적용
      const _ovr = (lv.fixedPayOverrides || {})[periodStart];
      if (_ovr) return { net: parseFloat(_ovr.net)||0, tax: parseFloat(_ovr.tax)||0, sup: parseFloat(_ovr.sup)||0 };
      if (!_fph.length) return { net: parseFloat(lv.fixedNet)||0, tax: parseFloat(lv.fixedTax)||0, sup: parseFloat(lv.fixedSuper)||0 };
      if (!_fpEntry || _fpEntry.end) return { net: 0, tax: 0, sup: 0 };
      return { net: parseFloat(_fpEntry.net)||0, tax: parseFloat(_fpEntry.tax)||0, sup: parseFloat(_fpEntry.sup)||0 };
    };
    const hasFixedHist = _fph.length > 0;
    const fp = (!isContractor || hasFlatPay) ? getFixedPayForPeriod() : {net:0,tax:0,sup:0};
    const fixedNet   = fp.net;
    const fixedTax   = fp.tax;
    const fixedSuper = fp.sup;
    const fixedTotal = fixedNet + fixedTax + fixedSuper;
    const dailyRate = getDailyRate(userId, periodStart);
    const { days: reqDays, hours: reqExtraHours } = getReqForPeriod(userId, periodStart);
    const carry = getCarryover(userId);
    if (!dailyRate && !hasFlatPay) return null;
    const periodLogs = getPeriodLogs(userId);
    const stats = calcWorkStats(periodLogs);
    const partHourlyRate = dailyRate / 9;  // 파트타임: 일당 ÷ 9
    const otHourlyRate   = dailyRate / 8;  // 오버타임: 일당 ÷ 8
    // ── 기준 채우기 알고리즘 ────────────────────────────────────────────
    // 연차 사용일을 풀타임으로 계산
    const usageRecs = (lv.usageRecords || []);
    // 연차 날짜(r.date)가 기간 안에 있으면 r.days 전체를 반영
    const pStartStr = periodStart;
    const pEndDate = new Date(periodStart + "T00:00:00"); pEndDate.setDate(pEndDate.getDate() + 13);
    const pEndStr = pEndDate.getFullYear()+"-"+String(pEndDate.getMonth()+1).padStart(2,"0")+"-"+String(pEndDate.getDate()).padStart(2,"0");
    const leaveHoursInPeriod = usageRecs.reduce((sum, r) => {
      // 날짜가 기간 내에 있으면 일수 전체 반영 (달력 겹침 계산 없이)
      // 지급(grant)은 연차를 쓴 게 아니라 늘려준 것 → 근무시간에 넣지 않음
      if ((r.type || "use") === "use" && r.date >= pStartStr && r.date <= pEndStr) {
        return sum + (r.days || 1) * 9;
      }
      return sum;
    }, 0);

    // 순서: 풀타임 → 파트타임 → 오버타임(파트시급으로 채움) → 초과분은 각 시급으로
    const reqH = reqDays * 9 + reqExtraHours;
    const fullH  = stats.fullDays * 9;   // 풀타임을 시간으로
    const partH  = stats.partHours;
    const otH    = stats.otHours;
    const allPartH = fullH + partH + leaveHoursInPeriod; // 풀+파트+연차 합산

    // 기준을 파트로 채우기
    const partForBase  = Math.min(allPartH, reqH);
    const excessPartH  = allPartH - partForBase;
    const remainBase   = reqH - partForBase;

    // 부족분을 OT로 채우기 (파트시급)
    const otForBase  = Math.min(otH, remainBase);
    const excessOtH  = otH - otForBase;
    const deficitH   = remainBase - otForBase;

    // 그로스 계산
    const basePay  = (partForBase + deficitH > 0 ? 0 : 0); // 기준분은 지급액으로 처리
    const partPay  = excessPartH * partHourlyRate;
    const otPay    = excessOtH   * otHourlyRate;
    const deficitPay = -deficitH * partHourlyRate;
    const travel   = stats.travelTotal;
    const gross    = stats.fullDays * dailyRate + partH * partHourlyRate + otH * otHourlyRate + travel;
    let tax = 0, superAmt = 0, net = gross;
    const empUser = (users||[]).find(u => u.id === userId);
    const visaType = empUser && empUser.visa ? empUser.visa.type : null;
    if (!isContractor) { tax = calcFortnightlyTax(gross, visaType); superAmt = gross * 0.12; net = gross - tax - superAmt; }
    const workedH = stats.fullDays * 9 + stats.partHours + stats.otHours + leaveHoursInPeriod;
    const diffH = workedH - reqH;
    const lvDays = Math.floor(diffH / 9);
    const lvPart = diffH - lvDays * 9;
    return { dailyRate, reqDays, reqH, reqExtraHours, partHourlyRate, otHourlyRate,
             stats, carry, basePay, partPay, otPay, travel, gross,
             tax, superAmt, net, cashOut: net * 0.75,
             excessPartH, excessOtH, deficitH,
             workedH, diffH, lvDays, lvPart,
             isContractor, hasFlatPay, isWHV: isWHVVisa(visaType), periodLogs,
             fixedNet, fixedTax, fixedSuper, fixedTotal, visaType,
             leaveHoursInPeriod,
             keepBalance: getKeepBalanceAtPeriod(userId, periodStart) + getPeriodDeposits(userId, periodStart) };
  };

  return {
    getDailyRate, getReqDays, getReqExtraHours, getCarryover, getKeepBalance, getPeriodDeposits,
    getSettledBalance, getKeepBalanceAtPeriod, getReqForPeriod, getPeriodLogs, calcWorkStats, calcWage
  };
}
