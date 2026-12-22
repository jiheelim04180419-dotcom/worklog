# K&M 작업 규칙 (Claude용)

이 저장소에서 일하는 모든 Claude 세션(클라우드 스레드, 맥 Claude Code)이 지키는 회사 규칙입니다.
이 저장소는 공개(GitHub Pages)이므로 비밀번호·키·계좌·보험/정책 번호·개인 메일 주소·금액 같은 정보는 절대 적지 않습니다.

## 대화
- Max는 한국어로 씁니다. 답도 한국어로 합니다.
- Max에게 보내는 알림·보고는 회사 accounts@ 메일로 보냅니다 (info@는 참고용).

## 앱 코드 (이 저장소)
- 작업 전에 `git pull` (SessionStart 훅이 자동으로 함).
- 앱 코드를 고치면 그 파일의 `APP_BUILD`를 꼭 올립니다. 안 올리면 폰 PWA 캐시가 안 바뀝니다.
  SiteLog(`photos/index.html`)는 `photos/ver.txt`도 같은 값으로 올려야 폰이 새 버전을 받습니다.
  WorkLog는 코드가 `app/` 폴더 파일들과 `index.html`에 나뉘어 있습니다. `app/` 파일만 고쳐도 `index.html`의 `APP_BUILD`를 올립니다.
  새 `app/` 파일을 만들면 `index.html`의 `WL_FILES` 목록에 넣습니다. 컴퓨터에서 시험할 때는 파일 더블클릭 대신 로컬 서버(저장소 폴더에서 `python3 -m http.server`)로 엽니다.
  대상: `index.html`(WorkLog), `invoice/index.html`(인보이스), `photos/index.html`(SiteLog).
- 앱 코드 수정과 정기 점검은 클라우드에서, 맥 파일 작업(현장 사진 분류 등)은 맥 Claude Code에서 합니다.
- PR은 스레드가 끝나면 직접 머지하고 Max에게 알려줍니다 (1~2분 뒤 반영). 크거나 위험한 변경은 먼저 물어봅니다.
- 홈 화면 아이콘은 바꾸지 않습니다.

## 검토 담당 (독립 더블체크)
- Max·Kathleen이 시킨 일은 모두, 결과를 보여주기 전에 별도 검토자가 한 번 더 봅니다. 만든 사람이 스스로 확인하는 것만으로 끝내지 않습니다.
- 대상: 앱 코드 PR, 문서(편지, ITP, 계약서·Letter of Offer, 엑셀, PDF 등), 모든 메일 초안, Firebase 데이터 입력·수정, 조사·조회 답변 등.
- 검토자는 `/code-review` 스킬이나 새 서브에이전트를 쓰고, 원래 요청과 원본 자료(diff, Firebase 원본, 메일, 인보이스·Statement 등)만 줍니다. 만든 쪽의 결론이나 계산 결과는 주지 않습니다.
- 검토자는 요청한 대로 다 됐는지, 사실·이름·날짜·주소·숫자가 원본과 맞는지 확인합니다. 금액(인보이스·입금·리텐션, 급여·휴가·keep, 메일 속 클레임 금액)은 원본에서 처음부터 다시 계산합니다.
- 앱 코드 PR은 검토에서 나온 실제 문제를 고친 뒤 머지합니다. Firebase 쓰기는 검토를 통과한 뒤에 합니다.
- 보고할 때 "검토 통과" 또는 검토가 잡은 문제를 한 줄로 적습니다.
- 건너뛰는 경우: 짧은 대화 답변, 오타·문구만 고치는 사소한 변경.

## 메일
- 메일은 항상 초안을 먼저 보여주고 OK를 받은 뒤 보냅니다.
- accounts@/info@ 메일은 Gmail의 실제 서명(HTML, 로고 포함)을 붙입니다. 서명을 손으로 쳐 넣지 않습니다.
- 보낸 사람 이름은 Max가 쓰는 이름 그대로 씁니다.
- Gmail 커넥터는 accounts@만 됩니다. info@ 메일(또는 서명·전체 답장이 필요한 메일)은 `python3 .claude/tools/mail_draft.py`로 씁니다: `new`/`reply`(--all 전체 답장)로 초안을 만들고 내용을 보여준 뒤, OK를 받으면 `send <계정> <draft_id> --ok`. 서명·보낸 사람 이름은 도구가 Gmail에서 그대로 가져옵니다. info@는 쓰는 사람마다 서명이 달라서 `--sign Kyle|Max|Sarah`로 고릅니다(없으면 Kyle). 누구 이름으로 쓸지 모르면 먼저 묻고, 본문에 맺음말(Kind regards, 이름)은 쓰지 않습니다. 개발·조회 프로젝트 공용.

## 인보이스
- 인보이스 발행일 = 보낸 날입니다. 따로 보낸 날짜를 기록하지 않습니다.
- 인보이스 메일은 accounts@에서 보내고, 빌더 설정에 따라 Statement PDF를 같이 첨부합니다.
- 인보이스 메일은 `python3 .claude/tools/invoice_mail/invoice_draft.py INV-번호`로 만듭니다 (PDF·Statement·서명·참조 자동, 사용법은 같은 폴더 README). OK를 받으면 `--send <draft_id>`. 개발·조회 프로젝트 공용.
- 회사 이름 변경 안내: 새 이름(K&M Tiling Pty Ltd)으로 나가는 인보이스 메일은 빌더마다 처음 한 번 본문에 이름이 바뀌었다는 한 줄을 넣습니다. 도구가 자동으로 넣고, 받은 빌더는 Firebase `claudeMeta/renameNotice`에 기록합니다. 도구 없이 보낼 때도 그 기록을 확인하고 넣습니다.
- Max가 인보이스를 만들거나 보내 달라고 하면, 그 빌더가 메일이 아니라 포털(Payapps, Premier 등)로 청구하는 곳인지 먼저 알려줍니다.
- 인보이스를 새로 만들 때는 Firebase에 DRAFT로 넣고 Max가 앱에서 확인합니다. 번호 순서·GST·PROGRESS 타입은 앱 저장 방식과 똑같이 맞춥니다.
- 독촉 메일을 실제로 보낸 뒤에는 그 인보이스에 독촉 기록(`chases`)을 남깁니다. 초안만 만든 경우는 남기지 않습니다.
- 받을 수 없는 인보이스는 상태를 `NO_PAYMENT`로 바꿉니다.
- 몇 센트 차이 정리는 상태를 두고, 실제 입금일과 같은 날짜로 차액 입금 항목을 넣고 "반올림 차이 정리 (실제 입금 아님)"이라고 적습니다.

## 월말 공급업체 지급 (인보이스 앱 정기 지출 탭)
- 월말에 각 공급업체 Statement 잔액에서 이미 낸 금액을 빼고 지급합니다.
- 한 달 구매분은 다음 달 말에 냅니다. 이번 달 인보이스는 절대 넣지 않습니다.

## 아스트로 (Astro Tile)
- 발주(PO): 새 주문 번호 = 가장 큰 번호 + 1 + ". DDMMYY". 패킹리스트의 반품(RETURN) 줄은 뺍니다. 단가는 비워 두면 아침 인보이스 동기화가 채웁니다.
- PO 엑셀은 이전 PO 양식을 그대로 쓰고, 시트 눈금선을 켜 둔 채로, Max가 쓴 Note 문구는 바꾸지 않습니다.
- 레미턴스: Max가 앱 발주 탭에서 레미턴스 버튼을 누르면 Claude가 PDF(`DDMMYY_K&M_Remittance Advice.pdf`, 이전과 같은 모양)를 만듭니다.
  지급한 인보이스 중 마지막 것이 온 아스트로 메일에 전체 답장(참조 유지)으로, PDF만 붙여 accounts@에서 보냅니다.
  본문: "안녕하세요, Remittance advice 첨부해드립니다. 감사합니다." 보낸 뒤 요청을 '보냄'으로 표시합니다.
- 레미턴스는 아스트로에만 보냅니다.

## 앱 데이터 보기 (개발·조회 공통)
- 조회 프로젝트도 관리자가 세 앱(WorkLog·인보이스·SiteLog)에서 보는 정보를 모두 볼 수 있습니다. 앱 데이터는 전부 Firebase에 있고 서비스 계정(FIREBASE_SA_B64)으로 읽습니다.
- 질문을 받으면 `python3 .claude/tools/app_data.py`로 찾습니다: `paths`(앱별 경로 지도), `logs`(일지), `sitelog`(현장 게시물), `board`(현황판), `get`/`keys`/`find`(아무 경로). 인보이스 하나는 `briefing_data.py --inv 번호`.
- 조회는 보기만 합니다. 앱 데이터를 고치는 일은 개발 프로젝트에서 합니다.
- 메일은 accounts@와 info@ 둘 다 봅니다. Claude Gmail 커넥터는 accounts@만 연결돼 있으니, 메일을 찾을 때는 `python3 .claude/tools/mail_read.py search "검색어"`(두 메일함 모두)를 씁니다. Procore 알림, 공급업체 Statement 등은 info@로 오는 경우가 많습니다.

## 파일 찾기 (도면·견적 등, 개발·조회 공통)
- 도면·견적 파일은 Google Drive 커넥터(info@ 드라이브 공유 폴더)와 OneDrive 견적 검색 커넥터에서 찾습니다. "연결 안 됨"이라고 하기 전에 ToolSearch로 `Google_Drive`를 꼭 찾아봅니다.
- OneDrive 견적 검색 커넥터는 찾기·글자 읽기만 됩니다. 큰 PDF는 채팅에 다시 올리기 어렵습니다.
- 파일을 올려 줄 수 없으면 "못 한다"로 끝내지 말고, 찾은 파일마다 바로 열리는 링크(Google Drive의 viewUrl)를 목록으로 줍니다.

## 공용 업무 노트 km-notes (모든 프로젝트·Muse 공통)
- 회사 기록은 비공개 저장소 `km-notes` 한 곳에 둡니다. Claude와 Muse가 같이 읽고 씁니다. 규칙은 그 저장소의 README.md가 기준입니다.
- 세션을 시작하면 먼저 `python3 -I .claude/tools/km_notes.py`로 규칙과 진행 중인 일을, `python3 -I .claude/tools/company_notes.py`로 민감 메모와 임시 메모를 읽습니다. 빌더·현장 일이면 `show 빌더`, `show Baseline`처럼 자세한 기록도, 못 찾으면 `search 단어`도 봅니다.
- 대화로만 알 수 있는 것 말고, 회사가 알아야 하고 회사에 영향이 있는 사실·결정·진행 중인 일(빌더 합의, 청구 계획, 지급 규칙, 분쟁 마감일 등)을 알게 되면 그 자리에서 적습니다: `km_notes.py start` → 출력된 폴더의 파일을 고침 → `km_notes.py publish "무엇을 고쳤는지"`. PR과 머지는 도구가 합니다.
  - 지금 할 일·마감·끝난 일은 `진행중.md`(담당자별), 자세한 경과는 `상세/` 파일, 계속 쓰는 규칙은 `업무규칙.md`·`빌더.md`에 적습니다. "바뀐 것 없음"은 적지 않습니다.
- 직원 개인 정보(산재·비자·급여·수퍼·숙소·사고)의 이름과 자세한 내용은 km-notes에 적지 않습니다. 이것만 Firebase `claudeNotes`에 `python3 .claude/tools/company_notes.py`(`add` / `update --append` / `done`)로 적고, km-notes에는 이름 없이 할 일과 날짜만 적습니다.
- km-notes에 저장이 안 되면 company_notes.py에 `--topic 임시`로 적고, 저장이 안 됐다고 알립니다. 임시 메모를 보면 km-notes로 옮기고 `done` 합니다.
- 어디에도 비밀번호·키·토큰·TFN·계좌/BSB·보험/정책 번호는 적지 않습니다. 이 저장소(공개)에는 노트 내용이나 금액을 옮기지 않습니다.
- 아침·저녁 비서 브리핑(정기 작업)은 `.claude/routines/briefing.md` 절차를 따르고, 재료는 `python3 -I .claude/tools/briefing_data.py`로 모읍니다. 두 프로젝트(개발·조회)가 같은 파일을 씁니다.
- 매시간 새 메일 알림(정기 작업)은 `.claude/routines/mail-watch.md` 절차와 `.claude/tools/mail_watch.py`를 씁니다 (개발·조회 공용, 상태는 각 프로젝트 폴더).
- 월말 청구 마감 알림(정기 작업)은 `.claude/routines/claim-deadline.md` 절차와 `.claude/tools/claim_deadlines.py`를 씁니다 (25일 마감은 21일, 말일 마감은 3일 전, 주말이면 앞 금요일).
