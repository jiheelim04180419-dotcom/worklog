// WorkLog 공통: 여러 화면이 같이 쓰는 작은 부품 (팝업, 통계 카드, 알림 줄, 빈 화면)

function PayStat({ emoji, label, val, color, logs = [], renderDetail }) {
  const [open, setOpen] = useState(false);
  const hasDetail = logs.length > 0;
  return (
    <div style={{ ...styles.payStatCell, borderLeft: `3px solid ${color}`, cursor: hasDetail ? "pointer" : "default" }}
      onClick={() => hasDetail && setOpen(p => !p)}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
        <span style={{ fontSize: 16 }}>{emoji}</span>
        {hasDetail && <span style={{ fontSize: 10, color: color, opacity: 0.7 }}>{open ? "▲" : "▼"}</span>}
      </div>
      <span style={{ fontSize: 15, fontWeight: 700, color }}>{val}</span>
      <span style={{ fontSize: 11, color: C.sub }}>{label}</span>
      {open && hasDetail && (
        <div style={{ marginTop: 8, borderTop: `1px solid ${color}22`, paddingTop: 6 }}>
          {logs.map((l, i) => (
            <p key={i} style={{ margin: "3px 0", fontSize: 11, color: C.text, lineHeight: 1.4 }}>
              · {renderDetail(l)}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

function EmptyState({ msg }) {
  return <div style={styles.empty}><p style={{ margin:0,color:"#aaa" }}>📭 {msg}</p></div>;
}
// 홈 알림 한 줄 (생일·비자 공통 모양). tone: "r" 빨강 / "a" 주황
function AlertRow({ tone, n, onClick, title, children }) {
  const red = tone === "r";
  return (
    <div onClick={onClick} title={title}
      style={{ display:"flex",alignItems:"center",gap:10,background:"#fff",border:"1px solid "+C.border,borderRadius:12,padding:"10px 12px",marginBottom:8,fontSize:13,color:C.text,cursor:onClick?"pointer":"default" }}>
      <span style={{ minWidth:24,height:24,borderRadius:12,padding:"0 7px",boxSizing:"border-box",display:"inline-flex",alignItems:"center",justifyContent:"center",fontWeight:700,fontSize:12,flexShrink:0,whiteSpace:"nowrap",background:red?"#FBE9E9":"#FBF0DD",color:red?"#B4232C":"#9A5B0C" }}>{n}</span>
      <span style={{ flex:1,minWidth:0 }}>{children}</span>
      {onClick && <span style={{ color:C.sub,fontSize:16,lineHeight:1 }}>›</span>}
    </div>
  );
}
function StatCard({label,value,sub,color,emoji}){return(<div style={{ ...styles.statCard,borderTop:`3px solid ${color}` }}><span style={styles.statEmoji}>{emoji}</span><p style={styles.statValue}>{value}</p><p style={styles.statLabel}>{label}</p><p style={styles.statSub}>{sub}</p></div>);}

// 모달은 body 로 Portal — iOS 에서 스크롤 영역 안 fixed 모달이 하단 탭에 가려지던 문제 (2026-10-25)
function ModalPortal({children}){return ReactDOM.createPortal(children,document.body);}
