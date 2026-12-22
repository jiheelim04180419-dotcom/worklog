// WorkLog 데이터: Firebase 로그인(직원별 계정), 읽기·쓰기, 실시간 받기(fbStream), 직원 모드 데이터 범위(_wl…)

const DEFAULT_FB_URL = "https://knmtilingptyltd-12520-default-rtdb.firebaseio.com";
let _fbUrl = null;
function getFbUrl() { try { return localStorage.getItem("wm_fb_url") || DEFAULT_FB_URL; } catch { return DEFAULT_FB_URL; } }
function setFbUrl(url) { _fbUrl = url; try { localStorage.setItem("wm_fb_url", url); } catch {} }
// ── Firebase 로그인 (직원별 계정) ─────────────────────────────────────────────
// 세 앱(WorkLog·인보이스·SiteLog)이 똑같은 코드를 씀. 직원은 예전 아이디/비밀번호 그대로 로그인하고,
// 앱이 Firebase Auth 계정(아이디 해시 이메일)으로 로그인해 받은 토큰을 모든 DB 요청에 ?auth= 로 붙인다.
// 비밀번호는 DB 에 저장하지 않음(Firebase Auth 가 해시로 보관).
//   authMap/{uid} = {id, admin, off}  어느 계정이 어느 직원인지 + DB 규칙용 권한 (관리자만 수정)
//   loginIndex/{아이디해시} = {v}     비밀번호 리셋 때마다 새 계정(버전+1)을 만들기 때문에 현재 버전 (공개)
// 관리자가 비밀번호를 리셋하면 새 버전 계정을 만들고 예전 계정 연결을 끊음 → 예전 토큰은 DB 접근 불가.
const FB_DB = 'https://knmtilingptyltd-12520-default-rtdb.firebaseio.com';
const FB_API_KEY = 'AIzaSyCnthAi14hL60O63K5q0ea_PBo1ALg8w_w';
const FB_AUTH_LS = 'knm_fb_auth_v2';
const FB_ID_DOMAIN = 'staff.knmtilingbathurst.com';
let _fbAuth = null;
try { _fbAuth = JSON.parse(localStorage.getItem(FB_AUTH_LS) || 'null'); } catch (e) {}
let fbOnAuthLost = null;   // 앱별: 토큰이 무효(리셋·퇴사)가 됐을 때 로그인 화면으로
function _fbAuthSave(a) {
  _fbAuth = a;
  try { a ? localStorage.setItem(FB_AUTH_LS, JSON.stringify(a)) : localStorage.removeItem(FB_AUTH_LS); } catch (e) {}
}
function fbSignOut() { _fbAuthSave(null); }
async function _fbKey(id) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('knm-login|' + id));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 24);
}
// Firebase 는 비밀번호 6자 이상이 필요 → 직원 비밀번호 앞뒤에 고정 문자를 붙여 씀
function _fbPass(pw) { return 'knm#' + pw + '#wl'; }
function _fbEmail(key, v) { return key + (v ? '.' + v : '') + '@' + FB_ID_DOMAIN; }
async function _fbIdt(method, body) {
  const r = await fetch('https://identitytoolkit.googleapis.com/v1/accounts:' + method + '?key=' + FB_API_KEY, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((d.error && d.error.message) || ('HTTP ' + r.status));
  return d;
}
async function _fbLoginVer(key) {
  const r = await fetch(FB_DB + '/loginIndex/' + key + '.json');
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const d = await r.json();
  return (d && d.v) || 0;
}
function _fbKeep(d, id, admin) {
  _fbAuthSave({ id, uid: d.localId, admin: !!admin, idToken: d.idToken, refreshToken: d.refreshToken,
    exp: Date.now() + (Number(d.expiresIn) - 120) * 1000 });
}
// 로그인. 실패하면 Error: WRONG(아이디/비번 틀림) · OFF(퇴사/차단) · UNMAPPED(계정 미연결) · 그 외(네트워크 등)
async function fbSignIn(id, pw) {
  const key = await _fbKey(id);
  const v = await _fbLoginVer(key);
  let d;
  try { d = await _fbIdt('signInWithPassword', { email: _fbEmail(key, v), password: _fbPass(pw), returnSecureToken: true }); }
  catch (e) { if (/INVALID_LOGIN|INVALID_PASSWORD|EMAIL_NOT_FOUND|INVALID_EMAIL|USER_DISABLED/.test(e.message)) throw new Error('WRONG'); throw e; }
  const r = await fetch(FB_DB + '/authMap/' + d.localId + '.json?auth=' + encodeURIComponent(d.idToken));
  const m = r.ok ? await r.json() : null;
  if (!m || m.id !== id) throw new Error('UNMAPPED');
  if (m.off) throw new Error('OFF');
  _fbKeep(d, id, m.admin);
}
function fbLoginErrText(e) {
  const m = String((e && e.message) || e);
  if (m === 'WRONG') return '아이디 또는 비밀번호가 올바르지 않습니다.';
  if (m === 'OFF') return '🚫 사용이 중지된 계정이에요. 관리자에게 문의하세요.';
  if (m === 'UNMAPPED') return '계정이 아직 연결되지 않았어요. 관리자에게 문의하세요.';
  if (/TOO_MANY/.test(m)) return '시도가 너무 많아요. 잠시 뒤 다시 해 주세요.';
  return '연결 실패: ' + m;
}
let _fbTokP = null;
async function fbIdToken(force) {
  if (!_fbAuth) return null;
  if (!force && _fbAuth.exp > Date.now()) return _fbAuth.idToken;
  if (!_fbTokP) _fbTokP = (async () => {
    try {
      const r = await fetch('https://securetoken.googleapis.com/v1/token?key=' + FB_API_KEY, {
        method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(_fbAuth.refreshToken)
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        if (r.status >= 400 && r.status < 500) { _fbAuthSave(null); if (fbOnAuthLost) fbOnAuthLost(); }
        return null;
      }
      _fbAuthSave({ ..._fbAuth, idToken: d.id_token, refreshToken: d.refresh_token, exp: Date.now() + (Number(d.expires_in) - 120) * 1000 });
      return d.id_token;
    } catch (e) { return _fbAuth && _fbAuth.idToken; } finally { _fbTokP = null; }
  })();
  return _fbTokP;
}
function _fbWithAuth(url, t) { return t ? url + (url.includes('?') ? '&' : '?') + 'auth=' + encodeURIComponent(t) : url; }
async function fbAuthUrl(url, force) { return _fbWithAuth(url, await fbIdToken(force)); }
// 401 이 '로그인 무효(퇴사·차단)'인지 '이 데이터만 권한 없음'인지 구분 — 내 authMap 이 살아 있으면 권한 문제라 로그인 유지
async function _fbLoginAlive() {
  if (!_fbAuth || !_fbAuth.uid) return false;
  try {
    const r = await fetch(await fbAuthUrl(FB_DB + '/authMap/' + _fbAuth.uid + '.json'));
    if (r.status === 401) return false;
    if (!r.ok) return true;   // 네트워크·서버 오류는 판단 보류 → 로그인 유지
    const m = await r.json();
    return !!(m && m.id === _fbAuth.id && !m.off);
  } catch (e) { return true; }
}
// DB 요청용 fetch — 토큰을 붙이고, 401 이면 토큰을 새로 받아 한 번 재시도. 그래도 401 이고 계정이 무효면 로그아웃 처리.
async function fbFetch(url, opts) {
  let r = await fetch(await fbAuthUrl(url), opts);
  if (r.status === 401 && _fbAuth) {
    r = await fetch(await fbAuthUrl(url, true), opts);
    if (r.status === 401 && _fbAuth && !(await _fbLoginAlive())) { _fbAuthSave(null); if (fbOnAuthLost) fbOnAuthLost(); }
  }
  return r;
}
async function _fbJson(method, path, body) {
  const r = await fbFetch(FB_DB + '/' + path + '.json', body === undefined ? { method } :
    { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error('DB ' + r.status);
  return r.json();
}
// 본인 비밀번호 변경 (현재 비밀번호 확인 후)
async function fbChangeOwnPw(cur, next) {
  if (!_fbAuth) throw new Error('NOAUTH');
  const id = _fbAuth.id;
  await fbSignIn(id, cur);
  const d = await _fbIdt('update', { idToken: _fbAuth.idToken, password: _fbPass(next), returnSecureToken: true });
  _fbKeep(d, id, _fbAuth.admin);
}
function fbUserFlags(u) {
  return { admin: !!u && (u.role === 'admin' || u.role === 'superadmin' || u.id === 'admin'),
    view: !!u && u.role === 'viewadmin',   // 준관리자(카일·맥스): 전부 읽기만
    off: !u || !!u.resignedDate || u.active === false || u.disabled === true || u.left === true || u.resigned === true };
}
// 관리자: 직원 계정 만들기 / 비밀번호 리셋 (새 버전 계정 생성 → 연결 교체)
async function fbAdminSetPw(id, pw, flags) {
  const key = await _fbKey(id);
  let v = await _fbLoginVer(key), d = null;
  for (let i = 0; i < 5 && !d; i++) {
    v++;
    try { d = await _fbIdt('signUp', { email: _fbEmail(key, v), password: _fbPass(pw), returnSecureToken: true }); }
    catch (e) { if (!/EMAIL_EXISTS/.test(e.message)) throw e; }
  }
  if (!d) throw new Error('EMAIL_EXISTS');
  const map = (await _fbJson('GET', 'authMap')) || {};
  const upd = {};
  Object.keys(map).forEach(u => { if (map[u] && map[u].id === id && u !== (_fbAuth && _fbAuth.uid)) upd[u] = null; });
  upd[d.localId] = { id, admin: !!flags.admin, view: !!flags.view, off: !!flags.off };
  await _fbJson('PATCH', 'authMap', upd);
  await _fbJson('PUT', 'loginIndex/' + key, { v });
  if (_fbAuth && _fbAuth.id === id) {   // 내 비밀번호를 리셋한 경우: 새 계정으로 갈아타고 예전 연결 정리
    const old = _fbAuth.uid;
    _fbKeep(d, id, flags.admin);
    await _fbJson('PATCH', 'authMap', { [old]: null }).catch(() => {});
  }
}
// 관리자: 직원 목록의 역할·퇴사 상태를 authMap(DB 규칙용)에 맞춤. 지워진 직원 계정은 차단.
async function fbAdminSyncFlags(users) {
  if (!_fbAuth || !_fbAuth.admin) return;
  const map = (await _fbJson('GET', 'authMap')) || {};
  const byId = {};
  (users || []).forEach(u => { if (u && u.id) byId[u.id] = u; });
  const upd = {};
  Object.keys(map).forEach(uid => {
    const m = map[uid];
    if (!m || uid === _fbAuth.uid) return;   // 내 계정은 건드리지 않음(실수로 잠기지 않게)
    const w = fbUserFlags(byId[m.id]);
    if (!!m.admin !== w.admin) upd[uid + '/admin'] = w.admin;
    if (!!m.view !== w.view) upd[uid + '/view'] = w.view;
    if (!!m.off !== w.off) upd[uid + '/off'] = w.off;
  });
  if (Object.keys(upd).length) await _fbJson('PATCH', 'authMap', upd);
}
async function fbGet(path, query) {
  const base = _fbUrl || getFbUrl(); if (!base) return null;
  try { const r = await fbFetch(base + "/" + path + ".json" + (query || "")); if (!r.ok) return null; return await r.json(); } catch { return null; }
}
// 직원 범위 — 직원(employee)은 본인 데이터만 받고, 관리자·준관리자는 전체를 받음
function _wlScope(sess) { return { me: sess && sess.id, full: !sess || sess.role !== "employee", view: !!sess && sess.role === "viewadmin" }; }
function _wlQ(key, val) { return '?orderBy=' + encodeURIComponent('"' + key + '"') + '&equalTo=' + encodeURIComponent(JSON.stringify(val)); }
function _wlStreams(sc) {
  if (!sc || sc.full) return [{ node: "users", path: "users" }, { node: "logs", path: "logs" }, { node: "leaves", path: "leaves" }, { node: "companies", path: "companies" }];
  return [{ node: "users", path: "users", q: _wlQ("id", sc.me) }, { node: "logs", path: "logs", q: _wlQ("userId", sc.me) },
          { node: "leaves", path: "leaves/" + sc.me }, { node: "companies", path: "companies" }];
}
// 직원 화면용 이름 목록(staffDirectory) — 이름과 생일(월·일)만. 생년·비자 등은 관리자만 봄
function _wlDirFrom(users) {
  const dir = {};
  (users || []).forEach(u => { if (u && u.id && !u.resignedDate) dir[u.id] = { name: u.name || "", birthDate: u.birthDate && u.birthDate.length >= 10 ? "2000" + u.birthDate.slice(4, 10) : "" }; });
  return dir;
}
// Firebase·JSON 객체 키 순서와 같게: 작은 정수 키는 숫자순 먼저, 나머지는 문자열순
function _wlKeyCmp(a, b) {
  const ia = /^\d{1,10}$/.test(a) && +a <= 4294967294, ib = /^\d{1,10}$/.test(b) && +b <= 4294967294;
  if (ia && ib) return a - b; if (ia) return -1; if (ib) return 1;
  return a < b ? -1 : a > b ? 1 : 0;
}
function _wlMergeDir(self, dir) {
  const out = self ? [self] : [];
  Object.keys(dir || {}).forEach(id => { if (self && id === self.id) return; const d = dir[id] || {}; out.push({ id, name: d.name || "", birthDate: d.birthDate || "" }); });
  return out;
}
// 정산 잠금 날짜(payLocks/{직원}) — 마지막 정산완료 구간(keepBalanceHistory)의 끝 날짜. 보안 규칙이 이 날짜까지의
//   근무일지를 직원이 못 바꾸게 막음. 정산완료/취소로 이력이 바뀔 때 관리자 저장에서 같이 갱신.
function _wlLockEnd(lv) {
  const h = lv && lv.keepBalanceHistory;
  const ps = (Array.isArray(h) ? h : Object.values(h || {})).map(x => x && x.periodStart).filter(Boolean).sort();
  if (!ps.length) return null;
  const [y, m, d] = ps[ps.length - 1].split("-").map(Number);
  const e = new Date(Date.UTC(y, m - 1, d + 13));
  return e.getUTCFullYear() + "-" + String(e.getUTCMonth() + 1).padStart(2, "0") + "-" + String(e.getUTCDate()).padStart(2, "0");
}
// leaves 저장 — 노드 통째(PUT) 대신 바뀐 직원·항목만 PATCH (다른 직원 데이터를 덮어쓰지 않게)
function _wlLeavesDiff(prev, next) {
  prev = prev || {}; next = next || {};
  const upd = {};
  Object.keys(prev).forEach(id => { if (!(id in next)) upd[id] = null; });
  Object.keys(next).forEach(id => {
    const a = prev[id], b = next[id];
    if (!a || typeof a !== "object" || !b || typeof b !== "object") { if (JSON.stringify(a) !== JSON.stringify(b)) upd[id] = b === undefined ? null : b; return; }
    new Set([...Object.keys(a), ...Object.keys(b)]).forEach(f => {
      if (JSON.stringify(a[f]) !== JSON.stringify(b[f])) upd[id + "/" + f] = b[f] === undefined ? null : b[f];
    });
  });
  return upd;
}
async function fbSet(path, value) {
  const base = _fbUrl || getFbUrl(); if (!base) return false;
  try { const r = await fbFetch(base + "/" + path + ".json", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(value) }); return r.ok; } catch { return false; }
}
// PATCH — 지정한 키들만 갱신(값 null 이면 해당 키 삭제). 나머지 키는 건드리지 않음.
// 근무일지를 통째로 덮어쓰지 않고 변경분만 저장 → 여러 기기 동시저장 시 손실 방지.
async function fbUpdate(path, value) {
  const base = _fbUrl || getFbUrl(); if (!base) return false;
  try { const r = await fbFetch(base + "/" + path + ".json", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(value) }); return r.ok; } catch { return false; }
}
// 실시간 동기화 — Firebase REST 스트리밍(EventSource). 연결 시 1회 전체, 이후엔 바뀐 부분만 수신.
//   (예전 30초 전체 폴링은 하루 2GB+ 다운로드 → Blaze 과금 원인이었음)
//   onData(최신 전체값 사본, 전체수신여부). 반환값 = 연결 종료 함수.
function _fbApplyAt(root, segs, val) {
  if (!segs.length) return val;
  if (root === null || typeof root !== "object") root = {};
  let o = root;
  for (let i = 0; i < segs.length - 1; i++) { const k = segs[i]; if (o[k] === null || typeof o[k] !== "object") o[k] = {}; o = o[k]; }
  const k = segs[segs.length - 1];
  if (val === null) delete o[k]; else o[k] = val;
  return root;
}
function fbStream(path, onData, query) {
  const base = _fbUrl || getFbUrl(); if (!base) return () => {};
  let raw = null, es = null, closed = false, retry = null;
  const handle = (isPatch) => (e) => {
    let m; try { m = JSON.parse(e.data); } catch { return; }
    if (!m) return;
    const segs = String(m.path || "/").split("/").filter(Boolean);
    if (isPatch) Object.keys(m.data || {}).forEach(k => { raw = _fbApplyAt(raw, segs.concat(k.split("/").filter(Boolean)), m.data[k]); });
    else raw = _fbApplyAt(raw, segs, m.data);
    // 사본 전달(JSON 왕복) — 화면 state 와 내부 미러를 분리, 배열 빈칸은 null 로 정규화(REST 와 동일)
    onData(raw == null ? null : JSON.parse(JSON.stringify(raw)), !isPatch && !segs.length);
  };
  // 토큰은 1시간마다 만료 → 서버가 auth_revoked 를 보내면 새 토큰으로 다시 연결(연결 시 전체 1회 재수신)
  const open = async (force) => {
    const u = await fbAuthUrl(base + "/" + path + ".json" + (query || ""), force);
    if (closed) return;
    es = new EventSource(u);
    es.addEventListener("put", handle(false));
    es.addEventListener("patch", handle(true));
    es.addEventListener("auth_revoked", () => { es.close(); if (!closed) open(true); });
    // cancel = 서버가 읽기 권한 없음으로 끊음. 계정 자체가 무효일 때만 로그아웃, 아니면 이 스트림만 닫음
    es.addEventListener("cancel", async () => { es.close(); closed = true; if (_fbAuth && !(await _fbLoginAlive())) { _fbAuthSave(null); if (fbOnAuthLost) fbOnAuthLost(); } });
    // HTTP 오류(예: 만료 토큰 401)로 닫히면 잠시 뒤 새 토큰으로 재시도
    es.onerror = () => { if (es.readyState === 2 && !closed) { clearTimeout(retry); retry = setTimeout(() => open(true), 5000); } };
  };
  open(false);
  return () => { closed = true; clearTimeout(retry); if (es) es.close(); };
}
