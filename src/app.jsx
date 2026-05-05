import { useState, useEffect, useRef, useCallback } from "react";

// ─── Storage ───────────────────────────────────────────────────────────────
const DB = {
  get: async (k) => { try { const r = await window.storage.get(k); return r ? JSON.parse(r.value) : null; } catch { return null; } },
  set: async (k, v) => { try { await window.storage.set(k, JSON.stringify(v)); } catch {} },
};

async function fetchBCVRate() {
  try {
    const r = await fetch("https://ve.dolarapi.com/v1/dolares/oficial");
    const d = await r.json();
    return { rate: parseFloat(d.promedio || d.venta || 0), date: d.fechaActualizacion || new Date().toISOString() };
  } catch { return null; }
}

// ─── Helpers ───────────────────────────────────────────────────────────────
const fmtUSD  = (n) => `$${Number(n||0).toFixed(2)}`;
const fmtBS   = (n, rate) => rate ? `Bs. ${(Number(n||0)*rate).toLocaleString("es-VE",{minimumFractionDigits:2,maximumFractionDigits:2})}` : "—";
const uid     = () => Date.now().toString(36) + Math.random().toString(36).slice(2,6);
const today   = () => new Date().toISOString().split("T")[0];
const pct     = (a,b) => b>0 ? ((a/b)*100).toFixed(1)+"%" : "—";
const mgn     = (price,cost) => price>0 ? (((price-cost)/price)*100).toFixed(1) : "0.0";
const saleCOGS   = (s) => (s.items||[]).reduce((a,i)=>a+(i.costUSD||0)*i.qty,0);
const saleProfit = (s) => (s.total||0) - saleCOGS(s);

const DEF_PARTNERS = ["Socio A","Socio B"];
const P_COLORS     = ["#f59e0b","#06b6d4"];

// ─── CSS ───────────────────────────────────────────────────────────────────
const CSS = `
  @import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500&display=swap');
  *,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
  html,body{background:#070b12;font-family:'Plus Jakarta Sans',sans-serif;color:#dde3ee}
  ::-webkit-scrollbar{width:5px;height:5px}
  ::-webkit-scrollbar-track{background:#0d1220}
  ::-webkit-scrollbar-thumb{background:#1e2a40;border-radius:4px}
  input,select,textarea,button{font-family:inherit;outline:none}
  button{cursor:pointer;border:none}
  table{border-collapse:collapse;width:100%}
  .hvr:hover{background:rgba(255,255,255,.035)!important;transition:background .15s}
  .nav-item{transition:all .15s}
  .nav-item:hover{background:rgba(255,255,255,.05)!important;color:#e2eaf8!important}
  .btn-anim{transition:filter .15s,transform .12s}
  .btn-anim:hover{filter:brightness(1.12);transform:translateY(-1px)}
  .fade{animation:fd .25s ease}
  @keyframes fd{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:translateY(0)}}
  .pulse{animation:pl 2s infinite}
  @keyframes pl{0%,100%{opacity:1}50%{opacity:.5}}
  .modal-bg{position:fixed;inset:0;background:rgba(0,0,0,.7);display:flex;align-items:center;justify-content:center;z-index:1000;padding:20px}
  .modal{background:#0d1220;border:1px solid #1a2338;border-radius:12px;padding:22px;max-width:580px;width:100%;max-height:85vh;overflow-y:auto}
  .pin-btn{transition:all .12s;user-select:none;}
  .pin-btn:hover{background:#2a3550!important;transform:scale(1.04);}
  .pin-btn:active{transform:scale(.96);}
  .pin-shake{animation:shake .35s ease;}
  @keyframes shake{0%,100%{transform:translateX(0)}20%{transform:translateX(-8px)}40%{transform:translateX(8px)}60%{transform:translateX(-5px)}80%{transform:translateX(5px)}}
`;

// ─── Styles ────────────────────────────────────────────────────────────────
const T = {
  sidebar:   {width:210,minWidth:210,background:"#0d1220",borderRight:"1px solid #1a2338",display:"flex",flexDirection:"column",height:"100vh",position:"sticky",top:0,overflowY:"auto",padding:"14px 10px"},
  main:      {flex:1,padding:"26px 28px",overflowY:"auto",minHeight:"100vh"},
  page:      {display:"flex",flexDirection:"column",gap:18},
  card:      {background:"#0d1220",border:"1px solid #1a2338",borderRadius:10,padding:"16px 18px"},
  cardTitle: {fontSize:10,fontWeight:700,textTransform:"uppercase",letterSpacing:".8px",color:"#5a6a85",marginBottom:12},
  label:     {display:"block",fontSize:10,fontWeight:700,textTransform:"uppercase",letterSpacing:".6px",color:"#5a6a85",marginBottom:4},
  input:     {width:"100%",background:"#070b12",border:"1px solid #1a2338",borderRadius:6,padding:"8px 10px",color:"#dde3ee",fontSize:13},
  select:    {width:"100%",background:"#070b12",border:"1px solid #1a2338",borderRadius:6,padding:"8px 10px",color:"#dde3ee",fontSize:13},
  btnPri:    {background:"#2563eb",color:"#fff",borderRadius:7,padding:"9px 18px",fontSize:13,fontWeight:700,display:"inline-flex",alignItems:"center",gap:6},
  btnSec:    {background:"transparent",color:"#7a8ca8",border:"1px solid #1a2338",borderRadius:7,padding:"9px 16px",fontSize:13},
  btnGreen:  {background:"#059669",color:"#fff",borderRadius:7,padding:"10px 20px",fontSize:13,fontWeight:700},
  btnOrange: {background:"rgba(245,158,11,.15)",color:"#f59e0b",border:"1px solid rgba(245,158,11,.25)",borderRadius:7,padding:"8px 14px",fontSize:12,fontWeight:700},
  btnRed:    {background:"rgba(239,68,68,.12)",color:"#ef4444",border:"1px solid rgba(239,68,68,.2)",borderRadius:6,padding:"6px 12px",fontSize:12,fontWeight:600},
  th:        {padding:"8px 12px",fontSize:10,fontWeight:700,textTransform:"uppercase",letterSpacing:".6px",color:"#5a6a85",borderBottom:"1px solid #1a2338",textAlign:"left"},
  td:        {padding:"10px 12px",fontSize:13,color:"#b8c3d8",borderBottom:"1px solid #0d1220"},
  code:      {fontFamily:"'JetBrains Mono',monospace",fontSize:11,background:"#1a2338",padding:"2px 7px",borderRadius:4,color:"#7dd3fc"},
  empty:     {textAlign:"center",color:"#3a4a60",padding:"32px 0",fontSize:13},
  pill:      (c,bg)=>({display:"inline-flex",alignItems:"center",padding:"2px 9px",borderRadius:20,fontSize:11,fontWeight:700,color:c,background:bg,border:`1px solid ${c}33`}),
  kpi:       (a)=>({background:"#0d1220",border:"1px solid #1a2338",borderLeft:`3px solid ${a}`,borderRadius:10,padding:"14px 16px"}),
};

// ─── Shared components ──────────────────────────────────────────────────────
const Ic = ({d,s=16,c="currentColor"}) => (
  <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
    {[].concat(d).map((p,i)=><path key={i} d={p}/>)}
  </svg>
);

function MarginBar({price,cost}) {
  const m = price>0 ? Math.max(0,Math.min(100,((price-cost)/price)*100)) : 0;
  const color = m>=40?"#34d399":m>=20?"#f59e0b":"#ef4444";
  return (
    <div style={{display:"flex",alignItems:"center",gap:6}}>
      <div style={{width:56,height:5,background:"#1a2338",borderRadius:3,overflow:"hidden"}}>
        <div style={{width:`${m}%`,height:"100%",background:color,borderRadius:3}}/>
      </div>
      <span style={{fontSize:11,color,fontWeight:700}}>{m.toFixed(0)}%</span>
    </div>
  );
}

// ─── Period filter bar ──────────────────────────────────────────────────────
function PeriodBar({period,setPeriod}) {
  return (
    <div style={{display:"flex",gap:3,background:"#0d1220",borderRadius:8,padding:4,border:"1px solid #1a2338"}}>
      {[["hoy","Hoy"],["sem","Semana"],["mes","Mes"],["todo","Todo"]].map(([k,l])=>(
        <button key={k} onClick={()=>setPeriod(k)}
          style={{padding:"5px 12px",borderRadius:6,fontSize:11,fontWeight:period===k?700:400,background:period===k?"#1a2338":"transparent",color:period===k?"#e2eaf8":"#3a4a60",border:"none",cursor:"pointer"}}>
          {l}
        </button>
      ))}
    </div>
  );
}

// ─── Period filter fn ───────────────────────────────────────────────────────
function makeFilter(period) {
  const n = new Date();
  return (d) => {
    const dt = new Date(d);
    if (period==="hoy") return dt.toDateString()===n.toDateString();
    if (period==="sem") { const w=new Date(n); w.setDate(n.getDate()-7); return dt>=w; }
    if (period==="mes") return dt.getMonth()===n.getMonth()&&dt.getFullYear()===n.getFullYear();
    return true;
  };
}


// ═══════════════════════════════════════════════════════════════════════════
//  PIN SCREEN
// ═══════════════════════════════════════════════════════════════════════════
function PinScreen({partners,pins,onUnlock}){
  const [selPartner,setSelPartner]=useState(null);
  const [pin,setPin]=useState("");
  const [error,setError]=useState(false);
  const [shake,setShake]=useState(false);
  const [attempts,setAttempts]=useState(0);
  const [locked,setLocked]=useState(false);
  const [lockTimer,setLockTimer]=useState(0);

  // Lock out after 5 wrong attempts for 60 seconds
  useEffect(()=>{
    if(!locked)return;
    setLockTimer(60);
    const iv=setInterval(()=>setLockTimer(t=>{if(t<=1){clearInterval(iv);setLocked(false);setAttempts(0);return 0;}return t-1;}),1000);
    return ()=>clearInterval(iv);
  },[locked]);

  const handleDigit=(d)=>{
    if(locked||pin.length>=4)return;
    const newPin=pin+d;
    setPin(newPin);
    setError(false);
    if(newPin.length===4){
      setTimeout(()=>{
        const correct=pins[selPartner];
        if(newPin===correct||(!correct&&newPin==="1234"&&selPartner===partners[0])||(!correct&&newPin==="5678"&&selPartner===partners[1])){
          onUnlock(selPartner);
        } else {
          setShake(true);setError(true);
          const newAttempts=attempts+1;
          setAttempts(newAttempts);
          if(newAttempts>=5)setLocked(true);
          setTimeout(()=>{setPin("");setShake(false);},500);
        }
      },120);
    }
  };

  const handleDel=()=>{setPin(p=>p.slice(0,-1));setError(false);};

  const DIGITS=[["1","2","3"],["4","5","6"],["7","8","9"],["","0","⌫"]];

  if(!selPartner){
    return(
      <div style={{display:"flex",alignItems:"center",justifyContent:"center",minHeight:"100vh",background:"#070b12"}}>
        <style>{CSS}</style>
        <div style={{textAlign:"center",padding:32}}>
          <div style={{fontSize:36,marginBottom:8}}>👑</div>
          <div style={{fontSize:24,fontWeight:800,color:"#e2eaf8",letterSpacing:"-.5px",marginBottom:4}}>PrincessModa</div>
          <div style={{fontSize:12,color:"#3a4a60",marginBottom:40,textTransform:"uppercase",letterSpacing:".8px"}}>Venezuela</div>
          <div style={{fontSize:13,color:"#5a6a85",marginBottom:20,fontWeight:600}}>¿Quién eres?</div>
          <div style={{display:"flex",gap:16,justifyContent:"center"}}>
            {partners.map((p,i)=>(
              <button key={p} onClick={()=>setSelPartner(p)} className="btn-anim"
                style={{background:`${P_COLORS[i]}18`,border:`2px solid ${P_COLORS[i]}44`,borderRadius:14,padding:"24px 32px",cursor:"pointer",minWidth:140}}>
                <div style={{width:36,height:36,borderRadius:"50%",background:P_COLORS[i],margin:"0 auto 10px",display:"flex",alignItems:"center",justifyContent:"center",fontSize:16,fontWeight:800,color:"#000"}}>
                  {p.charAt(0).toUpperCase()}
                </div>
                <div style={{fontSize:14,fontWeight:700,color:"#e2eaf8"}}>{p}</div>
                <div style={{fontSize:11,color:"#5a6a85",marginTop:4}}>Toca para entrar</div>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  const pIdx=partners.indexOf(selPartner);

  return(
    <div style={{display:"flex",alignItems:"center",justifyContent:"center",minHeight:"100vh",background:"#070b12"}}>
      <style>{CSS}</style>
      <div style={{textAlign:"center",padding:32,maxWidth:320,width:"100%"}}>
        <button onClick={()=>{setSelPartner(null);setPin("");setError(false);setAttempts(0);}}
          style={{background:"none",border:"none",color:"#5a6a85",fontSize:12,cursor:"pointer",marginBottom:24,display:"flex",alignItems:"center",gap:4,margin:"0 auto 24px"}}>
          ← Volver
        </button>
        <div style={{width:52,height:52,borderRadius:"50%",background:P_COLORS[pIdx]||"#8b949e",margin:"0 auto 12px",display:"flex",alignItems:"center",justifyContent:"center",fontSize:22,fontWeight:800,color:"#000"}}>
          {selPartner.charAt(0).toUpperCase()}
        </div>
        <div style={{fontSize:16,fontWeight:700,color:"#e2eaf8",marginBottom:4}}>{selPartner}</div>
        <div style={{fontSize:12,color:"#5a6a85",marginBottom:28}}>Ingresa tu PIN de 4 dígitos</div>

        {/* PIN dots */}
        <div className={shake?"pin-shake":""} style={{display:"flex",gap:12,justifyContent:"center",marginBottom:28}}>
          {[0,1,2,3].map(i=>(
            <div key={i} style={{width:14,height:14,borderRadius:"50%",
              background:i<pin.length?(error?"#ef4444":P_COLORS[pIdx]||"#2563eb"):"#1a2338",
              border:`2px solid ${i<pin.length?(error?"#ef4444":P_COLORS[pIdx]||"#2563eb"):"#2a3550"}`,
              transition:"all .15s"}}>
            </div>
          ))}
        </div>

        {/* Error message */}
        {error&&!locked&&(
          <div style={{fontSize:11,color:"#ef4444",marginBottom:16,fontWeight:600}}>
            PIN incorrecto {attempts>=3?`(${5-attempts} intentos restantes)`:""}
          </div>
        )}
        {locked&&(
          <div style={{fontSize:11,color:"#f59e0b",marginBottom:16,fontWeight:600}}>
            Demasiados intentos — espera {lockTimer}s
          </div>
        )}

        {/* Numpad */}
        <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:10,maxWidth:240,margin:"0 auto"}}>
          {DIGITS.flat().map((d,i)=>(
            d===""?<div key={i}/>:
            <button key={i} className="pin-btn"
              onClick={()=>d==="⌫"?handleDel():handleDigit(d)}
              disabled={locked}
              style={{background:"#0d1220",border:"1px solid #1a2338",borderRadius:10,padding:"16px 0",fontSize:d==="⌫"?18:20,fontWeight:700,color:locked?"#3a4a60":"#e2eaf8",cursor:locked?"not-allowed":"pointer",opacity:locked?.5:1}}>
              {d}
            </button>
          ))}
        </div>

        <div style={{fontSize:10,color:"#2a3550",marginTop:24}}>
          PINs por defecto: Socio 1 = 1234 · Socio 2 = 5678<br/>
          Cámbialos en Configuración
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
//  ROOT
// ═══════════════════════════════════════════════════════════════════════════
export default function PrincessModa() {
  const [tab,      setTab]      = useState("dashboard");
  const [inventory,setInventory]= useState([]);
  const [sales,    setSales]    = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [partners, setPartners] = useState(DEF_PARTNERS);
  const [bcv,      setBcv]      = useState({rate:null,date:null,loading:true,error:false});
  const [ready,    setReady]    = useState(false);
  const [activePartner,setActivePartner] = useState(null); // null = PIN screen showing
  const [pins,     setPins]     = useState({"Socio A":"1234","Socio B":"5678"}); // default PINs

  useEffect(()=>{(async()=>{
    const [inv,sal,exp,prt,pns]=await Promise.all([DB.get("pm_inv"),DB.get("pm_sal"),DB.get("pm_exp"),DB.get("pm_prt"),DB.get("pm_pins")]);
    if(inv)setInventory(inv); if(sal)setSales(sal); if(exp)setExpenses(exp); if(prt)setPartners(prt);
    if(pns)setPins(pns);
    setReady(true);
  })();},[]);

  useEffect(()=>{if(ready)DB.set("pm_inv",inventory);},[inventory,ready]);
  useEffect(()=>{if(ready)DB.set("pm_sal",sales);},[sales,ready]);
  useEffect(()=>{if(ready)DB.set("pm_exp",expenses);},[expenses,ready]);
  useEffect(()=>{if(ready)DB.set("pm_prt",partners);},[partners,ready]);
  useEffect(()=>{if(ready)DB.set("pm_pins",pins);},[pins,ready]);

  useEffect(()=>{(async()=>{
    const cached=await DB.get("pm_bcv");
    if(cached&&cached.date?.startsWith(today())&&cached.rate){setBcv({...cached,loading:false,error:false});return;}
    const res=await fetchBCVRate();
    if(res?.rate>0){await DB.set("pm_bcv",res);setBcv({...res,loading:false,error:false});}
    else if(cached?.rate) setBcv({...cached,loading:false,error:true});
    else setBcv({rate:null,date:null,loading:false,error:true});
  })();},[]);

  const refreshBCV=async()=>{
    setBcv(b=>({...b,loading:true}));
    const res=await fetchBCVRate();
    if(res?.rate>0){await DB.set("pm_bcv",res);setBcv({...res,loading:false,error:false});}
    else setBcv(b=>({...b,loading:false,error:true}));
  };

  const NAV=[
    {key:"dashboard", label:"Dashboard",    icon:"M3 3h7v7H3zm11 0h7v7h-7zM3 14h7v7H3zm11 7l3-3 3 3M17 11v9"},
    {key:"pnl",       label:"P&L / Profit", icon:"M22 12h-4l-3 9L9 3l-3 9H2"},
    {key:"inventory", label:"Inventario",   icon:"M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4"},
    {key:"pricing",   label:"Precios",      icon:"M12 2v20M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6"},
    {key:"sales",     label:"Nueva Venta",  icon:"M6 2L3 6v14a2 2 0 002 2h14a2 2 0 002-2V6l-3-4zM3 6h18M16 10a4 4 0 01-8 0"},
    {key:"expenses",  label:"Gastos",       icon:"M9 14l6-6m-5.5.5h.01m4.99 5h.01M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16l3.5-2 3.5 2 3.5-2 3.5 2z"},
    {key:"history",   label:"Historial",    icon:"M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0"},
    {key:"cierre",    label:"Cierre de Caja",icon:"M9 7h6m0 10v-3m-3 3h.01M9 17h.01M9 12h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V20a2 2 0 01-2 2z"},
    {key:"config",    label:"Configurar",   icon:["M12 15a3 3 0 100-6 3 3 0 000 6z","M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06A1.65 1.65 0 009 4.68a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z"]},
  ];

  const PAGES={dashboard:Dashboard,pnl:PnLPage,inventory:InventoryPage,pricing:PricingPage,sales:SalesPage,expenses:ExpensesPage,history:HistoryPage,cierre:CierrePage,config:ConfigPage};
  const Page = activePartner ? PAGES[tab] : null;
  const props={inventory,setInventory,sales,setSales,expenses,setExpenses,partners,setPartners,bcv,pins,setPins,activePartner,setActivePartner};

  // BCV alert: rate moved >5% since last pricing
  const bcvAlerts = bcv.rate ? inventory.filter(i=>{
    if(!i.pricedAtRate||!i.priceUSD) return false;
    const drift=Math.abs((bcv.rate-i.pricedAtRate)/i.pricedAtRate)*100;
    return drift>5;
  }) : [];

  return(
    <div style={{background:"#070b12",minHeight:"100vh"}}>
      <style>{CSS}</style>
      {!ready&&(
        <div style={{display:"flex",alignItems:"center",justifyContent:"center",height:"100vh",color:"#5a6a85"}}>
          <span className="pulse">Cargando PrincessModa…</span>
        </div>
      )}
      {ready&&!activePartner&&(
        <PinScreen partners={partners} pins={pins} onUnlock={(p)=>setActivePartner(p)}/>
      )}
      {ready&&activePartner&&(
    <div style={{display:"flex",background:"#070b12",minHeight:"100vh"}}>
      <nav style={T.sidebar}>
        <div style={{padding:"8px 8px 18px",borderBottom:"1px solid #1a2338",marginBottom:10}}>
          <div style={{fontSize:18,fontWeight:800,color:"#e2eaf8",letterSpacing:"-.5px"}}>👑 PrincessModa</div>
          <div style={{fontSize:10,color:"#3a4a60",marginTop:2,textTransform:"uppercase",letterSpacing:".8px"}}>Venezuela</div>
        </div>

        {/* BCV chip */}
        <div style={{background:"#070b12",border:"1px solid #1a2338",borderRadius:7,padding:"8px 10px",marginBottom:bcvAlerts.length?6:10}}>
          <div style={{fontSize:9,color:"#3a4a60",textTransform:"uppercase",letterSpacing:".8px",marginBottom:4}}>Tasa BCV Oficial</div>
          {bcv.loading?<div style={{fontSize:12,color:"#5a6a85"}} className="pulse">Consultando…</div>
            :bcv.rate?<><div style={{fontSize:14,fontWeight:700,color:"#34d399"}}>Bs. {bcv.rate.toLocaleString("es-VE",{minimumFractionDigits:2,maximumFractionDigits:2})} / $1</div>
              <div style={{fontSize:9,color:"#3a4a60",marginTop:2}}>{bcv.date?new Date(bcv.date).toLocaleDateString("es-VE"):""}{bcv.error?" · (caché)":""}</div></>
            :<div style={{fontSize:11,color:"#ef4444"}}>Sin conexión</div>}
          <button onClick={refreshBCV} style={{marginTop:5,fontSize:10,color:"#2563eb",background:"none",border:"none",cursor:"pointer",padding:0}}>↻ Actualizar</button>
        </div>

        {/* BCV alert badge */}
        {bcvAlerts.length>0&&(
          <div onClick={()=>setTab("pricing")} style={{background:"rgba(245,158,11,.08)",border:"1px solid rgba(245,158,11,.25)",borderRadius:7,padding:"7px 10px",marginBottom:8,cursor:"pointer"}}>
            <div style={{fontSize:10,color:"#f59e0b",fontWeight:700}}>⚡ {bcvAlerts.length} precio{bcvAlerts.length>1?"s":""}  desactualizado{bcvAlerts.length>1?"s":""}</div>
            <div style={{fontSize:9,color:"#3a4a60",marginTop:2}}>Tasa BCV cambió &gt;5% → ir a Precios</div>
          </div>
        )}

        {NAV.map(n=>(
          <button key={n.key} className="nav-item" onClick={()=>setTab(n.key)}
            style={{display:"flex",alignItems:"center",gap:8,padding:"9px 10px",borderRadius:7,width:"100%",textAlign:"left",fontSize:12,fontWeight:tab===n.key?700:400,background:tab===n.key?"rgba(37,99,235,.15)":"transparent",color:tab===n.key?"#60a5fa":"#5a6a85",border:tab===n.key?"1px solid rgba(37,99,235,.2)":"1px solid transparent"}}>
            <Ic d={n.icon} s={14}/>{n.label}
            {n.key==="pricing"&&bcvAlerts.length>0&&<span style={{marginLeft:"auto",background:"#f59e0b",color:"#000",borderRadius:10,fontSize:9,fontWeight:800,padding:"1px 6px"}}>{bcvAlerts.length}</span>}
          </button>
        ))}

        <div style={{marginTop:"auto",borderTop:"1px solid #1a2338",paddingTop:12}}>
          {/* Active partner chip */}
          <div style={{background:"rgba(37,99,235,.08)",border:"1px solid rgba(37,99,235,.2)",borderRadius:8,padding:"8px 10px",marginBottom:8}}>
            <div style={{fontSize:9,color:"#3a4a60",textTransform:"uppercase",letterSpacing:".6px",marginBottom:4}}>Sesión activa</div>
            <div style={{display:"flex",alignItems:"center",gap:6}}>
              <div style={{width:8,height:8,borderRadius:"50%",background:P_COLORS[partners.indexOf(activePartner)]||"#8b949e",flexShrink:0}}/>
              <span style={{fontSize:12,fontWeight:700,color:"#60a5fa",flex:1}}>{activePartner}</span>
            </div>
          </div>
          <button onClick={()=>{setActivePartner(null);setTab("dashboard");}}
            style={{width:"100%",background:"rgba(239,68,68,.08)",border:"1px solid rgba(239,68,68,.15)",borderRadius:7,padding:"7px 10px",fontSize:11,fontWeight:600,color:"#f87171",cursor:"pointer",display:"flex",alignItems:"center",gap:6,justifyContent:"center"}}>
            🔒 Cerrar Sesión
          </button>
        </div>
      </nav>
      <main style={T.main}><Page {...props}/></main>
    </div>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
//  DASHBOARD
// ═══════════════════════════════════════════════════════════════════════════
function Dashboard({inventory,sales,expenses,partners,bcv}){
  const [period,setPeriod]=useState("hoy");
  const filter=makeFilter(period);
  const fSales=sales.filter(s=>filter(s.date));
  const fExp=expenses.filter(e=>filter(e.date));
  const rev=fSales.reduce((a,s)=>a+(s.total||0),0);
  const cogs=fSales.reduce((a,s)=>a+saleCOGS(s),0);
  const grossP=rev-cogs;
  const opExp=fExp.reduce((a,e)=>a+(e.amount||0),0);
  const netP=grossP-opExp;
  const rate=bcv.rate;
  const recent=[...sales].sort((a,b)=>new Date(b.date)-new Date(a.date)).slice(0,6);
  const totalDisc=fSales.reduce((a,s)=>a+(s.discountAmt||0),0);

  return(
    <div style={T.page} className="fade">
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",flexWrap:"wrap",gap:10}}>
        <div>
          <h1 style={{fontSize:22,fontWeight:800,color:"#e2eaf8",letterSpacing:"-.4px"}}>Dashboard</h1>
          <p style={{fontSize:12,color:"#3a4a60",marginTop:2}}>{new Date().toLocaleDateString("es-VE",{weekday:"long",year:"numeric",month:"long",day:"numeric"})}</p>
        </div>
        <PeriodBar period={period} setPeriod={setPeriod}/>
      </div>

      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(155px,1fr))",gap:12}}>
        {[
          {label:"Ventas",         value:fmtUSD(rev),    sub:fmtBS(rev,rate),            accent:"#3b82f6"},
          {label:"Costo Mercancía",value:fmtUSD(cogs),   sub:`${fSales.length} ventas`,  accent:"#a78bfa"},
          {label:"Ganancia Bruta", value:fmtUSD(grossP), sub:`Margen: ${pct(grossP,rev)}`,accent:"#34d399"},
          {label:"Gastos Oper.",   value:fmtUSD(opExp),  sub:fmtBS(opExp,rate),          accent:"#f59e0b"},
          {label:"Ganancia Neta",  value:fmtUSD(netP),   sub:fmtBS(netP,rate),           accent:netP>=0?"#10b981":"#ef4444"},
          {label:"Descuentos",     value:fmtUSD(totalDisc),sub:`${fSales.filter(s=>s.discountAmt>0).length} ventas`,accent:"#f87171"},
        ].map((k,i)=>(
          <div key={i} style={T.kpi(k.accent)}>
            <div style={T.cardTitle}>{k.label}</div>
            <div style={{fontSize:18,fontWeight:800,color:k.accent,letterSpacing:"-.5px",lineHeight:1}}>{k.value}</div>
            <div style={{fontSize:11,color:"#3a4a60",marginTop:5}}>{k.sub}</div>
          </div>
        ))}
      </div>

      <div style={T.card}>
          <div style={T.cardTitle}>Desglose por Socio</div>
          {partners.map((p,i)=>{
            const ps=fSales.filter(s=>s.partner===p);
            const pt=ps.reduce((a,s)=>a+(s.total||0),0);
            const pp=ps.reduce((a,s)=>a+saleProfit(s),0);
            return(
              <div key={p} style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"9px 0",borderBottom:"1px solid #0d1220"}}>
                <div style={{display:"flex",alignItems:"center",gap:8}}>
                  <div style={{width:8,height:8,borderRadius:"50%",background:P_COLORS[i]||"#8b949e"}}/>
                  <span style={{fontSize:13,color:"#b8c3d8",fontWeight:500}}>{p}</span>
                </div>
                <div style={{textAlign:"right"}}>
                  <div style={{color:P_COLORS[i],fontWeight:700,fontSize:14}}>{fmtUSD(pt)}</div>
                  <div style={{fontSize:10,color:"#7dd3fc"}}>{fmtBS(pt,rate)}</div>
                  <div style={{fontSize:10,color:"#3a4a60",marginTop:2}}>Profit: <span style={{color:"#34d399"}}>{fmtUSD(pp)}</span> <span style={{color:"#34d399",opacity:.7}}>({fmtBS(pp,rate)})</span> · {ps.length} ventas</div>
                </div>
              </div>
            );
          })}
        </div>

      <div style={T.card}>
        <div style={T.cardTitle}>Ventas Recientes</div>
        {recent.length===0?<div style={T.empty}>Aún no hay ventas</div>:(
          <div style={{overflowX:"auto"}}>
            <table>
              <thead><tr>{["Fecha","Artículos","Pago","Venta","Bs.","Descuento","COGS","Profit","Margen","Socio"].map(h=><th key={h} style={T.th}>{h}</th>)}</tr></thead>
              <tbody>
                {recent.map(s=>{const c=saleCOGS(s),pr=saleProfit(s);return(
                  <tr key={s.id} className="hvr">
                    <td style={T.td}>{new Date(s.date).toLocaleDateString("es-VE")}</td>
                    <td style={T.td}>{s.items?.map(i=>`${i.name} ×${i.qty}`).join(", ")}</td>
                    <td style={T.td}>{s.payMethod?<span style={{background:"rgba(59,130,246,.1)",color:"#60a5fa",border:"1px solid rgba(59,130,246,.2)",borderRadius:6,padding:"2px 6px",fontSize:10,fontWeight:600}}>{s.payMethod}</span>:"—"}</td>
                    <td style={{...T.td,color:"#3b82f6",fontWeight:700}}>{fmtUSD(s.total)}</td>
                    <td style={{...T.td,color:"#7dd3fc",fontSize:11}}>{fmtBS(s.total,s.bcvRate||rate)}</td>
                    <td style={T.td}>{s.discountAmt>0?<span style={T.pill("#f87171","rgba(248,113,113,.1)")}>-{fmtUSD(s.discountAmt)}</span>:"—"}</td>
                    <td style={{...T.td,color:"#a78bfa"}}>{fmtUSD(c)}</td>
                    <td style={{...T.td,color:pr>=0?"#34d399":"#ef4444",fontWeight:700}}>{fmtUSD(pr)}<div style={{fontSize:9,color:"#34d399",opacity:.7}}>{fmtBS(pr,s.bcvRate||rate)}</div></td>
                    <td style={T.td}><MarginBar price={s.total} cost={c}/></td>
                    <td style={T.td}><span style={{color:P_COLORS[partners.indexOf(s.partner)]||"#8b949e",fontWeight:600}}>{s.partner}</span></td>
                  </tr>
                );})}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
//  P&L PAGE
// ═══════════════════════════════════════════════════════════════════════════
function PnLPage({inventory,sales,expenses,partners,bcv}){
  const [period,setPeriod]=useState("mes");
  const filter=makeFilter(period);
  const fSales=sales.filter(s=>filter(s.date));
  const fExp=expenses.filter(e=>filter(e.date));
  const rate=bcv.rate;
  const rev=fSales.reduce((a,s)=>a+(s.total||0),0);
  const cogs=fSales.reduce((a,s)=>a+saleCOGS(s),0);
  const grossP=rev-cogs;
  const grossM=rev>0?((grossP/rev)*100).toFixed(1):0;
  const totalDisc=fSales.reduce((a,s)=>a+(s.discountAmt||0),0);
  const expByCat=fExp.reduce((acc,e)=>{acc[e.category]=(acc[e.category]||0)+e.amount;return acc;},{});
  const opExp=fExp.reduce((a,e)=>a+e.amount,0);
  const netP=grossP-opExp;
  const netM=rev>0?((netP/rev)*100).toFixed(1):0;

  const productProfit={};
  fSales.forEach(s=>(s.items||[]).forEach(i=>{
    if(!productProfit[i.name])productProfit[i.name]={rev:0,cogs:0,qty:0};
    productProfit[i.name].rev+=(i.priceUSD||0)*i.qty;
    productProfit[i.name].cogs+=(i.costUSD||0)*i.qty;
    productProfit[i.name].qty+=i.qty;
  }));
  const topProducts=Object.entries(productProfit)
    .map(([name,d])=>({name,...d,profit:d.rev-d.cogs}))
    .sort((a,b)=>b.profit-a.profit).slice(0,8);

  const invCost=inventory.reduce((a,i)=>a+(i.costUSD||0)*i.qty,0);
  const invRetail=inventory.reduce((a,i)=>a+(i.priceUSD||0)*i.qty,0);

  const Row=({label,value,sub,bold,indent,color,border})=>(
    <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"8px 0",borderBottom:border?"1px solid #1a2338":"1px solid #070b12",paddingLeft:indent?16:0}}>
      <span style={{fontSize:13,color:bold?"#dde3ee":"#8b9ab0",fontWeight:bold?700:400}}>{label}</span>
      <div style={{textAlign:"right"}}>
        <span style={{fontSize:13,color:color||"#dde3ee",fontWeight:bold?700:400}}>{fmtUSD(value)}</span>
        {sub&&<div style={{fontSize:10,color:"#3a4a60"}}>{sub}</div>}
      </div>
    </div>
  );

  return(
    <div style={T.page} className="fade">
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",flexWrap:"wrap",gap:10}}>
        <div>
          <h1 style={{fontSize:22,fontWeight:800,color:"#e2eaf8"}}>Estado de Resultados (P&amp;L)</h1>
          <p style={{fontSize:12,color:"#3a4a60",marginTop:2}}>Ingresos · COGS · Gastos · Ganancia Real</p>
        </div>
        <PeriodBar period={period} setPeriod={setPeriod}/>
      </div>

      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:14}}>
        <div style={T.card}>
          <div style={T.cardTitle}>Estado de Resultados</div>
          <Row label="(+) Ingresos por Ventas" value={rev} sub={fmtBS(rev,rate)} bold color="#3b82f6" border/>
          {totalDisc>0&&<Row label="  (incl. descuentos otorgados)" value={-totalDisc} sub={`${fSales.filter(s=>s.discountAmt>0).length} ventas`} color="#f87171" indent/>}
          <Row label="(−) Costo Mercancía Vendida" value={cogs} sub={fmtBS(cogs,rate)} color="#a78bfa" indent/>
          <Row label="= GANANCIA BRUTA" value={grossP} sub={`Margen bruto: ${grossM}%`} bold color={grossP>=0?"#34d399":"#ef4444"} border/>
          <div style={{padding:"6px 0",fontSize:10,color:"#5a6a85",textTransform:"uppercase",letterSpacing:".6px",marginTop:4}}>Gastos Operativos</div>
          {Object.entries(expByCat).map(([cat,amt])=><Row key={cat} label={cat} value={amt} sub={fmtBS(amt,rate)} indent color="#f59e0b"/>)}
          {Object.keys(expByCat).length===0&&<div style={{fontSize:12,color:"#3a4a60",padding:"6px 0 6px 16px"}}>Sin gastos registrados</div>}
          <Row label="Total Gastos Operativos" value={opExp} sub={fmtBS(opExp,rate)} bold color="#f59e0b" border/>
          <div style={{paddingTop:10}}><Row label="= GANANCIA NETA" value={netP} sub={`Margen neto: ${netM}% · ${fmtBS(netP,rate)}`} bold color={netP>=0?"#10b981":"#ef4444"}/></div>
        </div>

        <div style={{display:"flex",flexDirection:"column",gap:14}}>
          <div style={T.card}>
            <div style={T.cardTitle}>Ganancia por Socio</div>
            {partners.map((p,i)=>{
              const ps=fSales.filter(s=>s.partner===p);
              const pr=ps.reduce((a,s)=>a+saleProfit(s),0);
              const rv=ps.reduce((a,s)=>a+(s.total||0),0);
              const mg=rv>0?((pr/rv)*100).toFixed(1):0;
              const share=netP>0?Math.min(100,(pr/netP)*100):0;
              return(
                <div key={p} style={{padding:"10px 0",borderBottom:"1px solid #0d1220"}}>
                  <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
                    <div style={{display:"flex",alignItems:"center",gap:8}}><div style={{width:8,height:8,borderRadius:"50%",background:P_COLORS[i]}}/><span style={{fontWeight:600,color:"#b8c3d8",fontSize:13}}>{p}</span></div>
                    <div style={{textAlign:"right"}}>
                      <span style={{fontWeight:800,color:P_COLORS[i],fontSize:15}}>{fmtUSD(pr)}</span>
                      <div style={{fontSize:10,color:"#7dd3fc"}}>{fmtBS(pr,rate)}</div>
                    </div>
                  </div>
                  <div style={{fontSize:10,color:"#3a4a60",marginTop:4,display:"flex",gap:12,paddingLeft:16}}><span>Margen: {mg}%</span><span>Ventas: {fmtUSD(rv)} <span style={{color:"#7dd3fc"}}>({fmtBS(rv,rate)})</span></span></div>
                  <div style={{marginTop:6,paddingLeft:16}}>
                    <div style={{width:"100%",height:4,background:"#1a2338",borderRadius:2,overflow:"hidden"}}>
                      <div style={{width:`${share}%`,height:"100%",background:P_COLORS[i],borderRadius:2}}/>
                    </div>
                    <div style={{fontSize:9,color:"#3a4a60",marginTop:2}}>{share.toFixed(0)}% del profit</div>
                  </div>
                </div>
              );
            })}
          </div>
          <div style={T.card}>
            <div style={T.cardTitle}>Valor del Inventario</div>
            {[
              {label:"Capital invertido (costo)",value:invCost,   color:"#a78bfa",sub:fmtBS(invCost,rate)},
              {label:"Valor a precio de venta",  value:invRetail, color:"#3b82f6",sub:fmtBS(invRetail,rate)},
              {label:"Ganancia potencial",        value:invRetail-invCost,color:"#34d399",sub:`Margen: ${mgn(invRetail,invCost)}%`},
            ].map((r,i)=>(
              <div key={i} style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"8px 0",borderBottom:"1px solid #0d1220"}}>
                <span style={{fontSize:12,color:"#8b9ab0"}}>{r.label}</span>
                <div style={{textAlign:"right"}}><div style={{fontWeight:700,color:r.color,fontSize:14}}>{fmtUSD(r.value)}</div><div style={{fontSize:10,color:"#3a4a60"}}>{r.sub}</div></div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div style={T.card}>
        <div style={T.cardTitle}>Productos más Rentables</div>
        {topProducts.length===0?<div style={T.empty}>No hay datos de ventas aún</div>:(
          <div style={{overflowX:"auto"}}>
            <table>
              <thead><tr>{["#","Producto","Uds.","Ingresos","Ingresos Bs.","COGS","Ganancia","Ganancia Bs.","Margen"].map(h=><th key={h} style={T.th}>{h}</th>)}</tr></thead>
              <tbody>
                {topProducts.map((p,i)=>(
                  <tr key={p.name} className="hvr">
                    <td style={{...T.td,color:"#3a4a60",fontWeight:700}}>#{i+1}</td>
                    <td style={{...T.td,color:"#dde3ee",fontWeight:600}}>{p.name}</td>
                    <td style={T.td}>{p.qty}</td>
                    <td style={{...T.td,color:"#3b82f6",fontWeight:700}}>{fmtUSD(p.rev)}</td>
                    <td style={{...T.td,color:"#7dd3fc",fontSize:11}}>{fmtBS(p.rev,rate)}</td>
                    <td style={{...T.td,color:"#a78bfa"}}>{fmtUSD(p.cogs)}</td>
                    <td style={{...T.td,color:p.profit>=0?"#34d399":"#ef4444",fontWeight:700}}>{fmtUSD(p.profit)}</td>
                    <td style={{...T.td,color:"#34d399",fontSize:11}}>{fmtBS(p.profit,rate)}</td>
                    <td style={T.td}><MarginBar price={p.rev} cost={p.cogs}/></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
//  PRICING PAGE  — price history · bulk adjust · reprice-from-cost · BCV alerts
// ═══════════════════════════════════════════════════════════════════════════
function PricingPage({inventory,setInventory,bcv}){
  const rate=bcv.rate;
  const [subTab,setSubTab]=useState("history");
  // Bulk reprice state
  const [bulkCat,setBulkCat]=useState("all");
  const [bulkMode,setBulkMode]=useState("pct"); // pct | fixed
  const [bulkVal,setBulkVal]=useState("");
  const [bulkTarget,setBulkTarget]=useState("price"); // price | cost
  const [bulkNote,setBulkNote]=useState("");
  const [bulkSel,setBulkSel]=useState({}); // {id:true}
  // Reprice from cost
  const [rfcItem,setRfcItem]=useState("");
  const [rfcNewCost,setRfcNewCost]=useState("");
  const [rfcMargin,setRfcMargin]=useState("");
  const [rfcNote,setRfcNote]=useState("");

  const cats=["all",...new Set(inventory.map(i=>i.category).filter(Boolean))];
  const bcvAlerts=rate?inventory.filter(i=>{
    if(!i.pricedAtRate||!i.priceUSD)return false;
    return Math.abs((rate-i.pricedAtRate)/i.pricedAtRate)*100>5;
  }):[];

  // All price history entries across inventory, newest first
  const allHistory=inventory.flatMap(i=>(i.priceHistory||[]).map(h=>({...h,itemName:i.name,itemId:i.id})))
    .sort((a,b)=>new Date(b.date)-new Date(a.date));

  // Apply bulk reprice
  const applyBulk=()=>{
    if(!bulkVal)return;
    const delta=parseFloat(bulkVal);
    const affected=inventory.filter(i=>(bulkCat==="all"||i.category===bulkCat)&&bulkSel[i.id]!==false);
    if(!affected.length)return alert("Selecciona al menos un artículo");
    setInventory(prev=>prev.map(item=>{
      if((bulkCat!=="all"&&item.category!==bulkCat)||bulkSel[item.id]===false) return item;
      const oldPrice=item.priceUSD||0, oldCost=item.costUSD||0;
      let newPrice=oldPrice, newCost=oldCost;
      if(bulkTarget==="price"||bulkTarget==="both"){
        newPrice=bulkMode==="pct"?+(oldPrice*(1+delta/100)).toFixed(2):+(oldPrice+delta).toFixed(2);
      }
      if(bulkTarget==="cost"||bulkTarget==="both"){
        newCost=bulkMode==="pct"?+(oldCost*(1+delta/100)).toFixed(2):+(oldCost+delta).toFixed(2);
      }
      const histEntry={date:new Date().toISOString(),oldPrice,newPrice,oldCost,newCost,note:bulkNote||`Ajuste masivo ${bulkMode==="pct"?"+"+delta+"%":"+$"+delta}`,bcvRate:rate};
      return{...item,priceUSD:newPrice,costUSD:newCost,pricedAtRate:rate,priceHistory:[histEntry,...(item.priceHistory||[])]};
    }));
    setBulkVal("");setBulkNote("");
    alert(`✓ Precios actualizados en ${affected.length} artículos`);
  };

  // Reprice from cost
  const applyRFC=()=>{
    if(!rfcItem||!rfcNewCost||!rfcMargin)return alert("Completa todos los campos");
    const newCostV=parseFloat(rfcNewCost), mgnV=parseFloat(rfcMargin);
    if(mgnV>=100)return alert("Margen debe ser menor al 100%");
    const newPrice=+(newCostV/(1-mgnV/100)).toFixed(2);
    setInventory(prev=>prev.map(item=>{
      if(item.id!==rfcItem)return item;
      const histEntry={date:new Date().toISOString(),oldPrice:item.priceUSD,newPrice,oldCost:item.costUSD,newCost:newCostV,note:rfcNote||`Repricing desde costo (margen ${mgnV}%)`,bcvRate:rate};
      return{...item,priceUSD:newPrice,costUSD:newCostV,pricedAtRate:rate,priceHistory:[histEntry,...(item.priceHistory||[])]};
    }));
    setRfcNewCost("");setRfcMargin("");setRfcNote("");
    alert(`✓ Precio calculado: ${fmtUSD(newPrice)}`);
  };

  const TABS=[["history","Historial de Precios"],["bulk","Ajuste Masivo"],["rfc","Repricing desde Costo"],["alerts","Alertas BCV"]];
  const filtBulk=inventory.filter(i=>bulkCat==="all"||i.category===bulkCat);

  return(
    <div style={T.page} className="fade">
      <div>
        <h1 style={{fontSize:22,fontWeight:800,color:"#e2eaf8"}}>Gestión de Precios</h1>
        <p style={{fontSize:12,color:"#3a4a60",marginTop:2}}>Historial · Ajuste masivo · Repricing · Alertas de inflación</p>
      </div>

      <div style={{display:"flex",gap:4,background:"#0d1220",borderRadius:8,padding:4,border:"1px solid #1a2338",width:"fit-content",flexWrap:"wrap"}}>
        {TABS.map(([k,l])=>(
          <button key={k} onClick={()=>setSubTab(k)}
            style={{padding:"6px 14px",borderRadius:6,fontSize:12,fontWeight:subTab===k?700:400,background:subTab===k?"#1a2338":"transparent",color:subTab===k?"#e2eaf8":"#3a4a60",border:"none",cursor:"pointer",display:"flex",alignItems:"center",gap:5}}>
            {l}
            {k==="alerts"&&bcvAlerts.length>0&&<span style={{background:"#f59e0b",color:"#000",borderRadius:10,fontSize:9,fontWeight:800,padding:"1px 5px"}}>{bcvAlerts.length}</span>}
          </button>
        ))}
      </div>

      {/* ── HISTORY ── */}
      {subTab==="history"&&(
        <div style={T.card}>
          <div style={T.cardTitle}>Historial Completo de Cambios de Precio</div>
          {allHistory.length===0?<div style={T.empty}>Aún no hay cambios de precio registrados.<br/>Los cambios se guardan automáticamente al usar Ajuste Masivo o Repricing.</div>:(
            <div style={{overflowX:"auto"}}>
              <table>
                <thead><tr>{["Fecha","Producto","Precio Anterior","Precio Nuevo","Costo Anterior","Costo Nuevo","Tasa BCV","Nota"].map(h=><th key={h} style={T.th}>{h}</th>)}</tr></thead>
                <tbody>
                  {allHistory.map((h,i)=>{
                    const priceUp=h.newPrice>h.oldPrice, costUp=h.newCost>h.oldCost;
                    return(
                      <tr key={i} className="hvr">
                        <td style={T.td}>{new Date(h.date).toLocaleDateString("es-VE")}</td>
                        <td style={{...T.td,fontWeight:600,color:"#dde3ee"}}>{h.itemName}</td>
                        <td style={{...T.td,color:"#8b9ab0",textDecoration:"line-through"}}>{fmtUSD(h.oldPrice)}</td>
                        <td style={{...T.td,color:priceUp?"#34d399":"#f87171",fontWeight:700}}>{fmtUSD(h.newPrice)} {priceUp?"↑":"↓"}</td>
                        <td style={{...T.td,color:"#8b9ab0",textDecoration:"line-through"}}>{fmtUSD(h.oldCost)}</td>
                        <td style={{...T.td,color:costUp?"#f59e0b":"#34d399",fontWeight:700}}>{fmtUSD(h.newCost)} {costUp?"↑":"↓"}</td>
                        <td style={{...T.td,fontSize:11,color:"#3a4a60"}}>{h.bcvRate?`Bs.${h.bcvRate.toFixed(0)}`:"—"}</td>
                        <td style={{...T.td,color:"#5a6a85",fontStyle:"italic"}}>{h.note||"—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ── BULK ── */}
      {subTab==="bulk"&&(
        <div style={{display:"flex",flexDirection:"column",gap:14}}>
          <div style={T.card}>
            <div style={T.cardTitle}>Ajuste Masivo de Precios</div>
            <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(170px,1fr))",gap:12,marginBottom:14}}>
              <div>
                <label style={T.label}>Categoría</label>
                <select style={T.select} value={bulkCat} onChange={e=>{setBulkCat(e.target.value);setBulkSel({});}}>
                  {cats.map(c=><option key={c} value={c}>{c==="all"?"Todas las categorías":c}</option>)}
                </select>
              </div>
              <div>
                <label style={T.label}>Aplicar a</label>
                <select style={T.select} value={bulkTarget} onChange={e=>setBulkTarget(e.target.value)}>
                  <option value="price">Precio de venta</option>
                  <option value="cost">Precio de costo</option>
                  <option value="both">Ambos</option>
                </select>
              </div>
              <div>
                <label style={T.label}>Tipo de ajuste</label>
                <select style={T.select} value={bulkMode} onChange={e=>setBulkMode(e.target.value)}>
                  <option value="pct">Porcentaje (%)</option>
                  <option value="fixed">Monto fijo ($)</option>
                </select>
              </div>
              <div>
                <label style={T.label}>{bulkMode==="pct"?"% de aumento (ej: 15)":"$ de aumento (ej: 0.50)"}</label>
                <input style={T.input} type="number" value={bulkVal} onChange={e=>setBulkVal(e.target.value)} placeholder={bulkMode==="pct"?"15":"0.50"}/>
                {bulkVal&&bulkMode==="pct"&&<div style={{fontSize:10,color:"#3a4a60",marginTop:3}}>+{bulkVal}% sobre precios actuales</div>}
              </div>
              <div>
                <label style={T.label}>Razón del cambio</label>
                <input style={T.input} value={bulkNote} onChange={e=>setBulkNote(e.target.value)} placeholder="ej. Inflación BCV, proveedor subió…"/>
              </div>
            </div>

            {/* Item checklist */}
            <div style={{marginBottom:14}}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:8}}>
                   <div style={{...T.cardTitle,margin:0,fontSize:11,color:"#5a6a85",textTransform:"uppercase",letterSpacing:".6px"}}>Artículos a afectar ({filtBulk.length})</div>
                <div style={{display:"flex",gap:6}}>
                  <button style={{...T.btnSec,padding:"4px 10px",fontSize:11}} onClick={()=>{const s={};filtBulk.forEach(i=>s[i.id]=true);setBulkSel(s);}}>Seleccionar todos</button>
                  <button style={{...T.btnSec,padding:"4px 10px",fontSize:11}} onClick={()=>setBulkSel({})}>Deseleccionar</button>
                </div>
              </div>
              <div style={{maxHeight:260,overflowY:"auto",display:"flex",flexDirection:"column",gap:4}}>
                {filtBulk.map(item=>{
                  const sel=bulkSel[item.id]!==false;
                  const newP=bulkVal?+(bulkMode==="pct"?item.priceUSD*(1+parseFloat(bulkVal)/100):item.priceUSD+parseFloat(bulkVal)).toFixed(2):null;
                  return(
                    <div key={item.id} onClick={()=>setBulkSel(p=>({...p,[item.id]:!sel}))}
                      style={{display:"flex",alignItems:"center",gap:10,padding:"8px 10px",background:sel?"rgba(37,99,235,.08)":"#070b12",borderRadius:6,border:`1px solid ${sel?"rgba(37,99,235,.2)":"#1a2338"}`,cursor:"pointer"}}>
                      <div style={{width:14,height:14,borderRadius:3,background:sel?"#2563eb":"transparent",border:`1px solid ${sel?"#2563eb":"#30405a"}`,display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>
                        {sel&&<span style={{color:"#fff",fontSize:10,lineHeight:1}}>✓</span>}
                      </div>
                      <span style={{flex:1,fontSize:13,color:"#dde3ee",fontWeight:500}}>{item.name}</span>
                      <span style={{fontSize:12,color:"#3b82f6"}}>{fmtUSD(item.priceUSD)}</span>
                      {newP&&sel&&<><span style={{fontSize:11,color:"#3a4a60"}}>→</span><span style={{fontSize:12,color:"#34d399",fontWeight:700}}>{fmtUSD(newP)}</span></>}
                    </div>
                  );
                })}
              </div>
            </div>
            <button style={T.btnPri} className="btn-anim" onClick={applyBulk}>Aplicar Ajuste Masivo</button>
          </div>
        </div>
      )}

      {/* ── RFC ── */}
      {subTab==="rfc"&&(
        <div style={T.card}>
          <div style={T.cardTitle}>Repricing desde Costo</div>
          <p style={{fontSize:12,color:"#5a6a85",marginBottom:16,lineHeight:1.6}}>
            Ingresa el nuevo costo del producto (lo que pagaste al proveedor) y el margen de ganancia que quieres, y el sistema calcula automáticamente el precio de venta correcto.
          </p>
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(180px,1fr))",gap:12}}>
            <div>
              <label style={T.label}>Producto</label>
              <select style={T.select} value={rfcItem} onChange={e=>setRfcItem(e.target.value)}>
                <option value="">Seleccionar…</option>
                {inventory.map(i=><option key={i.id} value={i.id}>{i.name} (actual: {fmtUSD(i.priceUSD)})</option>)}
              </select>
            </div>
            <div>
              <label style={T.label}>Nuevo Costo (USD)</label>
              <input style={T.input} type="number" value={rfcNewCost} onChange={e=>setRfcNewCost(e.target.value)} placeholder="ej. 3.50"/>
              {rfcNewCost&&rate&&<div style={{fontSize:10,color:"#3a4a60",marginTop:2}}>{fmtBS(rfcNewCost,rate)}</div>}
            </div>
            <div>
              <label style={T.label}>Margen deseado (%)</label>
              <input style={T.input} type="number" value={rfcMargin} onChange={e=>setRfcMargin(e.target.value)} placeholder="ej. 40"/>
            </div>
            <div>
              <label style={T.label}>Nota</label>
              <input style={T.input} value={rfcNote} onChange={e=>setRfcNote(e.target.value)} placeholder="ej. Proveedor aumentó"/>
            </div>
          </div>
          {rfcNewCost&&rfcMargin&&parseFloat(rfcMargin)<100&&(
            <div style={{marginTop:14,padding:"12px 16px",background:"#070b12",border:"1px solid #1a2338",borderRadius:8,display:"flex",gap:24,flexWrap:"wrap"}}>
              <div><span style={{fontSize:10,color:"#5a6a85"}}>NUEVO COSTO </span><span style={{color:"#a78bfa",fontWeight:700}}>{fmtUSD(rfcNewCost)}</span></div>
              <div><span style={{fontSize:10,color:"#5a6a85"}}>PRECIO DE VENTA CALCULADO </span><span style={{color:"#34d399",fontWeight:800,fontSize:15}}>{fmtUSD(parseFloat(rfcNewCost)/(1-parseFloat(rfcMargin)/100))}</span></div>
              <div><span style={{fontSize:10,color:"#5a6a85"}}>MARGEN </span><span style={{color:"#34d399",fontWeight:700}}>{rfcMargin}%</span></div>
              {rate&&<div><span style={{fontSize:10,color:"#5a6a85"}}>EN Bs. </span><span style={{color:"#7dd3fc",fontWeight:700}}>{fmtBS(parseFloat(rfcNewCost)/(1-parseFloat(rfcMargin)/100),rate)}</span></div>}
            </div>
          )}
          <button style={{...T.btnPri,marginTop:14}} className="btn-anim" onClick={applyRFC}>Aplicar y Guardar Nuevo Precio</button>
        </div>
      )}

      {/* ── ALERTS ── */}
      {subTab==="alerts"&&(
        <div style={T.card}>
          <div style={T.cardTitle}>Alertas de Inflación — Tasa BCV</div>
          <p style={{fontSize:12,color:"#5a6a85",marginBottom:16,lineHeight:1.6}}>
            Estos productos fueron preciados cuando la tasa BCV era significativamente diferente a la actual (más del 5% de diferencia). Considera actualizar sus precios para mantener tus márgenes.
          </p>
          {!rate?<div style={T.empty}>Sin conexión a BCV — no se pueden calcular alertas</div>
            :bcvAlerts.length===0?<div style={T.empty}>✓ Todos los precios están alineados con la tasa BCV actual</div>
            :(
              <div style={{overflowX:"auto"}}>
                <table>
                  <thead><tr>{["Producto","Precio actual","Tasa al priciar","Tasa actual","Drift","Precio Bs. antes","Precio Bs. ahora",""].map(h=><th key={h} style={T.th}>{h}</th>)}</tr></thead>
                  <tbody>
                    {bcvAlerts.map(i=>{
                      const drift=((rate-i.pricedAtRate)/i.pricedAtRate)*100;
                      const bsBefore=i.priceUSD*i.pricedAtRate, bsNow=i.priceUSD*rate;
                      return(
                        <tr key={i.id} className="hvr">
                          <td style={{...T.td,fontWeight:600,color:"#dde3ee"}}>{i.name}</td>
                          <td style={{...T.td,color:"#3b82f6",fontWeight:700}}>{fmtUSD(i.priceUSD)}</td>
                          <td style={{...T.td,fontSize:11}}>Bs.{i.pricedAtRate?.toFixed(0)}</td>
                          <td style={{...T.td,fontSize:11,color:"#34d399"}}>Bs.{rate.toFixed(0)}</td>
                          <td style={T.td}><span style={T.pill(drift>0?"#f59e0b":"#34d399",drift>0?"rgba(245,158,11,.1)":"rgba(52,211,153,.1)")}>{drift>0?"+":""}{drift.toFixed(1)}%</span></td>
                          <td style={{...T.td,color:"#8b9ab0",textDecoration:"line-through",fontSize:11}}>{fmtUSD(bsBefore)} Bs</td>
                          <td style={{...T.td,color:"#7dd3fc",fontSize:11,fontWeight:700}}>{fmtUSD(bsNow)} Bs</td>
                          <td style={T.td}><button style={T.btnOrange} onClick={()=>{setSubTab("rfc");setRfcItem(i.id);}}>Repriciar</button></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )
          }
        </div>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
//  INVENTORY PAGE
// ═══════════════════════════════════════════════════════════════════════════
function InventoryPage({inventory,setInventory,bcv}){
  const blank={name:"",sku:"",category:"",priceUSD:"",costUSD:"",qty:"",minQty:"5",description:""};
  const [form,setForm]=useState(blank);
  const [editing,setEditing]=useState(null);
  const [search,setSearch]=useState("");
  const [catFilter,setCatFilter]=useState("all");
  const [histItem,setHistItem]=useState(null); // modal
  const rate=bcv.rate;
  const cats=["all",...new Set(inventory.map(i=>i.category).filter(Boolean))];

  const save=()=>{
    if(!form.name||!form.priceUSD||form.qty==="")return alert("Nombre, precio y cantidad son obligatorios");
    const existing=editing?inventory.find(i=>i.id===editing):null;
    const item={...form,priceUSD:+form.priceUSD,costUSD:+(form.costUSD||0),qty:+form.qty,minQty:+(form.minQty||5),id:editing||uid(),pricedAtRate:rate};
    // Record price change if editing and price changed
    if(existing&&(existing.priceUSD!==+form.priceUSD||existing.costUSD!==+(form.costUSD||0))){
      const histEntry={date:new Date().toISOString(),oldPrice:existing.priceUSD,newPrice:+form.priceUSD,oldCost:existing.costUSD||0,newCost:+(form.costUSD||0),note:"Edición manual",bcvRate:rate};
      item.priceHistory=[histEntry,...(existing.priceHistory||[])];
    } else if(existing){
      item.priceHistory=existing.priceHistory||[];
    }
    setInventory(p=>editing?p.map(i=>i.id===editing?item:i):[...p,item]);
    setForm(blank);setEditing(null);
  };
  const del=id=>{if(confirm("¿Eliminar?"))setInventory(p=>p.filter(i=>i.id!==id));};
  const edit=item=>{setForm({...item,priceUSD:String(item.priceUSD),costUSD:String(item.costUSD||""),qty:String(item.qty),minQty:String(item.minQty||5)});setEditing(item.id);window.scrollTo(0,0);};
  const adjQty=(id,delta)=>setInventory(p=>p.map(i=>i.id===id?{...i,qty:Math.max(0,i.qty+delta)}:i));

  const filtered=inventory.filter(i=>{
    const ms=!search||i.name?.toLowerCase().includes(search.toLowerCase())||(i.sku&&i.sku.toLowerCase().includes(search.toLowerCase()));
    const mc=catFilter==="all"||i.category===catFilter;
    return ms&&mc;
  });
  const invCost=filtered.reduce((a,i)=>a+(i.costUSD||0)*i.qty,0);
  const invRetail=filtered.reduce((a,i)=>a+(i.priceUSD||0)*i.qty,0);

  const FIELDS=[
    {k:"name",l:"Nombre *"},{k:"sku",l:"SKU / Código"},{k:"category",l:"Categoría"},
    {k:"priceUSD",l:"Precio Venta (USD) *",t:"number"},{k:"costUSD",l:"Tu Costo (USD)",t:"number"},
    {k:"qty",l:"Stock *",t:"number"},{k:"minQty",l:"Alerta stock bajo",t:"number"},{k:"description",l:"Notas"},
  ];

  return(
    <div style={T.page} className="fade">
      <h1 style={{fontSize:22,fontWeight:800,color:"#e2eaf8"}}>Inventario</h1>

      {/* Price history modal */}
      {histItem&&(
        <div className="modal-bg" onClick={()=>setHistItem(null)}>
          <div className="modal" onClick={e=>e.stopPropagation()}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:14}}>
              <div style={{fontWeight:700,color:"#e2eaf8",fontSize:15}}>📈 Historial: {histItem.name}</div>
              <button onClick={()=>setHistItem(null)} style={{background:"none",border:"none",color:"#5a6a85",fontSize:20,cursor:"pointer"}}>×</button>
            </div>
            {(!histItem.priceHistory||histItem.priceHistory.length===0)?<div style={T.empty}>Sin cambios de precio registrados aún</div>:(
              <div style={{overflowX:"auto"}}>
                <table>
                  <thead><tr>{["Fecha","Precio Ant.","Precio Nuevo","Costo Ant.","Costo Nuevo","Tasa","Nota"].map(h=><th key={h} style={T.th}>{h}</th>)}</tr></thead>
                  <tbody>
                    {histItem.priceHistory.map((h,i)=>(
                      <tr key={i}>
                        <td style={T.td}>{new Date(h.date).toLocaleDateString("es-VE")}</td>
                        <td style={{...T.td,color:"#8b9ab0",textDecoration:"line-through"}}>{fmtUSD(h.oldPrice)}</td>
                        <td style={{...T.td,color:h.newPrice>h.oldPrice?"#34d399":"#f87171",fontWeight:700}}>{fmtUSD(h.newPrice)}</td>
                        <td style={{...T.td,color:"#8b9ab0",textDecoration:"line-through"}}>{fmtUSD(h.oldCost)}</td>
                        <td style={{...T.td,color:h.newCost>h.oldCost?"#f59e0b":"#34d399",fontWeight:700}}>{fmtUSD(h.newCost)}</td>
                        <td style={{...T.td,fontSize:11,color:"#3a4a60"}}>{h.bcvRate?`Bs.${h.bcvRate.toFixed(0)}`:"—"}</td>
                        <td style={{...T.td,color:"#5a6a85",fontStyle:"italic"}}>{h.note||"—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      <div style={T.card}>
        <div style={T.cardTitle}>{editing?"✏ Editar Artículo":"+ Agregar Artículo"}</div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(165px,1fr))",gap:10}}>
          {FIELDS.map(f=>(
            <div key={f.k}>
              <label style={T.label}>{f.l}</label>
              <input style={T.input} type={f.t||"text"} value={form[f.k]} onChange={e=>setForm(p=>({...p,[f.k]:e.target.value}))}/>
              {(f.k==="priceUSD"||f.k==="costUSD")&&form[f.k]&&rate&&<div style={{fontSize:10,color:"#3a4a60",marginTop:2}}>{fmtBS(form[f.k],rate)}</div>}
            </div>
          ))}
        </div>
        {form.priceUSD&&form.costUSD&&+form.priceUSD>0&&(
          <div style={{marginTop:12,padding:"10px 14px",background:"#070b12",borderRadius:7,border:"1px solid #1a2338",display:"flex",gap:20,flexWrap:"wrap"}}>
            <div><span style={{fontSize:10,color:"#5a6a85"}}>GANANCIA UNIT. </span><span style={{color:"#34d399",fontWeight:700}}>{fmtUSD(+form.priceUSD-+form.costUSD)}</span></div>
            <div><span style={{fontSize:10,color:"#5a6a85"}}>MARGEN </span><span style={{color:"#34d399",fontWeight:700}}>{mgn(+form.priceUSD,+form.costUSD)}%</span></div>
            {rate&&<div><span style={{fontSize:10,color:"#5a6a85"}}>PRECIO Bs. </span><span style={{color:"#7dd3fc",fontWeight:700}}>{fmtBS(form.priceUSD,rate)}</span></div>}
          </div>
        )}
        <div style={{display:"flex",gap:8,marginTop:12}}>
          <button style={T.btnPri} className="btn-anim" onClick={save}>{editing?"Actualizar":"Agregar"}</button>
          {editing&&<button style={T.btnSec} onClick={()=>{setForm(blank);setEditing(null);}}>Cancelar</button>}
        </div>
      </div>

      <div style={{display:"flex",gap:12,flexWrap:"wrap"}}>
        {[
          {label:"Artículos",value:filtered.length,accent:"#3b82f6"},
          {label:"Unidades",value:filtered.reduce((a,i)=>a+i.qty,0),accent:"#a78bfa"},
          {label:"Capital invertido",value:fmtUSD(invCost),accent:"#f59e0b"},
          {label:"Margen promedio",value:mgn(invRetail,invCost)+"%",accent:"#34d399"},
        ].map((s,i)=>(
          <div key={i} style={{...T.kpi(s.accent),flex:1,minWidth:110}}>
            <div style={T.cardTitle}>{s.label}</div>
            <div style={{fontWeight:800,color:s.accent,fontSize:18}}>{s.value}</div>
          </div>
        ))}
      </div>

      <div style={T.card}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12,flexWrap:"wrap",gap:8}}>
          <span style={{fontSize:13,fontWeight:600,color:"#b8c3d8"}}>{filtered.length}/{inventory.length} artículos</span>
          <div style={{display:"flex",gap:8}}>
            <input style={{...T.input,width:170,margin:0}} placeholder="Buscar…" value={search} onChange={e=>setSearch(e.target.value)}/>
            <select style={T.select} value={catFilter} onChange={e=>setCatFilter(e.target.value)}>
              {cats.map(c=><option key={c} value={c}>{c==="all"?"Todas":c}</option>)}
            </select>
          </div>
        </div>
        {filtered.length===0?<div style={T.empty}>No se encontraron artículos</div>:(
          <div style={{overflowX:"auto"}}>
            <table>
              <thead><tr>{["Producto","SKU","Precio","Costo","Margen","Bs.","Stock",""].map(h=><th key={h} style={T.th}>{h}</th>)}</tr></thead>
              <tbody>
                {filtered.map(i=>(
                  <tr key={i.id} className="hvr">
                    <td style={T.td}>
                      <span style={{fontWeight:500,color:"#dde3ee"}}>{i.name}</span>
                      {i.category&&<div style={{fontSize:10,color:"#3a4a60"}}>{i.category}</div>}
                    </td>
                    <td style={T.td}>{i.sku?<span style={T.code}>{i.sku}</span>:"—"}</td>
                    <td style={{...T.td,color:"#3b82f6",fontWeight:700}}>{fmtUSD(i.priceUSD)}</td>
                    <td style={{...T.td,color:"#a78bfa"}}>{i.costUSD?fmtUSD(i.costUSD):"—"}</td>
                    <td style={T.td}><MarginBar price={i.priceUSD} cost={i.costUSD||0}/></td>
                    <td style={{...T.td,color:"#7dd3fc",fontSize:11}}>{rate?`Bs.${(i.priceUSD*rate).toLocaleString("es-VE",{maximumFractionDigits:0})}`:"—"}</td>
                    <td style={T.td}>
                      <div style={{display:"flex",alignItems:"center",gap:4}}>
                        <button onClick={()=>adjQty(i.id,-1)} style={{...T.btnRed,padding:"2px 7px",fontSize:14,lineHeight:1}}>−</button>
                        <span style={{fontWeight:700,color:"#e2eaf8",minWidth:26,textAlign:"center"}}>{i.qty}</span>
                        <button onClick={()=>adjQty(i.id,1)} style={{...T.btnRed,padding:"2px 7px",fontSize:14,background:"rgba(52,211,153,.1)",color:"#34d399",borderColor:"rgba(52,211,153,.2)"}}>+</button>
                      </div>
                    </td>
                    <td style={T.td}>
                      <div style={{display:"flex",gap:4,flexWrap:"wrap"}}>
                        <button onClick={()=>setHistItem(i)} style={{background:"rgba(167,139,250,.1)",color:"#a78bfa",border:"1px solid rgba(167,139,250,.2)",borderRadius:5,padding:"4px 8px",fontSize:11,fontWeight:600,cursor:"pointer"}}>Historial</button>
                        <button onClick={()=>edit(i)} style={{background:"rgba(37,99,235,.12)",color:"#60a5fa",border:"1px solid rgba(37,99,235,.2)",borderRadius:5,padding:"4px 8px",fontSize:11,fontWeight:600,cursor:"pointer"}}>Editar</button>
                        <button onClick={()=>del(i.id)} style={{...T.btnRed,padding:"4px 8px",fontSize:11}}>Borrar</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
//  SALES PAGE  — with discounts
// ═══════════════════════════════════════════════════════════════════════════
function SalesPage({inventory,setInventory,sales,setSales,partners,bcv,activePartner}){
  const [cart,setCart]=useState([]);
  const [partner,setPartner]=useState(activePartner||partners[0]);
  const [scanVal,setScanVal]=useState("");
  const [manSearch,setManSearch]=useState("");
  const [note,setNote]=useState("");
  const [discMode,setDiscMode]=useState("none"); // none | pct | fixed
  const [discVal,setDiscVal]=useState("");
  const [discNote,setDiscNote]=useState("");
  const [payMethod,setPayMethod]=useState("Efectivo USD");
  const [done,setDone]=useState(null);
  const [receipt,setReceipt]=useState(null); // sale object for comprobante modal
  const scanRef=useRef(null);
  const rate=bcv.rate;

  useEffect(()=>{scanRef.current?.focus();},[]);

  const addItem=useCallback((item)=>{
    if(item.qty<=0)return alert("Sin stock: "+item.name);
    setCart(p=>{const ex=p.find(c=>c.id===item.id);if(ex)return p.map(c=>c.id===item.id?{...c,cartQty:c.cartQty+1}:c);return[...p,{...item,cartQty:1}];});
    setScanVal("");setManSearch("");scanRef.current?.focus();
  },[]);

  const handleScan=e=>{
    if(e.key!=="Enter")return;
    const v=scanVal.trim();if(!v)return;
    const found=inventory.find(i=>i.sku===v||i.name.toLowerCase()===v.toLowerCase());
    if(found)addItem(found);else alert(`No encontrado: "${v}"`);
  };

  const updQty=(id,q)=>{if(q<=0)setCart(p=>p.filter(c=>c.id!==id));else setCart(p=>p.map(c=>c.id===id?{...c,cartQty:q}:c));};

  const subtotal=cart.reduce((a,c)=>a+(c.priceUSD*c.cartQty),0);
  const totalCOGS=cart.reduce((a,c)=>a+((c.costUSD||0)*c.cartQty),0);

  const discountAmt=discMode==="none"||!discVal?0
    :discMode==="pct"?+(subtotal*(parseFloat(discVal)/100)).toFixed(2)
    :Math.min(+parseFloat(discVal).toFixed(2),subtotal);

  const total=+(subtotal-discountAmt).toFixed(2);
  const totalProfit=total-totalCOGS;

  const completeSale=()=>{
    if(!cart.length)return;
    for(const c of cart){const inv=inventory.find(i=>i.id===c.id);if(!inv||inv.qty<c.cartQty)return alert(`Stock insuficiente: ${c.name}`);}
    const sale={
      id:uid(),date:new Date().toISOString(),
      items:cart.map(c=>({id:c.id,name:c.name,priceUSD:c.priceUSD,costUSD:c.costUSD||0,qty:c.cartQty})),
      subtotal,discountAmt,discountMode:discMode,discountNote:discNote,total,partner,note,bcvRate:rate,payMethod
    };
    setSales(p=>[...p,sale]);
    setInventory(p=>p.map(i=>{const c=cart.find(c=>c.id===i.id);return c?{...i,qty:i.qty-c.cartQty}:i;}));
    const saleRecord={id:uid(),date:new Date().toISOString(),items:cart.map(c=>({id:c.id,name:c.name,priceUSD:c.priceUSD,costUSD:c.costUSD||0,qty:c.cartQty})),subtotal,discountAmt,discountMode:discMode,discountNote:discNote,total,partner,note,bcvRate:rate,payMethod};
    setReceipt(saleRecord);
    setDone({total,profit:totalProfit,disc:discountAmt,payMethod});
    setCart([]);setNote("");setDiscMode("none");setDiscVal("");setDiscNote("");setPayMethod("Efectivo USD");
    setTimeout(()=>setDone(null),5000);scanRef.current?.focus();
  };

  const manFiltered=manSearch.length>1?inventory.filter(i=>i.name.toLowerCase().includes(manSearch.toLowerCase())||(i.sku&&i.sku.toLowerCase().includes(manSearch.toLowerCase()))).slice(0,6):[];

  return(
    <div style={T.page} className="fade">
      {receipt&&<ReceiptModal sale={receipt} rate={rate} onClose={()=>setReceipt(null)}/>}
      <h1 style={{fontSize:22,fontWeight:800,color:"#e2eaf8"}}>Nueva Venta</h1>
      {done&&(
        <div style={{background:"#052e16",border:"1px solid #10b981",borderRadius:8,padding:"12px 16px",color:"#34d399",fontWeight:700,display:"flex",gap:16,alignItems:"center",flexWrap:"wrap"}}>
          <span>✓ Venta completada</span>
          <span>Total: {fmtUSD(done.total)}{rate?` (${fmtBS(done.total,rate)})`:""}</span>
          {done.disc>0&&<span style={{color:"#f87171"}}>Descuento: -{fmtUSD(done.disc)}</span>}
          <span style={{color:"#a7f3d0"}}>Ganancia: {fmtUSD(done.profit)}</span>
          <span style={{color:"#7dd3fc"}}>💳 {done.payMethod}</span>
          <button onClick={()=>setReceipt(r=>r)} style={{background:"rgba(255,255,255,.1)",border:"1px solid rgba(255,255,255,.2)",borderRadius:6,padding:"4px 10px",fontSize:11,fontWeight:700,color:"#fff",cursor:"pointer"}}>🧾 Ver Comprobante</button>
        </div>
      )}

      <div style={{display:"grid",gridTemplateColumns:"1fr 380px",gap:16,alignItems:"start"}}>
        {/* Left */}
        <div style={{display:"flex",flexDirection:"column",gap:14}}>
          <div style={T.card}>
            <div style={T.cardTitle}>Escáner de Código</div>
            <input ref={scanRef} style={{...T.input,fontSize:15,fontFamily:"'JetBrains Mono',monospace",letterSpacing:2}}
              placeholder="Escanea o escribe el código y presiona Enter…"
              value={scanVal} onChange={e=>setScanVal(e.target.value)} onKeyDown={handleScan}/>
            <div style={{fontSize:10,color:"#3a4a60",marginTop:5}}>Escáner USB funciona automáticamente como teclado.</div>
          </div>
          <div style={T.card}>
            <div style={T.cardTitle}>Búsqueda Manual</div>
            <input style={T.input} placeholder="Buscar por nombre o SKU…" value={manSearch} onChange={e=>setManSearch(e.target.value)}/>
            {manFiltered.length>0&&(
              <div style={{marginTop:8,display:"flex",flexDirection:"column",gap:4}}>
                {manFiltered.map(i=>(
                  <div key={i.id} onClick={()=>addItem(i)}
                    style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"8px 10px",background:"#070b12",borderRadius:6,cursor:"pointer",border:"1px solid #1a2338"}}
                    onMouseEnter={e=>e.currentTarget.style.borderColor="#2563eb"}
                    onMouseLeave={e=>e.currentTarget.style.borderColor="#1a2338"}>
                    <div>
                      <span style={{fontSize:13,fontWeight:600,color:"#dde3ee"}}>{i.name}</span>
                      {i.sku&&<span style={{...T.code,marginLeft:6}}>{i.sku}</span>}
                    </div>
                    <div style={{textAlign:"right"}}>
                      <div style={{color:"#3b82f6",fontWeight:700}}>{fmtUSD(i.priceUSD)}</div>
                      <div style={{fontSize:10,color:"#34d399"}}>Margen: {mgn(i.priceUSD,i.costUSD||0)}%</div>
                      {rate&&<div style={{fontSize:10,color:"#3a4a60"}}>{fmtBS(i.priceUSD,rate)}</div>}
                      <div style={{fontSize:10,color:i.qty<=0?"#ef4444":"#3a4a60"}}>Stock: {i.qty}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Cart */}
        <div style={T.card}>
          <div style={T.cardTitle}>Carrito</div>
          {cart.length===0?<div style={T.empty}>Carrito vacío</div>:cart.map(c=>(
            <div key={c.id} style={{borderBottom:"1px solid #0d1220",paddingBottom:8,marginBottom:8}}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start"}}>
                <span style={{fontSize:13,fontWeight:600,color:"#dde3ee",flex:1,paddingRight:8}}>{c.name}</span>
                <button onClick={()=>updQty(c.id,0)} style={{background:"none",border:"none",color:"#3a4a60",cursor:"pointer",fontSize:16}}>×</button>
              </div>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginTop:5}}>
                <div style={{display:"flex",alignItems:"center",gap:6}}>
                  <button onClick={()=>updQty(c.id,c.cartQty-1)} style={{width:24,height:24,background:"#1a2338",border:"1px solid #1e2a40",borderRadius:4,color:"#dde3ee",cursor:"pointer",fontSize:14}}>−</button>
                  <input type="number" value={c.cartQty} min={1} onChange={e=>updQty(c.id,+e.target.value)} style={{...T.input,width:46,textAlign:"center",padding:"3px 4px",margin:0}}/>
                  <button onClick={()=>updQty(c.id,c.cartQty+1)} style={{width:24,height:24,background:"#1a2338",border:"1px solid #1e2a40",borderRadius:4,color:"#dde3ee",cursor:"pointer",fontSize:14}}>+</button>
                </div>
                <div style={{textAlign:"right"}}>
                  <div style={{color:"#3b82f6",fontWeight:700}}>{fmtUSD(c.priceUSD*c.cartQty)}</div>
                  <div style={{fontSize:10,color:"#34d399"}}>profit: {fmtUSD((c.priceUSD-(c.costUSD||0))*c.cartQty)}</div>
                </div>
              </div>
            </div>
          ))}

          {cart.length>0&&(
            <>
              {/* Discount section */}
              <div style={{background:"#070b12",border:"1px solid #1a2338",borderRadius:8,padding:"10px 12px",marginBottom:10}}>
                   <div style={{...T.cardTitle,marginBottom:8,fontSize:10,color:"#5a6a85",textTransform:"uppercase",letterSpacing:".6px"}}>Descuento</div>
                <div style={{display:"flex",gap:6,marginBottom:discMode!=="none"?8:0}}>
                  {[["none","Sin descuento"],["pct","% Porcentaje"],["fixed","$ Fijo"]].map(([m,l])=>(
                    <button key={m} onClick={()=>{setDiscMode(m);setDiscVal("");}}
                      style={{flex:1,padding:"5px 4px",borderRadius:6,fontSize:10,fontWeight:discMode===m?700:400,background:discMode===m?"rgba(248,113,113,.15)":"#0d1220",color:discMode===m?"#f87171":"#5a6a85",border:`1px solid ${discMode===m?"rgba(248,113,113,.3)":"#1a2338"}`,cursor:"pointer"}}>
                      {l}
                    </button>
                  ))}
                </div>
                {discMode!=="none"&&(
                  <div style={{display:"flex",gap:8}}>
                    <div style={{flex:1}}>
                      <input style={T.input} type="number" value={discVal} onChange={e=>setDiscVal(e.target.value)}
                        placeholder={discMode==="pct"?"ej. 10 (%)":"ej. 5.00 ($)"}/>
                    </div>
                    <div style={{flex:1}}>
                      <input style={T.input} value={discNote} onChange={e=>setDiscNote(e.target.value)} placeholder="Razón (cliente VIP, promoción…)"/>
                    </div>
                  </div>
                )}
                {discountAmt>0&&(
                  <div style={{marginTop:6,fontSize:11,color:"#f87171",fontWeight:600}}>
                    Descuento aplicado: -{fmtUSD(discountAmt)}{discMode==="pct"?` (${discVal}%)`:""}
                    {rate&&` = -${fmtBS(discountAmt,rate)}`}
                  </div>
                )}
              </div>

              {/* Totals */}
              <div style={{borderTop:"1px solid #1a2338",paddingTop:10,marginTop:4,display:"flex",flexDirection:"column",gap:4}}>
                <div style={{display:"flex",justifyContent:"space-between"}}><span style={{fontSize:12,color:"#8b9ab0"}}>Subtotal</span><span style={{color:"#8b9ab0"}}>{fmtUSD(subtotal)}</span></div>
                {discountAmt>0&&<div style={{display:"flex",justifyContent:"space-between"}}><span style={{fontSize:12,color:"#f87171"}}>Descuento</span><span style={{color:"#f87171",fontWeight:600}}>-{fmtUSD(discountAmt)}</span></div>}
                <div style={{display:"flex",justifyContent:"space-between"}}><span style={{fontSize:13,color:"#e2eaf8",fontWeight:700}}>Total</span><span style={{fontWeight:800,color:"#3b82f6",fontSize:16}}>{fmtUSD(total)}</span></div>
                <div style={{display:"flex",justifyContent:"space-between"}}><span style={{fontSize:12,color:"#8b9ab0"}}>Costo mercancía</span><span style={{color:"#a78bfa",fontSize:13}}>{fmtUSD(totalCOGS)}</span></div>
                <div style={{display:"flex",justifyContent:"space-between"}}><span style={{fontSize:12,color:"#8b9ab0"}}>Ganancia bruta</span><span style={{fontWeight:700,color:totalProfit>=0?"#34d399":"#ef4444",fontSize:14}}>{fmtUSD(totalProfit)}</span></div>
                {rate&&<div style={{textAlign:"right",fontSize:11,color:"#7dd3fc"}}>{fmtBS(total,rate)}</div>}
              </div>

              <div style={{marginTop:10,marginBottom:10}}>
                <label style={T.label}>Método de Pago</label>
                <div style={{display:"flex",gap:5,flexWrap:"wrap",marginTop:4}}>
                  {["Efectivo USD","Efectivo Bs.","Zelle","Pago Móvil","Binance/USDT","Otro"].map(m=>(
                    <button key={m} onClick={()=>setPayMethod(m)}
                      style={{padding:"5px 9px",borderRadius:6,fontSize:11,fontWeight:payMethod===m?700:400,
                        background:payMethod===m?"rgba(37,99,235,.2)":"#070b12",
                        color:payMethod===m?"#60a5fa":"#5a6a85",
                        border:`1px solid ${payMethod===m?"rgba(37,99,235,.4)":"#1a2338"}`,cursor:"pointer"}}>
                      {m}
                    </button>
                  ))}
                </div>
              </div>
              <div style={{marginTop:0,marginBottom:10}}>
                <label style={T.label}>Registrado por</label>
                <select style={T.select} value={partner} onChange={e=>setPartner(e.target.value)}>
                  {partners.map(p=><option key={p} value={p}>{p}</option>)}
                </select>
              </div>
              <div style={{marginBottom:10}}>
                <label style={T.label}>Nota (opcional)</label>
                <input style={T.input} placeholder="ej. pago efectivo, cliente frecuente…" value={note} onChange={e=>setNote(e.target.value)}/>
              </div>
              <button style={{...T.btnGreen,width:"100%",justifyContent:"center"}} className="btn-anim" onClick={completeSale}>✓ Registrar Venta</button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
//  EXPENSES PAGE
// ═══════════════════════════════════════════════════════════════════════════
function ExpensesPage({expenses,setExpenses,partners,bcv,activePartner}){
  const blank={desc:"",amount:"",category:"gastos generales",partner:activePartner||partners[0],date:today(),note:""};
  const [form,setForm]=useState({...blank});
  const rate=bcv.rate;
  const CATS=["gastos generales","arriendo / alquiler","servicios públicos","transporte","sueldos","publicidad","impuestos","inversión inicial / local","equipos y mobiliario","otros"];
  const save=()=>{if(!form.desc||!form.amount)return;setExpenses(p=>[...p,{...form,amount:+form.amount,id:uid()}]);setForm({...blank,partner:partners[0]});};
  const del=id=>setExpenses(p=>p.filter(e=>e.id!==id));
  const sorted=[...expenses].sort((a,b)=>new Date(b.date)-new Date(a.date));

  return(
    <div style={T.page} className="fade">
      <h1 style={{fontSize:22,fontWeight:800,color:"#e2eaf8"}}>Gastos</h1>
      <div style={T.card}>
        <div style={T.cardTitle}>Registrar Gasto</div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(170px,1fr))",gap:10}}>
          {[{k:"desc",l:"Descripción *"},{k:"amount",l:"Monto USD *",t:"number"},{k:"date",l:"Fecha",t:"date"}].map(f=>(
            <div key={f.k}>
              <label style={T.label}>{f.l}</label>
              <input style={T.input} type={f.t||"text"} value={form[f.k]} onChange={e=>setForm(p=>({...p,[f.k]:e.target.value}))}/>
              {f.k==="amount"&&form.amount&&rate&&<div style={{fontSize:10,color:"#3a4a60",marginTop:2}}>{fmtBS(form.amount,rate)}</div>}
            </div>
          ))}
          <div><label style={T.label}>Categoría</label><select style={T.select} value={form.category} onChange={e=>setForm(p=>({...p,category:e.target.value}))}>{CATS.map(c=><option key={c} value={c}>{c}</option>)}</select></div>
          <div><label style={T.label}>Registrado por</label><select style={T.select} value={form.partner} onChange={e=>setForm(p=>({...p,partner:e.target.value}))}>{partners.map(p=><option key={p} value={p}>{p}</option>)}</select></div>
          <div><label style={T.label}>Nota</label><input style={T.input} value={form.note} onChange={e=>setForm(p=>({...p,note:e.target.value}))} placeholder="Opcional"/></div>
        </div>
        <button style={{...T.btnPri,marginTop:14}} className="btn-anim" onClick={save}>Registrar Gasto</button>
      </div>
      <div style={T.card}>
        <div style={T.cardTitle}>{expenses.length} gastos · Total: {fmtUSD(expenses.reduce((a,e)=>a+e.amount,0))}</div>
        {sorted.length===0?<div style={T.empty}>No hay gastos aún</div>:(
          <div style={{overflowX:"auto"}}>
            <table>
              <thead><tr>{["Fecha","Descripción","Categoría","USD","Bs.","Socio","Nota",""].map(h=><th key={h} style={T.th}>{h}</th>)}</tr></thead>
              <tbody>
                {sorted.map(e=>(
                  <tr key={e.id} className="hvr">
                    <td style={T.td}>{new Date(e.date).toLocaleDateString("es-VE")}</td>
                    <td style={{...T.td,fontWeight:500,color:"#dde3ee"}}>{e.desc}</td>
                    <td style={T.td}><span style={T.pill("#f59e0b","rgba(245,158,11,.1)")}>{e.category}</span></td>
                    <td style={{...T.td,color:"#fbbf24",fontWeight:700}}>{fmtUSD(e.amount)}</td>
                    <td style={{...T.td,color:"#7dd3fc",fontSize:11}}>{fmtBS(e.amount,rate)}</td>
                    <td style={T.td}><span style={{color:P_COLORS[partners.indexOf(e.partner)]||"#8b949e",fontWeight:600}}>{e.partner}</span></td>
                    <td style={{...T.td,color:"#3a4a60",fontStyle:"italic"}}>{e.note||"—"}</td>
                    <td style={T.td}><button onClick={()=>del(e.id)} style={{...T.btnRed,padding:"3px 8px",fontSize:11}}>Borrar</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
//  HISTORY PAGE
// ═══════════════════════════════════════════════════════════════════════════
function HistoryPage({sales,setSales,expenses,partners,bcv}){
  const [view,setView]=useState("ventas");
  const [from,setFrom]=useState("");const [to,setTo]=useState("");
  const [pFilter,setPFilter]=useState("todos");
  const rate=bcv.rate;

  const inRange=d=>{const dt=new Date(d);if(from&&dt<new Date(from))return false;if(to&&dt>new Date(to+"T23:59:59"))return false;return true;};
  const fSales=[...sales].filter(s=>inRange(s.date)&&(pFilter==="todos"||s.partner===pFilter)).sort((a,b)=>new Date(b.date)-new Date(a.date));
  const fExp=[...expenses].filter(e=>inRange(e.date)&&(pFilter==="todos"||e.partner===pFilter)).sort((a,b)=>new Date(b.date)-new Date(a.date));

  const totalRev=fSales.reduce((a,s)=>a+(s.total||0),0);
  const totalCOGS=fSales.reduce((a,s)=>a+saleCOGS(s),0);
  const totalProfit=fSales.reduce((a,s)=>a+saleProfit(s),0);
  const totalDisc=fSales.reduce((a,s)=>a+(s.discountAmt||0),0);
  const totalExp=fExp.reduce((a,e)=>a+(e.amount||0),0);
  const delSale=id=>{if(confirm("¿Eliminar esta venta?"))setSales(p=>p.filter(s=>s.id!==id));};

  const exportCSV=()=>{
    const data=view==="ventas"
      ?[["Fecha","Artículos","Método Pago","Subtotal","Descuento","Total USD","COGS","Ganancia","Margen%","Tasa BCV","Socio","Nota"],
        ...fSales.map(s=>{const c=saleCOGS(s),pr=saleProfit(s);return[new Date(s.date).toLocaleDateString("es-VE"),s.items?.map(i=>`${i.name}x${i.qty}`).join("|"),s.payMethod||"",s.subtotal||s.total,s.discountAmt||0,s.total,c,pr,s.total>0?((pr/s.total)*100).toFixed(1):"0",s.bcvRate||"",s.partner,s.note||""];})]
      :[["Fecha","Descripción","Categoría","USD","Socio","Nota"],...fExp.map(e=>[new Date(e.date).toLocaleDateString("es-VE"),e.desc,e.category,e.amount,e.partner,e.note||""])];
    const csv=data.map(r=>r.map(v=>`"${v}"`).join(",")).join("\n");
    const a=document.createElement("a");a.href="data:text/csv;charset=utf-8,"+encodeURIComponent(csv);a.download=`odin_${view}_${today()}.csv`;a.click();
  };

  return(
    <div style={T.page} className="fade">
      <h1 style={{fontSize:22,fontWeight:800,color:"#e2eaf8"}}>Historial</h1>
      <div style={T.card}>
        <div style={{display:"flex",flexWrap:"wrap",gap:12,alignItems:"flex-end"}}>
          <div>
            <label style={T.label}>Ver</label>
            <div style={{display:"flex",gap:3,background:"#070b12",borderRadius:7,padding:3,border:"1px solid #1a2338"}}>
              {["ventas","gastos"].map(v=>(
                <button key={v} onClick={()=>setView(v)} style={{padding:"5px 14px",borderRadius:5,fontSize:11,fontWeight:view===v?700:400,background:view===v?"#1a2338":"transparent",color:view===v?"#e2eaf8":"#3a4a60",border:"none",cursor:"pointer",textTransform:"capitalize"}}>{v}</button>
              ))}
            </div>
          </div>
          <div><label style={T.label}>Desde</label><input style={{...T.input,width:140}} type="date" value={from} onChange={e=>setFrom(e.target.value)}/></div>
          <div><label style={T.label}>Hasta</label><input style={{...T.input,width:140}} type="date" value={to} onChange={e=>setTo(e.target.value)}/></div>
          <div>
            <label style={T.label}>Socio</label>
            <select style={T.select} value={pFilter} onChange={e=>setPFilter(e.target.value)}>
              <option value="todos">Todos</option>
              {partners.map(p=><option key={p} value={p}>{p}</option>)}
            </select>
          </div>
          <button style={T.btnSec} className="btn-anim" onClick={exportCSV}>⬇ CSV</button>
        </div>
      </div>

      {view==="ventas"&&fSales.length>0&&(
        <div style={T.card}>
          <div style={T.cardTitle}>Ventas por Método de Pago</div>
          <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
            {["Efectivo USD","Efectivo Bs.","Zelle","Pago Móvil","Binance/USDT","Otro"].map(m=>{
              const ms=fSales.filter(s=>s.payMethod===m);
              const mt=ms.reduce((a,s)=>a+(s.total||0),0);
              if(!ms.length)return null;
              return(
                <div key={m} style={{...T.kpi("#3b82f6"),flex:1,minWidth:120}}>
                  <div style={T.cardTitle}>{m}</div>
                  <div style={{fontWeight:800,color:"#3b82f6",fontSize:16}}>{fmtUSD(mt)}</div>
                  <div style={{fontSize:10,color:"#3a4a60",marginTop:3}}>{fmtBS(mt,rate)} · {ms.length} ventas</div>
                </div>
              );
            })}
          </div>
        </div>
      )}
      {view==="ventas"&&(
        <div style={{display:"flex",gap:12,flexWrap:"wrap"}}>
          {[
            {label:"Ventas",        value:fmtUSD(totalRev),    accent:"#3b82f6",sub:fmtBS(totalRev,rate)},
            {label:"Descuentos",    value:fmtUSD(totalDisc),   accent:"#f87171",sub:`${fSales.filter(s=>s.discountAmt>0).length} ventas`},
            {label:"COGS",          value:fmtUSD(totalCOGS),   accent:"#a78bfa",sub:`${fSales.length} ventas`},
            {label:"Ganancia Bruta",value:fmtUSD(totalProfit), accent:"#34d399",sub:`Margen: ${pct(totalProfit,totalRev)}`},
          ].map((k,i)=>(
            <div key={i} style={{...T.kpi(k.accent),flex:1,minWidth:130}}>
              <div style={T.cardTitle}>{k.label}</div>
              <div style={{fontWeight:800,color:k.accent,fontSize:18}}>{k.value}</div>
              <div style={{fontSize:11,color:"#3a4a60",marginTop:4}}>{k.sub}</div>
            </div>
          ))}
        </div>
      )}
      {view==="gastos"&&(
        <div style={{...T.kpi("#f59e0b"),maxWidth:240}}>
          <div style={T.cardTitle}>Total Gastos</div>
          <div style={{fontWeight:800,color:"#f59e0b",fontSize:20}}>{fmtUSD(totalExp)}</div>
          <div style={{fontSize:11,color:"#3a4a60",marginTop:4}}>{fmtBS(totalExp,rate)} · {fExp.length} registros</div>
        </div>
      )}

      <div style={T.card}>
        {view==="ventas"?(
          fSales.length===0?<div style={T.empty}>No hay ventas en este período</div>:(
            <div style={{overflowX:"auto"}}>
              <table>
                <thead><tr>{["Fecha","Artículos","Pago","Subtotal","Descuento","Total","COGS","Ganancia","Margen","Bs.","Socio",""].map(h=><th key={h} style={T.th}>{h}</th>)}</tr></thead>
                <tbody>
                  {fSales.map(s=>{const c=saleCOGS(s),pr=saleProfit(s);return(
                    <tr key={s.id} className="hvr">
                      <td style={T.td}>{new Date(s.date).toLocaleDateString("es-VE")}</td>
                      <td style={T.td}>{s.items?.map(i=>`${i.name} ×${i.qty}`).join(", ")}</td>
                      <td style={T.td}>{s.payMethod?<span style={{background:"rgba(59,130,246,.1)",color:"#60a5fa",border:"1px solid rgba(59,130,246,.2)",borderRadius:6,padding:"2px 7px",fontSize:11,fontWeight:600}}>{s.payMethod}</span>:"—"}</td>
                      <td style={{...T.td,color:"#8b9ab0"}}>{fmtUSD(s.subtotal||s.total)}</td>
                      <td style={T.td}>{s.discountAmt>0?<span style={T.pill("#f87171","rgba(248,113,113,.1)")}>-{fmtUSD(s.discountAmt)}</span>:"—"}</td>
                      <td style={{...T.td,color:"#3b82f6",fontWeight:700}}>{fmtUSD(s.total)}</td>
                      <td style={{...T.td,color:"#a78bfa"}}>{fmtUSD(c)}</td>
                      <td style={{...T.td,color:pr>=0?"#34d399":"#ef4444",fontWeight:700}}>{fmtUSD(pr)}</td>
                      <td style={T.td}><MarginBar price={s.total} cost={c}/></td>
                      <td style={{...T.td,color:"#7dd3fc",fontSize:11}}>{fmtBS(s.total,s.bcvRate||rate)}</td>
                      <td style={T.td}><span style={{color:P_COLORS[partners.indexOf(s.partner)]||"#8b949e",fontWeight:600}}>{s.partner}</span></td>
                      <td style={T.td}><button onClick={()=>delSale(s.id)} style={{...T.btnRed,padding:"3px 8px",fontSize:11}}>Borrar</button></td>
                    </tr>
                  );})}
                </tbody>
              </table>
            </div>
          )
        ):(
          fExp.length===0?<div style={T.empty}>No hay gastos en este período</div>:(
            <div style={{overflowX:"auto"}}>
              <table>
                <thead><tr>{["Fecha","Descripción","Categoría","USD","Bs.","Socio","Nota"].map(h=><th key={h} style={T.th}>{h}</th>)}</tr></thead>
                <tbody>
                  {fExp.map(e=>(
                    <tr key={e.id} className="hvr">
                      <td style={T.td}>{new Date(e.date).toLocaleDateString("es-VE")}</td>
                      <td style={{...T.td,fontWeight:500,color:"#dde3ee"}}>{e.desc}</td>
                      <td style={T.td}><span style={T.pill("#f59e0b","rgba(245,158,11,.1)")}>{e.category}</span></td>
                      <td style={{...T.td,color:"#fbbf24",fontWeight:700}}>{fmtUSD(e.amount)}</td>
                      <td style={{...T.td,color:"#7dd3fc",fontSize:11}}>{fmtBS(e.amount,rate)}</td>
                      <td style={T.td}><span style={{color:P_COLORS[partners.indexOf(e.partner)]||"#8b949e",fontWeight:600}}>{e.partner}</span></td>
                      <td style={{...T.td,color:"#3a4a60",fontStyle:"italic"}}>{e.note||"—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        )}
      </div>
    </div>
  );
}


// ═══════════════════════════════════════════════════════════════════════════
//  RECEIPT MODAL — Comprobante de Venta
// ═══════════════════════════════════════════════════════════════════════════
function ReceiptModal({sale,rate,igHandle,onClose}){
  if(!sale)return null;
  const lines=sale.items||[];
  const text=
    `=============================\n`+
    `     👑 PrincessModa\n`+
    `=============================\n`+
    `Fecha: ${new Date(sale.date).toLocaleString("es-VE")}\n`+
    `Atendido por: ${sale.partner}\n`+
    `-----------------------------\n`+
    lines.map(i=>`${i.name}\n  ${i.qty} x ${fmtUSD(i.priceUSD)} = ${fmtUSD(i.priceUSD*i.qty)}`).join("\n")+
    `\n-----------------------------\n`+
    (sale.discountAmt>0?`Descuento: -${fmtUSD(sale.discountAmt)}\n`:"")+
    `TOTAL: ${fmtUSD(sale.total)}\n`+
    (sale.bcvRate?`En Bs.: ${fmtBS(sale.total,sale.bcvRate)}\n`:"")+
    `Pago: ${sale.payMethod||"—"}\n`+
    (sale.note?`Nota: ${sale.note}\n`:"")+
    `=============================\n`+
    `¡Gracias por tu compra! 🛍️\n`+
    `${igHandle||"@princessmoda"}`;

  const copyText=()=>navigator.clipboard.writeText(text).then(()=>alert("✓ Copiado"));
  const sendWA=()=>{
    const msg=`🧾 *Comprobante PrincessModa*\n\n`+
      lines.map(i=>`• ${i.name} ×${i.qty} = ${fmtUSD(i.priceUSD*i.qty)}`).join("\n")+
      `\n\n*Total: ${fmtUSD(sale.total)}*`+
      (sale.bcvRate?` (${fmtBS(sale.total,sale.bcvRate)})`:"  ")+
      `\nPago: ${sale.payMethod||"—"}\n\n¡Gracias por tu compra! 👑`;
    window.open("https://wa.me/?text="+encodeURIComponent(msg),"_blank");
  };

  return(
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" style={{maxWidth:380}} onClick={e=>e.stopPropagation()}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:16}}>
          <h3 style={{fontSize:16,fontWeight:800,color:"#e2eaf8"}}>🧾 Comprobante</h3>
          <button onClick={onClose} style={{background:"none",border:"none",color:"#5a6a85",fontSize:22,cursor:"pointer",lineHeight:1}}>×</button>
        </div>

        {/* Visual receipt */}
        <div style={{background:"#070b12",border:"1px solid #1a2338",borderRadius:8,padding:"16px",fontFamily:"'JetBrains Mono',monospace",fontSize:12,lineHeight:1.8}}>
          <div style={{textAlign:"center",marginBottom:12}}>
            <div style={{fontSize:15,fontWeight:800,color:"#e2eaf8"}}>👑 PrincessModa</div>
            <div style={{fontSize:10,color:"#3a4a60"}}>{new Date(sale.date).toLocaleString("es-VE")}</div>
          </div>
          <div style={{borderTop:"1px dashed #1a2338",borderBottom:"1px dashed #1a2338",padding:"8px 0",margin:"8px 0"}}>
            {lines.map((i,idx)=>(
              <div key={idx} style={{display:"flex",justifyContent:"space-between",gap:8,marginBottom:3}}>
                <span style={{color:"#b8c3d8",fontSize:11,flex:1}}>{i.name} ×{i.qty}</span>
                <span style={{color:"#dde3ee",fontWeight:600}}>{fmtUSD(i.priceUSD*i.qty)}</span>
              </div>
            ))}
          </div>
          {sale.discountAmt>0&&(
            <div style={{display:"flex",justifyContent:"space-between",color:"#f87171",fontSize:11,marginBottom:3}}>
              <span>Descuento</span><span>-{fmtUSD(sale.discountAmt)}</span>
            </div>
          )}
          <div style={{display:"flex",justifyContent:"space-between",marginTop:4}}>
            <span style={{fontWeight:800,color:"#e2eaf8",fontSize:14}}>TOTAL</span>
            <span style={{fontWeight:800,color:"#34d399",fontSize:14}}>{fmtUSD(sale.total)}</span>
          </div>
          {sale.bcvRate&&<div style={{textAlign:"right",fontSize:10,color:"#7dd3fc"}}>{fmtBS(sale.total,sale.bcvRate)}</div>}
          <div style={{borderTop:"1px dashed #1a2338",marginTop:8,paddingTop:8}}>
            <div style={{display:"flex",justifyContent:"space-between",fontSize:11}}>
              <span style={{color:"#5a6a85"}}>Método de pago</span>
              <span style={{color:"#60a5fa",fontWeight:600}}>{sale.payMethod||"—"}</span>
            </div>
            <div style={{display:"flex",justifyContent:"space-between",fontSize:11,marginTop:3}}>
              <span style={{color:"#5a6a85"}}>Atendido por</span>
              <span style={{color:"#b8c3d8"}}>{sale.partner}</span>
            </div>
            {sale.note&&<div style={{fontSize:10,color:"#5a6a85",marginTop:4}}>Nota: {sale.note}</div>}
          </div>
          <div style={{textAlign:"center",marginTop:12,fontSize:11,color:"#3a4a60"}}>¡Gracias por tu compra! 🛍️</div>
        </div>

        <div style={{display:"flex",gap:8,marginTop:14}}>
          <button style={{...T.btnPri,flex:1,justifyContent:"center"}} className="btn-anim" onClick={copyText}>📋 Copiar</button>
          <button style={{...T.btnGreen,flex:1,justifyContent:"center"}} className="btn-anim" onClick={sendWA}>💬 WhatsApp</button>
        </div>
        <div style={{fontSize:10,color:"#3a4a60",marginTop:8,textAlign:"center"}}>
          Envía el comprobante por WhatsApp o cópialo para compartir por cualquier medio
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
//  CIERRE DE CAJA PAGE
// ═══════════════════════════════════════════════════════════════════════════
function CierrePage({sales,expenses,partners,bcv}){
  const rate=bcv.rate;
  const [selDate,setSelDate]=useState(today());

  const daySales=sales.filter(s=>s.date?.startsWith(selDate));
  const dayExp=expenses.filter(e=>e.date===selDate);

  const PAY_METHODS=["Efectivo USD","Efectivo Bs.","Zelle","Pago Móvil","Binance/USDT","Otro"];

  const byMethod=PAY_METHODS.reduce((a,m)=>{
    const ms=daySales.filter(s=>s.payMethod===m);
    a[m]={count:ms.length,total:ms.reduce((x,s)=>x+(s.total||0),0)};
    return a;
  },{});

  const totalRev=daySales.reduce((a,s)=>a+(s.total||0),0);
  const totalCOGS=daySales.reduce((a,s)=>a+(s.items||[]).reduce((x,i)=>x+(i.costUSD||0)*i.qty,0),0);
  const totalProfit=totalRev-totalCOGS;
  const totalDisc=daySales.reduce((a,s)=>a+(s.discountAmt||0),0);
  const totalExp=dayExp.reduce((a,e)=>a+(e.amount||0),0);
  const netP=totalProfit-totalExp;

  const byPartner=partners.map(p=>({
    name:p,
    sales:daySales.filter(s=>s.partner===p).length,
    total:daySales.filter(s=>s.partner===p).reduce((a,s)=>a+(s.total||0),0),
    profit:daySales.filter(s=>s.partner===p).reduce((a,s)=>a+(s.total||0)-(s.items||[]).reduce((x,i)=>x+(i.costUSD||0)*i.qty,0),0),
  }));

  const printCierre=()=>{
    const w=window.open("","_blank");
    const lines=[
      "===================================",
      "    👑 PrincessModa",
      "    CIERRE DE CAJA",
      "===================================",
      `Fecha: ${selDate}`,
      `Generado: ${new Date().toLocaleString("es-VE")}`,
      `Tasa BCV: Bs.${rate?rate.toFixed(2):"—"}/USD`,
      "-----------------------------------",
      "VENTAS POR MÉTODO DE PAGO:",
      ...PAY_METHODS.filter(m=>byMethod[m].count>0).map(m=>
        `  ${m}: ${fmtUSD(byMethod[m].total)} (${byMethod[m].count} ventas)${rate?` = ${fmtBS(byMethod[m].total,rate)}`:"  "}`
      ),
      "-----------------------------------",
      `Total Ventas:     ${fmtUSD(totalRev)}${rate?` = ${fmtBS(totalRev,rate)}`:""}`,
      `Descuentos:      -${fmtUSD(totalDisc)}`,
      `Costo Mercancía: -${fmtUSD(totalCOGS)}`,
      `Ganancia Bruta:   ${fmtUSD(totalProfit)}`,
      `Gastos del día:  -${fmtUSD(totalExp)}`,
      `GANANCIA NETA:    ${fmtUSD(netP)}${rate?` = ${fmtBS(netP,rate)}`:""}`,
      "-----------------------------------",
      "POR SOCIO:",
      ...byPartner.filter(p=>p.sales>0).map(p=>
        `  ${p.name}: ${fmtUSD(p.total)} | Profit: ${fmtUSD(p.profit)} | ${p.sales} ventas`
      ),
      "===================================",
      `Total ventas del día: ${daySales.length}`,
      "===================================",
    ].join("\n");
    w.document.write(`<pre style="font-family:monospace;font-size:13px;padding:20px">${lines}</pre>`);
    w.document.close();w.print();
  };

  return(
    <div style={T.page} className="fade">
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",flexWrap:"wrap",gap:10}}>
        <div>
          <h1 style={{fontSize:22,fontWeight:800,color:"#e2eaf8"}}>Cierre de Caja</h1>
          <p style={{fontSize:12,color:"#3a4a60",marginTop:2}}>Resumen diario · Conciliación por método de pago</p>
        </div>
        <div style={{display:"flex",gap:8,alignItems:"center"}}>
          <input type="date" value={selDate} onChange={e=>setSelDate(e.target.value)}
            style={{...T.input,width:160}}/>
          <button style={T.btnPri} className="btn-anim" onClick={printCierre}>🖨️ Imprimir</button>
        </div>
      </div>

      {/* KPIs */}
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(150px,1fr))",gap:12}}>
        {[
          {label:"Ventas",        value:fmtUSD(totalRev),   sub:fmtBS(totalRev,rate),   accent:"#3b82f6"},
          {label:"Descuentos",    value:fmtUSD(totalDisc),  sub:`${daySales.filter(s=>s.discountAmt>0).length} ventas`,accent:"#f87171"},
          {label:"Costo Mercancía",value:fmtUSD(totalCOGS), sub:fmtBS(totalCOGS,rate),  accent:"#a78bfa"},
          {label:"Ganancia Bruta",value:fmtUSD(totalProfit),sub:fmtBS(totalProfit,rate), accent:"#34d399"},
          {label:"Gastos",        value:fmtUSD(totalExp),   sub:fmtBS(totalExp,rate),   accent:"#f59e0b"},
          {label:"Ganancia Neta", value:fmtUSD(netP),       sub:fmtBS(netP,rate),       accent:netP>=0?"#10b981":"#ef4444"},
        ].map((k,i)=>(
          <div key={i} style={T.kpi(k.accent)}>
            <div style={T.cardTitle}>{k.label}</div>
            <div style={{fontSize:18,fontWeight:800,color:k.accent,lineHeight:1}}>{k.value}</div>
            <div style={{fontSize:10,color:"#3a4a60",marginTop:4}}>{k.sub}</div>
          </div>
        ))}
      </div>

      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:14}}>
        {/* By payment method */}
        <div style={T.card}>
          <div style={T.cardTitle}>💳 Efectivo y Transferencias a Conciliar</div>
          {PAY_METHODS.map(m=>{
            const d=byMethod[m];
            if(!d.count)return null;
            const methodColors={"Efectivo USD":"#34d399","Efectivo Bs.":"#a78bfa","Zelle":"#3b82f6","Pago Móvil":"#06b6d4","Binance/USDT":"#f59e0b","Otro":"#8b9ab0"};
            const mc=methodColors[m]||"#8b9ab0";
            return(
              <div key={m} style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"10px 0",borderBottom:"1px solid #0d1220"}}>
                <div>
                  <span style={{fontSize:13,fontWeight:600,color:"#dde3ee"}}>{m}</span>
                  <div style={{fontSize:10,color:"#3a4a60",marginTop:1}}>{d.count} venta{d.count>1?"s":""}</div>
                </div>
                <div style={{textAlign:"right"}}>
                  <div style={{fontWeight:800,color:mc,fontSize:15}}>{fmtUSD(d.total)}</div>
                  {rate&&<div style={{fontSize:10,color:"#7dd3fc"}}>{fmtBS(d.total,rate)}</div>}
                </div>
              </div>
            );
          })}
          {daySales.length===0&&<div style={T.empty}>Sin ventas en esta fecha</div>}
        </div>

        {/* By partner */}
        <div style={T.card}>
          <div style={T.cardTitle}>👤 Por Socio</div>
          {byPartner.map((p,i)=>(
            <div key={p.name} style={{padding:"10px 0",borderBottom:"1px solid #0d1220"}}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
                <div style={{display:"flex",alignItems:"center",gap:8}}>
                  <div style={{width:8,height:8,borderRadius:"50%",background:P_COLORS[i]||"#8b949e"}}/>
                  <span style={{fontSize:13,fontWeight:600,color:"#b8c3d8"}}>{p.name}</span>
                </div>
                <div style={{textAlign:"right"}}>
                  <div style={{color:P_COLORS[i],fontWeight:700}}>{fmtUSD(p.total)}</div>
                  {rate&&<div style={{fontSize:10,color:"#7dd3fc"}}>{fmtBS(p.total,rate)}</div>}
                </div>
              </div>
              <div style={{fontSize:10,color:"#3a4a60",marginTop:3,paddingLeft:16}}>
                {p.sales} ventas · Profit: <span style={{color:"#34d399"}}>{fmtUSD(p.profit)}</span>
                {rate&&<span style={{color:"#34d399",opacity:.7}}> ({fmtBS(p.profit,rate)})</span>}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* All sales of the day */}
      <div style={T.card}>
        <div style={T.cardTitle}>Ventas del Día ({daySales.length})</div>
        {daySales.length===0?<div style={T.empty}>Sin ventas en esta fecha</div>:(
          <div style={{overflowX:"auto"}}>
            <table>
              <thead><tr>{["Hora","Artículos","Método","Total USD","Total Bs.","Descuento","Profit","Socio"].map(h=><th key={h} style={T.th}>{h}</th>)}</tr></thead>
              <tbody>
                {[...daySales].sort((a,b)=>new Date(a.date)-new Date(b.date)).map(s=>{
                  const c=(s.items||[]).reduce((a,i)=>a+(i.costUSD||0)*i.qty,0);
                  const pr=(s.total||0)-c;
                  return(
                    <tr key={s.id} className="hvr">
                      <td style={T.td}>{new Date(s.date).toLocaleTimeString("es-VE",{hour:"2-digit",minute:"2-digit"})}</td>
                      <td style={T.td}>{s.items?.map(i=>`${i.name}×${i.qty}`).join(", ")}</td>
                      <td style={T.td}>{s.payMethod?<span style={{background:"rgba(59,130,246,.1)",color:"#60a5fa",border:"1px solid rgba(59,130,246,.2)",borderRadius:5,padding:"2px 7px",fontSize:11,fontWeight:600}}>{s.payMethod}</span>:"—"}</td>
                      <td style={{...T.td,color:"#3b82f6",fontWeight:700}}>{fmtUSD(s.total)}</td>
                      <td style={{...T.td,color:"#7dd3fc",fontSize:11}}>{fmtBS(s.total,s.bcvRate||rate)}</td>
                      <td style={T.td}>{s.discountAmt>0?<span style={{color:"#f87171"}}>-{fmtUSD(s.discountAmt)}</span>:"—"}</td>
                      <td style={{...T.td,color:pr>=0?"#34d399":"#ef4444",fontWeight:600}}>{fmtUSD(pr)}</td>
                      <td style={T.td}><span style={{color:P_COLORS[partners.indexOf(s.partner)]||"#8b949e",fontWeight:600}}>{s.partner}</span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
//  CONFIG PAGE
// ═══════════════════════════════════════════════════════════════════════════
function ConfigPage({partners,setPartners,inventory,sales,expenses,setInventory,setSales,setExpenses,bcv,pins,setPins,activePartner}){
  const [p0,setP0]=useState(partners[0]);const [p1,setP1]=useState(partners[1]);const [saved,setSaved]=useState(false);
  const [pin0,setPin0]=useState(pins[partners[0]]||"");
  const [pin1,setPin1]=useState(pins[partners[1]]||"");
  const [pinSaved,setPinSaved]=useState(false);
  const savePartners=()=>{setPartners([p0||"Socio A",p1||"Socio B"]);setSaved(true);setTimeout(()=>setSaved(false),2000);};
  const savePins=()=>{
    if((pin0&&pin0.length!==4)||(pin1&&pin1.length!==4))return alert("El PIN debe ser exactamente 4 dígitos");
    const newPins={[p0||partners[0]]:pin0||pins[partners[0]]||"1234",[p1||partners[1]]:pin1||pins[partners[1]]||"5678"};
    setPins(newPins);setPinSaved(true);setTimeout(()=>setPinSaved(false),2000);
  };
  const exportBackup=()=>{
    const data=JSON.stringify({inventory,sales,expenses,partners,exportedAt:new Date().toISOString()},null,2);
    const a=document.createElement("a");a.href="data:application/json;charset=utf-8,"+encodeURIComponent(data);a.download=`odin_backup_${today()}.json`;a.click();
  };
  const importBackup=e=>{
    const file=e.target.files[0];if(!file)return;
    const reader=new FileReader();
    reader.onload=ev=>{try{const d=JSON.parse(ev.target.result);if(d.inventory)setInventory(d.inventory);if(d.sales)setSales(d.sales);if(d.expenses)setExpenses(d.expenses);if(d.partners)setPartners(d.partners);alert("✓ Backup restaurado");}catch{alert("Error: archivo inválido");}};
    reader.readAsText(file);
  };
  const clearAll=()=>{if(confirm("⚠ ¿Eliminar TODOS los datos?"))if(confirm("Confirma — se borrarán ventas, inventario y gastos.")){setInventory([]);setSales([]);setExpenses([]);alert("Datos eliminados.");}};

  return(
    <div style={T.page} className="fade">
      <h1 style={{fontSize:22,fontWeight:800,color:"#e2eaf8"}}>Configuración</h1>
      <div style={T.card}>
        <div style={T.cardTitle}>Nombres de Socios</div>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12,marginBottom:12}}>
          {[[p0,setP0,P_COLORS[0],"Socio 1"],[p1,setP1,P_COLORS[1],"Socio 2"]].map(([val,setVal,color,lbl],i)=>(
            <div key={i}><label style={{...T.label,color}}>{lbl}</label><input style={{...T.input,borderColor:color+"44"}} value={val} onChange={e=>setVal(e.target.value)} placeholder={lbl}/></div>
          ))}
        </div>
        <button style={T.btnPri} className="btn-anim" onClick={savePartners}>{saved?"✓ Guardado":"Guardar Nombres"}</button>
      </div>

      {/* PIN Management */}
      <div style={T.card}>
        <div style={T.cardTitle}>🔐 PINs de Acceso</div>
        <p style={{fontSize:12,color:"#5a6a85",marginBottom:14,lineHeight:1.6}}>Cada socio tiene su propio PIN de 4 dígitos para acceder a la app. Solo administradores deben cambiar estos PINs.</p>
        {activePartner!==partners[0]&&activePartner!==partners[1]&&<div style={{fontSize:11,color:"#f59e0b",marginBottom:10}}>⚠ Solo el socio activo puede ver esta sección</div>}
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12,marginBottom:12}}>
          {[[p0||partners[0],pin0,setPin0,P_COLORS[0]],[p1||partners[1],pin1,setPin1,P_COLORS[1]]].map(([name,val,setVal,color],i)=>(
            <div key={i}>
              <label style={{...T.label,color}}>{name} — PIN</label>
              <input style={{...T.input,borderColor:color+"44",letterSpacing:4,fontFamily:"'JetBrains Mono',monospace",fontSize:18}}
                type="password" maxLength={4} inputMode="numeric" pattern="[0-9]*"
                value={val} onChange={e=>setVal(e.target.value.replace(/\D/g,"").slice(0,4))}
                placeholder="••••"/>
              <div style={{fontSize:10,color:"#3a4a60",marginTop:3}}>PIN actual: {pins[partners[i]]?"configurado":"no configurado"}</div>
            </div>
          ))}
        </div>
        <button style={T.btnPri} className="btn-anim" onClick={savePins}>{pinSaved?"✓ PINs Guardados":"Guardar PINs"}</button>
        <div style={{fontSize:10,color:"#3a4a60",marginTop:8}}>Los PINs son de 4 dígitos numéricos. PIN por defecto: Socio 1 = 1234, Socio 2 = 5678. Cámbialos inmediatamente.</div>
      </div>

      <div style={T.card}>
        <div style={T.cardTitle}>Tasa BCV</div>
        <div style={{fontSize:13,color:"#b8c3d8"}}>{bcv.loading?"Consultando…":bcv.rate?<>Tasa hoy: <strong style={{color:"#34d399"}}>Bs. {bcv.rate.toLocaleString("es-VE",{minimumFractionDigits:2})} / USD</strong> — fuente: <span style={T.code}>ve.dolarapi.com</span></>:"Sin conexión."}</div>
        <div style={{fontSize:11,color:"#3a4a60",marginTop:6}}>Se actualiza una vez al día. Cada venta guarda la tasa del momento para el historial contable. El sistema registra la tasa cuando preciaste cada producto para detectar drift de inflación.</div>
      </div>
      <div style={T.card}>
        <div style={T.cardTitle}>Respaldo de Datos</div>
        <div style={{fontSize:12,color:"#3a4a60",marginBottom:14,lineHeight:1.7}}>Los datos se guardan automáticamente. Exporta un backup JSON periódicamente y guárdalo en Google Drive o tu computador. El backup incluye inventario, historial de precios, ventas y gastos completos.</div>
        <div style={{display:"flex",gap:10,flexWrap:"wrap",alignItems:"center"}}>
          <button style={T.btnPri} className="btn-anim" onClick={exportBackup}>⬇ Exportar Backup JSON</button>
          <label style={{...T.btnSec,display:"inline-flex",alignItems:"center",gap:6,cursor:"pointer"}}>⬆ Importar Backup<input type="file" accept=".json" onChange={importBackup} style={{display:"none"}}/></label>
        </div>
        <div style={{marginTop:10,fontSize:11,color:"#3a4a60"}}>{inventory.length} artículos · {sales.length} ventas · {expenses.length} gastos</div>
      </div>
      <div style={{...T.card,borderColor:"rgba(239,68,68,.2)"}}>
        <div style={{...T.cardTitle,color:"#ef4444"}}>Zona de Peligro</div>
        <button style={T.btnRed} onClick={clearAll}>🗑 Borrar Todos los Datos</button>
      </div>
    </div>
  );
}