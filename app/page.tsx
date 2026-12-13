"use client";

import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";

type Service = "Food" | "Grocery" | "Vegetables" | "Mart" | "Medicine" | "Meat" | "Bike Taxi" | "Parcel";
type Product = { id:string; service:Service; vendor:string; name:string; description:string; image_url:string|null; price:number; mrp:number|null; unit:string|null; category:string; prescription_required?:boolean; stock:number; rating:number; eta:string };
type Order = { id:string; reference:string; service:Service; source?:"food"|"service"; vendor:string; vendor_id:string; customer:string; customer_id:string; partner:string|null; partner_id:string|null; status:string; total:number; details:Record<string,unknown>; created_at:string; updated_at:string };
type Offer = { id:string;vendor_id:string;vendor:string;title:string;code:string;discount_percent:number;min_order:number;active:number;created_at:string;updated_at:string };
type PlatformUser = { id:string;email:string;name:string;role:string;status:string;mustChangePassword?:boolean;created_at?:string };
type PageMeta = { page:number; limit:number; total:number; hasMore:boolean };
type Snapshot = { actor:PlatformUser; products:Product[]; orders:Order[]; offers:Offer[]; services:{service:Service;enabled:number}[]; pricing:{service:Service;base_fare:number;per_km:number;platform_fee:number}[]; settings:Record<string,string>; users:PlatformUser[]; auditLogs:Record<string,unknown>[]; pagination?:{orders:PageMeta;products:PageMeta} };
type ApiResult = { success:boolean; data?:Snapshot; error?:{code?:string;message:string}; message?:string|null };
type ErrorState = { code:string; message:string };
type SnapshotQuery = { ordersPage?:number; productsPage?:number };

const adminNav:string[] = ["Dashboard","Live Orders","Live Operations","Orders","Rides","Parcels","Vendors","Delivery Partners","Telecallers","Customers","Catalog","Banners","Discounts & Pricing","Automation","Finance","Support","Reports","Settings"];
function adminPageFromHash(){
  if(typeof window==="undefined")return "Dashboard";
  try{
    const page=decodeURIComponent(window.location.hash.slice(1));
    return adminNav.includes(page)?page:"Dashboard";
  }catch{return "Dashboard";}
}
const telecallerNav:string[] = ["Orders","Live Orders"];
const commerce:Service[] = ["Food","Grocery","Vegetables","Mart","Medicine","Meat"];
const allServices:Service[] = ["Food","Grocery","Vegetables","Mart","Medicine","Meat","Bike Taxi","Parcel"];
/** Catalog services shown in admin (Food menus live under Vendors). */
const CATALOG_SERVICES:Service[] = ["Food","Grocery","Vegetables","Mart","Medicine","Meat"];
const money = (value:number) => `₹${Math.round(value).toLocaleString("en-IN")}`;
const label = (value:string) => value.replaceAll("_"," ").toLowerCase().replace(/\b\w/g,(x)=>x.toUpperCase());
const terminalStatuses=["DELIVERED","COMPLETED","CANCELLED","CANCELLED_BY_CUSTOMER","CANCELLED_BY_ADMIN","VENDOR_REJECTED","AUTO_CANCELLED","EXPIRED"];
type CatalogProduct = { id:string; service:string; vendorName:string; name:string; description:string; imageUrl:string|null; price:number; mrp:number|null; unit:string|null; category:string; prescriptionRequired:boolean; stock:number; rating:number; eta:string };
type CatalogCategory = { id:string|null; service:string; key:string; label:string; imageUrl:string|null; sortOrder?:number };
type CatalogServiceCategory = { id:string|null; service?:string; key?:string; label?:string|null; imageUrl?:string|null; sortOrder?:number };
type CatalogServiceChoice = { key:string; label:string };
const catalogServiceKey=(category:CatalogServiceCategory)=>{
  const raw=category.service??category.key??category.label??"";
  const normalize=(value:string)=>value.trim().toLowerCase().replace(/[ _-]+/g,"");
  return CATALOG_SERVICES.find((service)=>normalize(service)===normalize(raw))??raw;
};
const catalogCategoryLabel=(category:{label?:string|null;key?:string|null;service?:string|null})=>{
  const raw=category.label?.trim()||category.key?.trim()||category.service?.trim();
  return raw?raw.replace(/[_-]+/g," ").toLowerCase().replace(/\b\w/g,(c)=>c.toUpperCase()):"Unnamed category";
};
function catalogCategoryIcon(value:string){
  const name=value.toLowerCase();
  if(/vegetable|produce|leaf|greens/.test(name))return "🥬";
  if(/medicine|pharmacy|health|tablet/.test(name))return "💊";
  if(/meat|beef|fish|sea.?food/.test(name))return "🥩";
  if(/baby|infant|child/.test(name))return "🍼";
  if(/feminine|hygiene|personal care/.test(name))return "🌸";
  if(/puja|pooja|worship/.test(name))return "🪔";
  if(/grocery|atta|grain|rice|flour/.test(name))return "🛒";
  if(/mart|store/.test(name))return "🧺";
  return "📦";
}

function detail(order:Order,key:string,fallback="—"){const value=order.details[key];return typeof value==="string"||typeof value==="number"?String(value):fallback;}
function orderSummary(order:Order){const items=Array.isArray(order.details.items)?order.details.items as {name?:string;qty?:number}[]:[];if(items.length)return items.map((x)=>`${x.qty||1}× ${x.name||"Item"}`).join(", ");return order.service==="Parcel"?detail(order,"packageType","Parcel"): `${detail(order,"distance","4.2")} km trip`;}

function Brand(){ return <div className="brand"><Image src="/goocart-logo.png" alt="Goocart" width={960} height={161} priority style={{height:26,width:"auto"}}/></div>; }
function Status({value}:{value:string}){ return <span className={`status status-${value.toLowerCase()}`}>● {label(value)}</span>; }
function Empty({title,copy}:{title:string;copy:string}){ return <div className="empty-state"><i>g</i><h3>{title}</h3><p>{copy}</p></div>; }

function EyeIcon(){return <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8Z"/><circle cx="12" cy="12" r="3"/></svg>;}
function EyeOffIcon(){return <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17.94 17.94A10.94 10.94 0 0 1 12 20c-7 0-11-8-11-8a20.3 20.3 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a20.28 20.28 0 0 1-2.16 3.19M14.12 14.12a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>;}

function PasswordField({label:fieldLabel,value,onChange,minLength=8}:{label:string;value:string;onChange:(value:string)=>void;minLength?:number}){
  const [visible,setVisible]=useState(false);
  return <label>{fieldLabel}<div className="password-field">
    <input required minLength={minLength} type={visible?"text":"password"} value={value} onChange={(e)=>onChange(e.target.value)}/>
    <button type="button" className="password-toggle" onClick={()=>setVisible(!visible)} aria-label={visible?"Hide password":"Show password"}>{visible?<EyeOffIcon/>:<EyeIcon/>}</button>
  </div></label>;
}

// Downscales + JPEG-compresses an uploaded image in the browser before it
// ever leaves the device, so a phone photo doesn't blow past the server's
// request body limit — images are stored as base64 directly in MongoDB
// (no external image host wired up), so keeping them small matters.
function compressImageFile(file: File, maxDimension = 900, quality = 0.72): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read this file."));
    reader.onload = () => {
      const img = new window.Image();
      img.onerror = () => reject(new Error("Could not read this image."));
      img.onload = () => {
        const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        if (!ctx) return reject(new Error("Image compression is not supported in this browser."));
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function ImageUploadField({label:fieldLabel,value,onChange}:{label:string;value:string;onChange:(value:string)=>void}){
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const pick=async(e:React.ChangeEvent<HTMLInputElement>)=>{
    const file=e.target.files?.[0];
    e.target.value="";
    if(!file)return;
    setBusy(true);setError("");
    try{onChange(await compressImageFile(file));}
    catch(err){setError(err instanceof Error?err.message:"Could not process this image.");}
    finally{setBusy(false);}
  };
  return <label>{fieldLabel}<div className="image-upload-field">
    {value?<img src={value} alt="" className="image-upload-preview"/>:<div className="image-upload-preview image-upload-empty">No image</div>}
    <div className="image-upload-controls">
      <input type="file" accept="image/*" onChange={(e)=>void pick(e)} disabled={busy}/>
      {value&&<button type="button" className="secondary" onClick={()=>onChange("")}>Remove</button>}
    </div>
  </div>{busy&&<small className="muted-note">Processing image…</small>}{error&&<p className="auth-error">{error}</p>}</label>;
}

function useGoocart(){
  const [state,setState] = useState<Snapshot|null>(null); const [busy,setBusy] = useState(false); const [toast,setToast] = useState(""); const [error,setError] = useState<ErrorState|null>(null);
  const [pages,setPages] = useState<SnapshotQuery>({ordersPage:1,productsPage:1});
  // Overlapping polls were exhausting the Mongo connection pool: a slow
  // /api/goocart (~90s timeout) plus a 5s interval stacked dozens of in-flight
  // requests and turned a blip into cascading 500s. Skip while one is running,
  // and stop polling entirely once we know the session is unauthenticated.
  const inFlight = useRef(false);
  const canPoll = useRef(false);
  const pagesRef = useRef(pages);
  pagesRef.current = pages;
  const load = useCallback(async(silent=false, override?:SnapshotQuery)=>{
    if(inFlight.current) return;
    inFlight.current = true;
    const q = {...pagesRef.current, ...override};
    try{
      if(!silent)setBusy(true);
      const params = new URLSearchParams({
        ordersPage:String(q.ordersPage??1),
        ordersLimit:"40",
        productsPage:String(q.productsPage??1),
        productsLimit:"40",
      });
      const res=await fetch(`/api/goocart?${params}`,{cache:"no-store"});
      const json=await res.json() as ApiResult;
      if(!json.success||!json.data){
        // Backends may use different error codes for an expired session.
        // Trust the HTTP status as well so a 401 always returns to sign-in.
        const code=res.status===401?"AUTH_REQUIRED":json.error?.code||"UNKNOWN";
        if(code==="AUTH_REQUIRED") canPoll.current=false;
        setError({code,message:json.error?.message||"Unable to load Goocart"});
        return;
      }
      canPoll.current=true;
      setState(json.data);
      setError(null);
    }catch(e){
      setError({code:"NETWORK_ERROR",message:e instanceof Error?e.message:"Unable to load Goocart"});
    }finally{
      inFlight.current=false;
      if(!silent)setBusy(false);
    }
  },[]);
  const setOrdersPage = useCallback((page:number)=>{ setPages((p)=>({...p,ordersPage:page})); void load(false,{ordersPage:page}); },[load]);
  const setProductsPage = useCallback((page:number)=>{ setPages((p)=>({...p,productsPage:page})); void load(false,{productsPage:page}); },[load]);
  useEffect(()=>{
    void load();
    const timer=setInterval(()=>{ if(canPoll.current) void load(true); },10_000);
    return()=>{clearInterval(timer);};
  },[load]);
  const act=useCallback(async(body:Record<string,unknown>)=>{try{setBusy(true);const res=await fetch("/api/goocart",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body)});const json=await res.json() as ApiResult;if(!json.success||!json.data)throw new Error(json.error?.message||"Action failed");setState(json.data);setToast(json.message||"Updated");setTimeout(()=>setToast(""),2800);return true;}catch(e){setToast(e instanceof Error?e.message:"Action failed");setTimeout(()=>setToast(""),3500);return false;}finally{setBusy(false);}},[]);
  return {state,busy,toast,error,act,retry:load,pages,setOrdersPage,setProductsPage};
}

async function logout(){await fetch("/api/auth/logout",{method:"POST"});window.location.reload();}

function AuthGate({onAuthenticated}:{onAuthenticated:()=>void}){
  const [isSignup,setIsSignup]=useState(false);
  const [name,setName]=useState(""); const [email,setEmail]=useState(""); const [password,setPassword]=useState("");
  const [busy,setBusy]=useState(false); const [error,setError]=useState("");

  const submitPassword=async(e:React.FormEvent)=>{e.preventDefault();setBusy(true);setError("");
    try{const res=await fetch(isSignup?"/api/auth/signup":"/api/auth/login",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(isSignup?{email,password,name}:{email,password})});const json=await res.json() as ApiResult;if(!json.success)throw new Error(json.error?.message||"Something went wrong");onAuthenticated();}
    catch(e){setError(e instanceof Error?e.message:"Something went wrong");}finally{setBusy(false);}};

  return <main className="auth-gate">
    <Brand/>
    <h1>{isSignup?"Create your account":"Sign in to Goocart Admin"}</h1>
    <p className="auth-subtitle">The operations console for the Goocart platform. Customer, vendor and delivery partner accounts use the Goocart mobile apps instead.</p>
    <form className="auth-form" onSubmit={(e)=>void submitPassword(e)}>
      {isSignup&&<label>Full name<input required minLength={2} value={name} onChange={(e)=>setName(e.target.value)}/></label>}
      <label>Email<input required type="email" value={email} onChange={(e)=>setEmail(e.target.value)}/></label>
      <PasswordField label="Password" value={password} onChange={setPassword}/>
      {error&&<p className="auth-error">{error}</p>}
      <button className="primary" disabled={busy}>{busy?"Please wait...":isSignup?"Create account":"Sign in"}</button>
    </form>
    <button className="auth-switch" onClick={()=>{setIsSignup(!isSignup);setError("");}}>{isSignup?"Already have an account? Sign in":"New to Goocart? Create an account"}</button>
  </main>;
}

function Shell({page,setPage,children,state,nav=adminNav,eyebrow="ADMIN PORTAL"}:{page:string;setPage:(x:string)=>void;children:React.ReactNode;state:Snapshot;nav?:string[];eyebrow?:string}){return <div className="workspace"><aside><Brand/><small>{eyebrow}</small><nav>{nav.map((x)=><button className={page===x?"active":""} onClick={()=>setPage(x)} key={x}><i>{x[0]}</i>{x}</button>)}</nav><div className="profile"><b>{state.actor.name.slice(0,2).toUpperCase()}</b><span>{state.actor.name}<small>{label(state.actor.role)}</small></span></div></aside><main><header><span><small>JANGAREDDIGUDEM • LIVE</small><h1>{page}</h1></span><div><button className="signout-link" onClick={()=>void logout()}>Sign out</button></div></header>{children}</main></div>}
function Kpis({items}:{items:[string,string,string][]}){return <section className="kpis">{items.map((x)=><article key={x[1]}><small>{x[1]}</small><strong>{x[0]}</strong><em>{x[2]}</em></article>)}</section>}
function OrdersTable({orders,act,busy,reload}:{orders:Order[];act:(x:Record<string,unknown>)=>Promise<boolean>;busy:boolean;reload?:()=>void}){
  const [expanded,setExpanded]=useState<string|null>(null);
  return <div className="ops-table"><div className="ops-row ops-head"><span>REFERENCE</span><span>DETAILS</span><span>STATUS</span><span>VALUE</span><span>ACTION</span></div>{orders.map((o)=><div key={o.id}>
    <div className="ops-row"><b>{o.reference}</b><span>{o.vendor}<small>{o.service} • {orderSummary(o)}</small></span><Status value={o.status}/><strong>{money(o.total)}</strong><div className="row-actions">{o.source==="food"&&<button className="secondary" onClick={()=>setExpanded(expanded===o.id?null:o.id)}>{expanded===o.id?"Close":"Manage"}</button>}<OrderAction order={o} act={act} busy={busy}/></div></div>
    {expanded===o.id&&o.source==="food"&&<AdminOrderDetail orderId={o.id} liveOrder={toAdminLiveOrder(o)} act={act} busy={busy} onChanged={()=>{setExpanded(null);reload?.();}}/>}
  </div>)}{!orders.length&&<Empty title="No matching work" copy="New activity will appear here automatically."/>}</div>;
}
function toAdminLiveOrder(order:Order):AdminLiveOrder{return {id:order.id,orderNumber:order.reference,customerName:order.customer,restaurantName:order.vendor,status:order.status,total:order.total,paymentStatus:"UNKNOWN",deliveryOfferStatus:order.partner?"ASSIGNED":"NONE",partner:order.partner?{id:order.partner_id??"",name:order.partner,phone:null,latitude:null,longitude:null,locationUpdatedAt:null}:null,createdAt:order.created_at,estimatedDeliveryMinutes:0};}
function OrderAction({order,act,busy}:{order:Order;act:(x:Record<string,unknown>)=>Promise<boolean>;busy:boolean}){if(terminalStatuses.includes(order.status))return null;return <button className="danger" disabled={busy} onClick={()=>void act({action:"order.transition",id:order.id,to:"CANCELLED_BY_ADMIN"})}>Cancel</button>;}

function ServiceOrdersTable({orders,act,busy,reload}:{orders:Order[];act:(x:Record<string,unknown>)=>Promise<boolean>;busy:boolean;reload:()=>void}){
  const [partners,setPartners]=useState<PhonePartner[]>([]);
  const [selected,setSelected]=useState<Record<string,string>>({});
  const [assigning,setAssigning]=useState<string|null>(null);
  const [error,setError]=useState("");
  const loadPartners=useCallback(async()=>{try{const result=await adminApi<{partners:PhonePartner[]}>("/partners");setPartners(result.partners);setError("");}catch(e){setError(e instanceof Error?e.message:"Could not load delivery partners");}},[]);
  useEffect(()=>{let cancelled=false;const load=async()=>{try{const result=await adminApi<{partners:PhonePartner[]}>("/partners");if(!cancelled)setPartners(result.partners);}catch(e){if(!cancelled)setError(e instanceof Error?e.message:"Could not load delivery partners");}};void load();const timer=setInterval(()=>void load(),8000);return()=>{cancelled=true;clearInterval(timer);};},[]);
  const available=partners.filter((partner)=>partner.status==="ACTIVE"&&partner.partnerApprovalStatus==="APPROVED"&&partner.partnerOnline&&!partner.partnerBusy);
  const assign=async(order:Order)=>{
    const partnerId=selected[order.id];if(!partnerId)return;
    setAssigning(order.id);setError("");
    try{
      await adminApi(`/service-orders/${order.id}/assign-partner`,{method:"POST",body:JSON.stringify({partnerId})});
      setSelected((current)=>({...current,[order.id]:""}));
      await loadPartners();
      reload();
    }catch(e){setError(e instanceof Error?e.message:"Could not assign rider");}
    finally{setAssigning(null);}
  };
  return <>
    {error&&<p className="auth-error">{error}</p>}
    <div className="ops-table">
      <div className="ops-row ops-head"><span>REFERENCE</span><span>DETAILS</span><span>STATUS</span><span>VALUE</span><span>RIDER / ACTION</span></div>
      {orders.map((order)=><div className="ops-row" key={order.id}>
        <b>{order.reference}</b><span>{order.customer}<small>{order.service} • {orderSummary(order)}</small></span><Status value={order.status}/><strong>{money(order.total)}</strong>
        <div className="row-actions" style={{display:"grid",gap:6}}>
          {order.partner_id?<span>{order.partner||"Rider assigned"}</span>:order.status==="READY_FOR_PICKUP"?<>
            <select aria-label={`Choose rider for ${order.reference}`} disabled={!available.length||assigning===order.id} value={selected[order.id]??""} onChange={(event)=>setSelected((current)=>({...current,[order.id]:event.target.value}))}>
              <option value="">{available.length?"Select online rider…":"No available riders"}</option>
              {available.map((partner)=><option key={partner.id} value={partner.id}>{partner.name}{partner.phone?` · ${partner.phone}`:""}</option>)}
            </select>
            <button className="primary" disabled={!selected[order.id]||assigning===order.id} onClick={()=>void assign(order)}>{assigning===order.id?"Assigning…":"Assign rider"}</button>
          </>:<span>Waiting for pickup</span>}
          {!terminalStatuses.includes(order.status)&&<button className="danger" disabled={busy} onClick={()=>void act({action:"order.transition",id:order.id,to:"CANCELLED_BY_ADMIN"})}>Cancel</button>}
        </div>
      </div>)}
      {!orders.length&&<Empty title="No matching work" copy="New ride and parcel requests will appear here."/>}
    </div>
    {orders.some((order)=>order.status==="READY_FOR_PICKUP"&&!order.partner_id)&&!available.length&&<p className="muted-note">Requests stay unassigned until an active, approved rider is online and available.</p>}
  </>;
}

function Pager({meta,onPage,busy}:{meta?:PageMeta;onPage:(page:number)=>void;busy:boolean}){
  if(!meta||meta.total<=meta.limit) return null;
  const pages=Math.max(1,Math.ceil(meta.total/meta.limit));
  return <div className="row-actions" style={{marginTop:12,gap:8,display:"flex",alignItems:"center"}}>
    <button className="secondary" disabled={busy||meta.page<=1} onClick={()=>onPage(meta.page-1)}>Previous</button>
    <small className="muted-note">Page {meta.page} of {pages} · {meta.total} total</small>
    <button className="secondary" disabled={busy||!meta.hasMore} onClick={()=>onPage(meta.page+1)}>Next</button>
  </div>;
}
function Admin({state,act,busy,setOrdersPage,reload}:{state:Snapshot;act:(x:Record<string,unknown>)=>Promise<boolean>;busy:boolean;setOrdersPage:(page:number)=>void;reload:()=>void}){
  const [page,setPageState]=useState("Dashboard");
  useEffect(()=>{
    setPageState(adminPageFromHash());
    const handlePopState=()=>setPageState(adminPageFromHash());
    window.addEventListener("popstate",handlePopState);
    return()=>window.removeEventListener("popstate",handlePopState);
  },[]);
  const setPage=useCallback((nextPage:string)=>{
    if(!adminNav.includes(nextPage)||nextPage===page)return;
    window.history.pushState({adminPage:nextPage},"",`#${encodeURIComponent(nextPage)}`);
    setPageState(nextPage);
  },[page]);
  const orders=state.orders;const ordersMeta=state.pagination?.orders;const gmv=orders.reduce((s,x)=>s+x.total,0);const active=orders.filter((x)=>!terminalStatuses.includes(x.status));const rides=orders.filter((x)=>x.service==="Bike Taxi");const parcels=orders.filter((x)=>x.service==="Parcel");const orderCount=ordersMeta?.total??orders.length;return <Shell page={page} setPage={setPage} state={state}>{page==="Dashboard"&&<><div className="overview"><span><small>Command center</small><h2>Operations at a glance.</h2></span><b>LIVE DATA · AUTO REFRESH 10 SEC</b></div><Kpis items={[[money(gmv),"Page GMV","This page"],[String(orderCount),"Total orders & jobs","All pages"],[String(active.length),"Active on page","Now"],[String(state.services.filter((x)=>x.enabled).length),"Enabled services","of 7"]]}/>
<section className="panel"><div><span><h2>Live operations</h2><small>Live database feed · refreshes every 10 seconds</small></span><button className="secondary" disabled={busy} onClick={reload}>Refresh now</button></div><OrdersTable orders={active.slice(0,7)} act={act} busy={busy} reload={reload}/></section></>}{page==="Live Orders"&&<AdminLiveOrders act={act} busy={busy}/>}{page==="Orders"&&<AdminOrdersPage orders={orders} ordersMeta={ordersMeta} act={act} busy={busy} setOrdersPage={setOrdersPage} reload={reload}/>}
{page==="Live Operations"&&<WorkspacePage eyebrow="REALTIME OPERATIONS" title="Live Operations" copy="Live database feed · refreshes every 10 seconds. Manage food orders and intervene when needed."><OrdersTable orders={active} act={act} busy={busy} reload={reload}/><Pager meta={ordersMeta} onPage={setOrdersPage} busy={busy}/></WorkspacePage>}{page==="Rides"&&<WorkspacePage eyebrow="RIDE ENGINE" title="Bike taxi" copy="Ride requests, driver assignments and completions."><ServiceOrdersTable orders={rides} act={act} busy={busy} reload={reload}/><Pager meta={ordersMeta} onPage={setOrdersPage} busy={busy}/></WorkspacePage>}{page==="Parcels"&&<WorkspacePage eyebrow="PARCEL ENGINE" title="Parcel operations" copy="Parcel requests, driver assignments and completions."><ServiceOrdersTable orders={parcels} act={act} busy={busy} reload={reload}/><Pager meta={ordersMeta} onPage={setOrdersPage} busy={busy}/></WorkspacePage>}{page==="Catalog"&&<AdminCatalog act={act} busy={busy}/>} {page==="Banners"&&<AdminBanners/>} {page==="Discounts & Pricing"&&<AdminDiscounts/>} {page==="Automation"&&<AdminAutomation/>} {page==="Settings"&&<AdminSettings state={state} act={act}/>} {page==="Finance"&&<AdminFinance/>} {page==="Vendors"&&<AdminVendors/>} {page==="Delivery Partners"&&<AdminPartners/>} {page==="Telecallers"&&<AdminTelecallers/>} {page==="Customers"&&<AdminCustomers/>} {page==="Support"&&<AdminSupport/>} {page==="Reports"&&<StatsPage title="Performance reports" stats={allServices.map((x)=>{const rows=orders.filter((o)=>o.service===x);return [x,`${rows.length} orders • ${money(rows.reduce((s,o)=>s+o.total,0))}`];})}/>}</Shell>}

function ForcePasswordChange({onDone}:{onDone:()=>void}){
  const [currentPassword,setCurrentPassword]=useState("");
  const [newPassword,setNewPassword]=useState("");
  const [confirmPassword,setConfirmPassword]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const submit=async(e:React.FormEvent)=>{
    e.preventDefault();setError("");
    if(newPassword.length<8){setError("New password must be at least 8 characters.");return;}
    if(newPassword!==confirmPassword){setError("New password and confirmation do not match.");return;}
    if(newPassword===currentPassword){setError("Choose a password different from the temporary one.");return;}
    setBusy(true);
    try{
      const res=await fetch("/api/auth/password/change",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({currentPassword,newPassword})});
      const json=await res.json() as ApiResult;
      if(!json.success)throw new Error(json.error?.message||"Could not change password");
      onDone();
    }catch(err){setError(err instanceof Error?err.message:"Could not change password");}
    finally{setBusy(false);}
  };
  return <main className="auth-gate">
    <Brand/>
    <h1>Set a new password</h1>
    <p className="auth-subtitle">Your admin gave you a temporary password. Choose a new one before placing phone orders.</p>
    <form className="auth-form" onSubmit={(e)=>void submit(e)}>
      <PasswordField label="Temporary password" value={currentPassword} onChange={setCurrentPassword}/>
      <PasswordField label="New password" value={newPassword} onChange={setNewPassword}/>
      <PasswordField label="Confirm new password" value={confirmPassword} onChange={setConfirmPassword}/>
      {error&&<p className="auth-error">{error}</p>}
      <button className="primary" disabled={busy}>{busy?"Saving…":"Save new password"}</button>
    </form>
    <button className="auth-switch" onClick={()=>void logout()}>Sign out</button>
  </main>;
}

function TelecallerPortal({state,act,busy,setOrdersPage}:{state:Snapshot;act:(x:Record<string,unknown>)=>Promise<boolean>;busy:boolean;setOrdersPage:(page:number)=>void}){
  const [page,setPage]=useState("Orders");
  return <Shell page={page} setPage={setPage} state={state} nav={telecallerNav} eyebrow="TELECALLER DESK">
    {page==="Orders"&&<AdminOrdersPage orders={state.orders} ordersMeta={state.pagination?.orders} act={act} busy={busy} setOrdersPage={setOrdersPage}/>}
    {page==="Live Orders"&&<AdminLiveOrders act={act} busy={busy}/>}
  </Shell>;
}

type AdminTelecallerRow = { id:string; name:string; email:string; phone:string|null; status:string; mustChangePassword:boolean; lastLoginAt:string|null; createdAt:string };

function AdminTelecallers(){
  const [rows,setRows]=useState<AdminTelecallerRow[]|null>(null);
  const [showCreate,setShowCreate]=useState(false);
  const [created,setCreated]=useState<{name:string;email:string;phone:string;password:string}|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const load=useCallback(async()=>{try{const r=await adminApi<{telecallers:AdminTelecallerRow[]}>("/telecallers");setRows(r.telecallers);setError("");}catch(e){setError(e instanceof Error?e.message:"Could not load telecallers");}},[]);
  useEffect(()=>{const t=setTimeout(()=>void load(),0);return()=>clearTimeout(t);},[load]);
  const setStatus=async(id:string,status:string)=>{setBusy(true);try{await adminApi(`/telecallers/${id}/status`,{method:"PATCH",body:JSON.stringify({status})});await load();}catch(e){setError(e instanceof Error?e.message:"Could not update status");}finally{setBusy(false);}};
  const resetAccess=async(row:AdminTelecallerRow)=>{
    const password=prompt(`New temporary password for ${row.name} (min 8 characters). Leave blank to only sign them out of all devices:`)??"";
    if(password&&password.length<8){setError("Password must be at least 8 characters.");return;}
    setBusy(true);
    try{
      await adminApi(`/telecallers/${row.id}/reset-access`,{method:"POST",body:JSON.stringify({password})});
      await load();
      if(password)alert(`Temporary password set for ${row.name}. They must change it on next login.`);
    }catch(e){setError(e instanceof Error?e.message:"Could not reset access");}
    finally{setBusy(false);}
  };
  const remove=async(row:AdminTelecallerRow)=>{if(!confirm(`Delete telecaller "${row.name}"?`))return;setBusy(true);try{await adminApi(`/telecallers/${row.id}`,{method:"DELETE"});await load();}catch(e){setError(e instanceof Error?e.message:"Could not delete telecaller");}finally{setBusy(false);}};

  return <WorkspacePage eyebrow="CALL CENTER" title="Telecallers" copy="Onboard staff who take customer calls and place phone orders. They only see the Orders screens.">
    {error&&<p className="auth-error">{error}</p>}
    <FlowSteps steps={[
      ["1","Create login","Name, email and a temporary password."],
      ["2","Share credentials","They sign in on this admin portal."],
      ["3","First login","They must change the temporary password."],
      ["4","Place orders","Orders + Live Orders only — phone order for customers."],
    ]}/>
    <PrimaryActionButton label={showCreate?"Cancel":"+ Create Telecaller"} onClick={()=>setShowCreate(!showCreate)}/>
    {created&&<AccountCreatedNotice title="Telecaller created — credentials" onDismiss={()=>setCreated(null)} details={[["Name",created.name],["Login",created.email],["Phone",created.phone],["Temporary password",created.password]]}/>}
    {showCreate&&<CreateTelecallerForm onCreated={(record)=>{setShowCreate(false);setCreated(record);void load();}}/>}
    {rows===null?<Empty title="Loading…" copy="Fetching telecallers."/>:!rows.length?<Empty title="No telecallers yet" copy="Create one above so call-center staff can place phone orders."/>:
    <div className="directory">{rows.map((row)=><article key={row.id}>
      <i>{row.name[0]||"T"}</i>
      <span>
        <b>{row.name}</b>
        <small>{row.email}{row.phone?` · ${row.phone}`:""}{row.mustChangePassword?" · Must change password":""}{row.lastLoginAt?` · Last login ${new Date(row.lastLoginAt).toLocaleString()}`:""}</small>
      </span>
      <Status value={row.status}/>
      <div className="row-actions">
        {row.status==="ACTIVE"?
          <button className="secondary" disabled={busy} onClick={()=>void setStatus(row.id,"SUSPENDED")}>Suspend</button>:
          <button className="secondary" disabled={busy} onClick={()=>void setStatus(row.id,"ACTIVE")}>Activate</button>}
        <button className="secondary" disabled={busy} onClick={()=>void resetAccess(row)}>Reset password</button>
        <button className="secondary danger-text" disabled={busy} onClick={()=>void remove(row)}>Delete</button>
      </div>
    </article>)}</div>}
  </WorkspacePage>;
}

function CreateTelecallerForm({onCreated}:{onCreated:(record:{name:string;email:string;phone:string;password:string})=>void}){
  const [form,setForm]=useState({name:"",email:"",phone:"",initialPassword:""});
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const submit=async(e:React.FormEvent)=>{e.preventDefault();setBusy(true);setError("");
    try{
      await adminApi("/telecallers",{method:"POST",body:JSON.stringify({name:form.name,email:form.email,phone:form.phone||undefined,initialPassword:form.initialPassword})});
      onCreated({name:form.name,email:form.email,phone:form.phone,password:form.initialPassword});
    }catch(err){setError(err instanceof Error?err.message:"Could not create telecaller");}
    finally{setBusy(false);}
  };
  return <form className="auth-form inline-form" onSubmit={(e)=>void submit(e)}>
    <label>Full name<input required minLength={2} value={form.name} onChange={(e)=>setForm({...form,name:e.target.value})}/></label>
    <label>Email<input required type="email" value={form.email} onChange={(e)=>setForm({...form,email:e.target.value})}/></label>
    <label>Mobile (optional)<input value={form.phone} onChange={(e)=>setForm({...form,phone:e.target.value})}/></label>
    <PasswordField label="Temporary password" value={form.initialPassword} onChange={(value)=>setForm({...form,initialPassword:value})}/>
    <p className="muted-note">They sign in with this email and temporary password, then must set a new password before placing orders.</p>
    {error&&<p className="auth-error">{error}</p>}
    <button className="primary" disabled={busy}>{busy?"Creating…":"Create telecaller"}</button>
  </form>;
}
function AdminCatalog({act,busy}:{act:(x:Record<string,unknown>)=>Promise<boolean>;busy:boolean}){
  const [service,setService]=useState<string|null>(null);
  const [subcategory,setSubcategory]=useState<string|null>(null);
  const [categories,setCategories]=useState<CatalogCategory[]>([]);
  const [catalogCategories,setCatalogCategories]=useState<CatalogServiceCategory[]|null>(null);
  const [products,setProducts]=useState<CatalogProduct[]|null>(null);
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState("");
  const [catalogError,setCatalogError]=useState("");
  const [showCreate,setShowCreate]=useState(false);
  const [showCategoryForm,setShowCategoryForm]=useState(false);
  const [showCatalogCategoryForm,setShowCatalogCategoryForm]=useState(false);
  const [editingCategory,setEditingCategory]=useState<CatalogCategory|null>(null);
  const [editingCatalogCategory,setEditingCatalogCategory]=useState<CatalogServiceCategory|null>(null);
  const [editing,setEditing]=useState<CatalogProduct|null>(null);

  const subs=categories;
  const rootCategories=catalogCategories??CATALOG_SERVICES.map((s)=>({id:null,service:s,key:s,label:s,imageUrl:null}));
  const serviceChoices=rootCategories.map((category)=>({key:catalogServiceKey(category),label:catalogCategoryLabel(category)})).filter((category)=>category.key);
  const hasSubs=subs.length>0;
  // Products load when: service selected AND (no subs OR a subcategory is chosen).
  const productsReady=Boolean(service&&service!=="Food"&&(!hasSubs||subcategory!==null));

  const loadProducts=useCallback(async(svc:string,cat:string|null)=>{
    setLoading(true);setError("");
    try{
      const params=new URLSearchParams({service:svc});
      if(cat!==null) params.set("category",cat);
      const r=await adminApi<{products:CatalogProduct[]}>(`/products?${params}`);
      setProducts(r.products);
    }catch(e){
      setProducts([]);
      setError(e instanceof Error?e.message:"Could not load products");
    }finally{setLoading(false);}
  },[]);

  const loadCategories=useCallback(async(svc:string)=>{
    try{
      const saved=await adminApi<{categories:CatalogCategory[]}>(`/product-categories?service=${encodeURIComponent(svc)}`);
      const [allProducts,restaurantRows]=await Promise.all([
        svc==="Food"?Promise.resolve({products:[] as CatalogProduct[]}):adminApi<{products:CatalogProduct[]}>(`/products?service=${encodeURIComponent(svc)}`),
        svc==="Food"?adminApi<{restaurants:Pick<AdminRestaurant,"name"|"cuisines">[] }>("/restaurants").catch(()=>({restaurants:[] as Pick<AdminRestaurant,"name"|"cuisines">[]})):Promise.resolve({restaurants:[] as Pick<AdminRestaurant,"name"|"cuisines">[]}),
      ]);
      const byKey=new Map<string,CatalogCategory>();
      for(const c of saved.categories) byKey.set(c.key,c);
      for(const p of allProducts.products){
        const key=p.category?.trim();
        if(key&&!byKey.has(key)) byKey.set(key,{id:null,service:svc,key,label:key.replace(/([a-z0-9])([A-Z])/g,"$1 $2").replace(/[_-]+/g," ").replace(/\b\w/g,(c)=>c.toUpperCase()),imageUrl:null,sortOrder:Number.MAX_SAFE_INTEGER});
      }
      if(svc==="Food"){
        const known=new Set(saved.categories.map((category)=>category.label.trim().toLowerCase()));
        let nextPosition=Math.max(0,...saved.categories.map((category)=>category.sortOrder??0))+1;
        for(const cuisine of restaurantRows.restaurants.flatMap((restaurant)=>restaurant.cuisines??[])){
          const categoryLabel=cuisine.trim();
          const normalized=categoryLabel.toLowerCase();
          if(!categoryLabel||known.has(normalized))continue;
          known.add(normalized);
          const key=categoryLabel.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
          if(key&&!byKey.has(key))byKey.set(key,{id:null,service:svc,key,label:categoryLabel,imageUrl:null,sortOrder:nextPosition++});
        }
      }
      setCategories([...byKey.values()].map((category)=>({...category,label:catalogCategoryLabel(category)})).sort((a,b)=>(a.sortOrder??0)-(b.sortOrder??0)||a.label.localeCompare(b.label)));
    }catch(e){setError(e instanceof Error?e.message:"Could not load catalog categories");setCategories([]);}
  },[]);

  const loadCatalogCategories=useCallback(async()=>{
    try{
      const result=await adminApi<{categories:CatalogServiceCategory[]}>("/catalog-categories");
      // This endpoint can also include service-specific subcategories. Keep
      // only top-level shelves here; the subcategory request loads those later.
      const topLevel=result.categories
        .filter((category)=>{
          if(!category.service)return true;
          // Some backend records include `service` on their root shelf too.
          // Keep those roots when their key/label identifies the service, and
          // leave service-specific subcategories for the next level.
          const normalize=(value:string)=>value.trim().toLowerCase().replace(/[ _-]+/g,"");
          const service=normalize(category.service);
          return [category.key,category.label].some((value)=>value&&normalize(value)===service);
        })
        .map((category)=>({...category,label:catalogCategoryLabel(category),imageUrl:category.imageUrl??null}));
      const shelves:CatalogServiceCategory[]=topLevel.length?[...topLevel]:CATALOG_SERVICES.map((service,index)=>({id:null,service,key:service.toLowerCase(),label:service,imageUrl:null,sortOrder:index+1}));
      let nextPosition=Math.max(0,...shelves.map((category)=>category.sortOrder??0))+1;
      for(const service of CATALOG_SERVICES){
        if(shelves.some((category)=>catalogServiceKey(category)===service))continue;
        shelves.push({id:null,service,key:service.toLowerCase(),label:service,imageUrl:null,sortOrder:nextPosition++});
      }
      setCatalogCategories(shelves.sort((a,b)=>(a.sortOrder??0)-(b.sortOrder??0)));
      setCatalogError("");
    }catch(e){
      setCatalogCategories(null);
      setCatalogError(e instanceof Error?e.message:"Could not load catalog categories");
    }
  },[]);

  useEffect(()=>{const initial=setTimeout(()=>void loadCatalogCategories(),0);return()=>clearTimeout(initial);},[loadCatalogCategories]);
  useEffect(()=>{if(service)void loadCategories(service);else setCategories([]);},[service,loadCategories]);

  useEffect(()=>{
    if(!service||!productsReady){setProducts(null);return;}
    const cat=hasSubs?(subcategory??""):null;
    const t=setTimeout(()=>void loadProducts(service,cat),0);
    return()=>clearTimeout(t);
  },[service,subcategory,hasSubs,productsReady,loadProducts]);

  const selectService=(next:string|null)=>{
    setService(next);
    setSubcategory(null);
    setShowCreate(false);
    setShowCategoryForm(false);
    setShowCatalogCategoryForm(false);
    setEditingCategory(null);
    setEditingCatalogCategory(null);
    setEditing(null);
    setProducts(null);
    setError("");
  };
  const selectSub=(key:string)=>{
    setSubcategory(key);
    setShowCreate(false);
    setEditing(null);
  };
  const refresh=()=>{if(service&&productsReady) void loadProducts(service,hasSubs?(subcategory??""):null);};
  const remove=async(id:string)=>{
    if(!confirm("Delete this product?"))return;
    try{await adminApi(`/products/${id}`,{method:"DELETE"});refresh();}
    catch(e){setError(e instanceof Error?e.message:"Could not delete this product");}
  };
  const adjustStock=async(id:string,amount:number)=>{
    const ok=await act({action:"stock.adjust",id,amount});
    if(ok)refresh();
  };
  const subcategoryLabel=subcategory===""?"Uncategorized":(subs.find((c)=>c.key===subcategory)?.label??subcategory??"");

  const removeCategory=async(category:CatalogCategory)=>{
    if(!category.id){setError("This category comes from existing products or live restaurant cuisines. Save it with an image before deleting it.");return;}
    if(!confirm(`Delete ${category.label}? Products in this category will become uncategorized.`))return;
    try{await adminApi(`/product-categories/${category.id}`,{method:"DELETE"});await loadCategories(category.service);if(subcategory===category.key)setSubcategory(null);}
    catch(e){setError(e instanceof Error?e.message:"Could not delete category");}
  };

  const removeCatalogCategory=async(category:CatalogServiceCategory)=>{
    const key=catalogServiceKey(category);
    if(!category.id){setCatalogError("This default category is not saved yet. Edit and save it before deleting.");return;}
    if(!confirm(`Delete ${category.label}?`))return;
    try{
      await adminApi(`/catalog-categories/${encodeURIComponent(category.id)}`,{method:"DELETE"});
      if(service===key)selectService(null);
      await loadCatalogCategories();
    }catch(e){setCatalogError(e instanceof Error?e.message:"Could not delete catalog category");}
  };

  return <WorkspacePage eyebrow="CATALOG & INVENTORY" title="Product catalog" copy="Pick a category, then a subcategory — products for that shelf appear below. Categories without subcategories open products directly.">
    {error&&<p className="auth-error">{error}</p>}
    {catalogError&&<p className="auth-error">{catalogError}</p>}

    <section className="catalog-level">
      <div className="catalog-level-head">
        <span><h2>Categories</h2><small>Manage the shelves customers open first</small></span>
        <PrimaryActionButton label="+ Add category" onClick={()=>{setEditingCatalogCategory(null);setShowCatalogCategoryForm(true);setShowCategoryForm(false);setShowCreate(false);}}/>
      </div>
      <div className="catalog-chips">
        {rootCategories.map((category)=>{
          const key=catalogServiceKey(category);
          return <span key={category.id??key} className="catalog-chip-wrap">
            <button type="button" className={service===key?"catalog-chip active":"catalog-chip"} onClick={()=>selectService(key)}>
              {category.imageUrl?<img src={category.imageUrl} alt="" className="catalog-category-thumb"/>:<span aria-hidden="true" className="catalog-category-fallback">{catalogCategoryIcon(category.label??catalogServiceKey(category))}</span>}{category.label}
            </button>
            <button type="button" className="secondary" onClick={()=>{setEditingCatalogCategory(category);setShowCatalogCategoryForm(true);setShowCategoryForm(false);setShowCreate(false);}}>Edit</button>
            <button type="button" className="secondary danger-text" onClick={()=>void removeCatalogCategory(category)}>Delete</button>
          </span>;
        })}
      </div>
    </section>

    {showCatalogCategoryForm&&<CatalogServiceCategoryForm
      key={editingCatalogCategory?(editingCatalogCategory.id??`${catalogServiceKey(editingCatalogCategory)}:${editingCatalogCategory.label??""}`):"new-catalog-category"}
      category={editingCatalogCategory}
      onCancel={()=>setShowCatalogCategoryForm(false)}
      onSaved={async(service)=>{setShowCatalogCategoryForm(false);await loadCatalogCategories();selectService(service);}}
    />}

    {service&&<section className="catalog-level">
      <div className="catalog-level-head"><h2>Subcategories</h2><small>in {service}</small></div>
      <div className="catalog-chips">
        {subs.map((category)=><span key={category.key} className="catalog-chip-wrap">
          <button type="button" className={subcategory===category.key?"catalog-chip active":"catalog-chip"} onClick={()=>selectSub(category.key)}>
            {category.imageUrl?<img src={category.imageUrl} alt="" className="catalog-category-thumb"/>:<span aria-hidden="true" className="catalog-category-fallback">{catalogCategoryIcon(category.label)}</span>}{category.label}
          </button>
          <button type="button" className="secondary" onClick={()=>{setEditingCategory(category);setShowCategoryForm(true);}}>Edit</button>
          <button type="button" className="secondary danger-text" onClick={()=>void removeCategory(category)}>Delete</button>
        </span>)}
        <button type="button" className={subcategory===""?"catalog-chip active":"catalog-chip"} onClick={()=>selectSub("")}>Uncategorized</button>
        <PrimaryActionButton label="+ Add subcategory" onClick={()=>{setEditingCategory(null);setShowCategoryForm(true);setShowCreate(false);}}/>
      </div>
    </section>}

    {service&&showCategoryForm&&<CatalogCategoryForm key={`${service}:${editingCategory?(editingCategory.id??editingCategory.key):"new-product-category"}`} service={service} services={serviceChoices} category={editingCategory} onCancel={()=>setShowCategoryForm(false)} onSaved={async(nextService)=>{setShowCategoryForm(false);if(nextService!==service)selectService(nextService);await loadCategories(nextService);}}/>}

    {service==="Food"&&<section className="catalog-level"><small>Food categories are ordered customer filters for live restaurant cuisines. Restaurant menus and dishes remain managed under Vendors.</small></section>}

    {service&&service!=="Food"&&!hasSubs&&<section className="catalog-level">
      <div className="catalog-level-head"><h2>Products</h2><small>{service} has no subcategories — showing all items</small></div>
    </section>}

    {productsReady&&<>
      {hasSubs&&subcategory!==null&&<section className="catalog-level">
        <div className="catalog-level-head"><h2>Products</h2><small>{service} · {subcategoryLabel}</small></div>
      </section>}
      <div className="row-actions" style={{marginBottom:12,gap:8,display:"flex",flexWrap:"wrap"}}>
        <PrimaryActionButton label={showCreate?"Cancel":"+ Add Product"} onClick={()=>{setShowCreate(!showCreate);setEditing(null);}}/>
      </div>
      {showCreate&&service&&<CreateProductForm
        defaults={{service,category:hasSubs?(subcategory??""):""}}
        categories={subs}
        services={serviceChoices}
        onCreated={()=>{setShowCreate(false);refresh();}}
        onCancel={()=>setShowCreate(false)}
      />}
      {editing&&<EditProductForm
        key={editing.id}
        product={editing}
        categories={subs}
        onSaved={()=>{setEditing(null);refresh();}}
        onCancel={()=>setEditing(null)}
      />}
      {loading||products===null?<Empty title="Loading…" copy="Fetching products for this shelf."/>:
        !products.length?<Empty title="No products here" copy="Add a product for this category, or pick another subcategory."/>:
        <div className="inventory-list">{products.map((p)=><article key={p.id}>
          {p.imageUrl?<img src={p.imageUrl} alt="" className="vendor-thumb"/>:<i>{p.name[0]}</i>}
          <span>
            <small>{p.service} • {p.vendorName||"Goocart"}{p.prescriptionRequired?" • Rx Only":""}{p.category?` • ${p.category}`:""}</small>
            <h3>{p.name}</h3>
            <p>{money(p.price)}{p.mrp?<s> {money(p.mrp)}</s>:null}{p.unit?` • ${p.unit}`:""} • ★ {p.rating}</p>
          </span>
          <b className={p.stock<15?"low-stock":""}>{p.stock} stock</b>
          <div className="qty">
            <button disabled={busy||loading} onClick={()=>void adjustStock(p.id,-1)}>−</button>
            <button disabled={busy||loading} onClick={()=>void adjustStock(p.id,5)}>+5</button>
          </div>
          <div className="row-actions">
            <button className="secondary" onClick={()=>{setEditing(p);setShowCreate(false);}}>Edit</button>
            <button className="secondary danger-text" onClick={()=>void remove(p.id)}>Delete</button>
          </div>
        </article>)}</div>}
    </>}

    {!service&&<Empty title="Choose a category" copy="Select Food, Grocery, Vegetables, Mart, Medicine or Meat above to browse the catalog."/>}
    {service&&hasSubs&&subcategory===null&&<Empty title="Choose a subcategory" copy={`Pick a ${service} subcategory to see and manage its products.`}/>}
  </WorkspacePage>;
}

function CatalogServiceCategoryForm({category,onCancel,onSaved}:{category:CatalogServiceCategory|null;onCancel:()=>void;onSaved:(service:string,key:string)=>void}){
  const [labelText,setLabelText]=useState(category?.label??"");
  const [key,setKey]=useState(category?catalogServiceKey(category):"");
  const [imageUrl,setImageUrl]=useState(category?.imageUrl??"");
  const [sortOrder,setSortOrder]=useState(String(category?.sortOrder??1));
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const save=async(e:React.FormEvent)=>{e.preventDefault();setBusy(true);setError("");try{
    const normalizedKey=key.trim();
    const normalized=(value:string)=>value.trim().toLowerCase().replace(/[ _-]+/g,"");
    const service=category?.service??CATALOG_SERVICES.find((item)=>normalized(item)===normalized(normalizedKey)||normalized(item)===normalized(labelText))??"";
    if(!service)throw new Error(`Use a supported shelf name: ${CATALOG_SERVICES.join(", ")}.`);
    const payload={service,key:normalizedKey,label:labelText.trim(),imageUrl:imageUrl||null,sortOrder:Number(sortOrder)||0};
    if(category?.id)await adminApi(`/catalog-categories/${encodeURIComponent(category.id)}`,{method:"PATCH",body:JSON.stringify(payload)});
    else await adminApi("/catalog-categories",{method:"POST",body:JSON.stringify(payload)});
    onSaved(service,normalizedKey);
  }catch(err){setError(err instanceof Error?err.message:"Could not save catalog category");}finally{setBusy(false);}};
  return <form className="auth-form inline-form" onSubmit={(e)=>void save(e)}>
    <h3>{category?"Edit":"Add"} category</h3>
    <p className="muted-note">Top-level shelves use a supported service name.</p>
    <label>Name<input required minLength={2} value={labelText} onChange={(e)=>{setLabelText(e.target.value);if(!category)setKey(e.target.value.trim().toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,""));}}/></label>
    <label>Category key<input required minLength={2} value={key} onChange={(e)=>setKey(e.target.value)}/></label>
    <label>Display position (lower numbers appear first)<input required type="number" min="1" step="1" value={sortOrder} onChange={(e)=>setSortOrder(e.target.value)}/></label>
    <ImageUploadField label="Category image (optional)" value={imageUrl} onChange={setImageUrl}/>
    {error&&<p className="auth-error">{error}</p>}
    <div className="row-actions"><button className="primary" disabled={busy}>{busy?"Saving…":category?"Save category":"Create category"}</button><button type="button" className="secondary" onClick={onCancel}>Cancel</button></div>
  </form>;
}

function CatalogCategoryForm({service,services,category,onCancel,onSaved}:{service:string;services:CatalogServiceChoice[];category:CatalogCategory|null;onCancel:()=>void;onSaved:(service:string)=>void}){
  const [selectedService,setSelectedService]=useState(category?.service??service);
  const [labelText,setLabelText]=useState(category?.label??"");
  const [key,setKey]=useState(category?.key??"");
  const [imageUrl,setImageUrl]=useState(category?.imageUrl??"");
  const [sortOrder,setSortOrder]=useState(String(category?.sortOrder??1));
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const save=async(e:React.FormEvent)=>{e.preventDefault();setBusy(true);setError("");try{
    const payload={service:selectedService,label:labelText.trim(),key:key.trim()||labelText.trim().toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,""),imageUrl,sortOrder:Number(sortOrder)||0};
    if(category?.id)await adminApi(`/product-categories/${category.id}`,{method:"PATCH",body:JSON.stringify(payload)});
    else await adminApi("/product-categories",{method:"POST",body:JSON.stringify(payload)});
    onSaved(selectedService);
  }catch(err){setError(err instanceof Error?err.message:"Could not save category");}finally{setBusy(false);}};
  return <form className="auth-form inline-form" onSubmit={(e)=>void save(e)}>
    <h3>{category?"Edit":"Add"} {selectedService} subcategory</h3>
    <label>Service<select required value={selectedService} onChange={(e)=>setSelectedService(e.target.value)}>{services.map((item)=><option key={item.key} value={item.key}>{item.label}</option>)}</select></label>
    <label>Name<input required minLength={2} value={labelText} onChange={(e)=>{setLabelText(e.target.value);if(!category)setKey(e.target.value.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,""));}}/></label>
    <label>Key<input required value={key} onChange={(e)=>setKey(e.target.value)}/></label>
    <label>Display position (lower numbers appear first)<input required type="number" min="1" step="1" value={sortOrder} onChange={(e)=>setSortOrder(e.target.value)}/></label>
    <ImageUploadField label="Category image (required)" value={imageUrl} onChange={setImageUrl}/>
    {error&&<p className="auth-error">{error}</p>}
    <div className="row-actions"><button className="primary" disabled={busy||!imageUrl}>{busy?"Saving…":category?"Save category":"Create category"}</button><button type="button" className="secondary" onClick={onCancel}>Cancel</button></div>
  </form>;
}

function CreateProductForm({defaults,categories,services,onCreated,onCancel}:{defaults?:{service:string;category:string};categories:CatalogCategory[];services:CatalogServiceChoice[];onCreated:()=>void;onCancel?:()=>void}){
  const [form,setForm]=useState({
    service:defaults?.service??"Grocery",
    name:"",description:"",imageUrl:"",price:"",stock:"0",mrp:"",unit:"",
    category:defaults?.category??"",
    prescriptionRequired:false,
  });
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const submit=async(e:React.FormEvent)=>{e.preventDefault();setBusy(true);setError("");
    try{
      await adminApi("/products",{method:"POST",body:JSON.stringify({service:form.service,name:form.name,description:form.description,imageUrl:form.imageUrl,price:Number(form.price),stock:Number(form.stock),mrp:form.mrp?Number(form.mrp):null,unit:form.unit||undefined,category:form.category||undefined,prescriptionRequired:form.prescriptionRequired})});
      onCreated();
    }catch(e){setError(e instanceof Error?e.message:"Could not create this product");}finally{setBusy(false);}
  };
  return <form className="auth-form inline-form" onSubmit={(e)=>void submit(e)}>
    <label>Category
      <select value={form.service} onChange={(e)=>{const next=e.target.value;setForm({...form,service:next,category:""});}}>
        {services.map((s)=><option key={s.key} value={s.key}>{s.label}</option>)}
      </select>
    </label>
    {categories.length>0&&<label>Subcategory
      <select value={form.category} onChange={(e)=>setForm({...form,category:e.target.value})}>
        <option value="">Uncategorized</option>
        {categories.map((category)=><option key={category.key} value={category.key}>{category.label}</option>)}
      </select>
    </label>}
    <ImageUploadField label="Product photo" value={form.imageUrl} onChange={(imageUrl)=>setForm({...form,imageUrl})}/>
    <label>Product name<input required value={form.name} onChange={(e)=>setForm({...form,name:e.target.value})}/></label>
    <label>Description (optional)<input value={form.description} onChange={(e)=>setForm({...form,description:e.target.value})}/></label>
    <label>Price (₹)<input required type="number" min="1" value={form.price} onChange={(e)=>setForm({...form,price:e.target.value})}/></label>
    <label>MRP (₹, optional)<input type="number" min="0" value={form.mrp} onChange={(e)=>setForm({...form,mrp:e.target.value})}/></label>
    <label>Unit / pack size (optional)<input value={form.unit} onChange={(e)=>setForm({...form,unit:e.target.value})}/></label>
    <label>Stock<input type="number" min="0" value={form.stock} onChange={(e)=>setForm({...form,stock:e.target.value})}/></label>
    {form.service==="Medicine"&&<label className="checkbox-label"><input type="checkbox" checked={form.prescriptionRequired} onChange={(e)=>setForm({...form,prescriptionRequired:e.target.checked})}/>Prescription required (Rx)</label>}
    {error&&<p className="auth-error">{error}</p>}
    <div className="row-actions" style={{display:"flex",gap:8}}>
      <button className="primary" disabled={busy}>{busy?"Creating…":"Create product"}</button>
      {onCancel&&<button type="button" className="secondary" onClick={onCancel}>Cancel</button>}
    </div>
  </form>;
}

function EditProductForm({product,categories,onSaved,onCancel}:{product:CatalogProduct;categories:CatalogCategory[];onSaved:()=>void;onCancel:()=>void}){
  const [form,setForm]=useState({
    name:product.name,
    description:product.description??"",
    imageUrl:product.imageUrl??"",
    price:String(product.price),
    stock:String(product.stock),
    mrp:product.mrp!=null?String(product.mrp):"",
    unit:product.unit??"",
    category:product.category??"",
    prescriptionRequired:Boolean(product.prescriptionRequired),
  });
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const save=async(e:React.FormEvent)=>{e.preventDefault();setBusy(true);setError("");
    try{
      await adminApi(`/products/${product.id}`,{method:"PATCH",body:JSON.stringify({
        name:form.name,
        description:form.description,
        imageUrl:form.imageUrl||null,
        price:Number(form.price),
        stock:Number(form.stock),
        mrp:form.mrp?Number(form.mrp):null,
        unit:form.unit,
        category:form.category,
        prescriptionRequired:form.prescriptionRequired,
      })});
      onSaved();
    }catch(e){setError(e instanceof Error?e.message:"Could not update this product");}finally{setBusy(false);}
  };
  return <form className="auth-form inline-form" onSubmit={(e)=>void save(e)}>
    <p><b>Edit · {product.service}</b></p>
    {categories.length>0&&<label>Subcategory
      <select value={form.category} onChange={(e)=>setForm({...form,category:e.target.value})}>
        <option value="">Uncategorized</option>
        {categories.map((category)=><option key={category.key} value={category.key}>{category.label}</option>)}
      </select>
    </label>}
    <ImageUploadField label="Product photo" value={form.imageUrl} onChange={(imageUrl)=>setForm({...form,imageUrl})}/>
    <label>Product name<input required value={form.name} onChange={(e)=>setForm({...form,name:e.target.value})}/></label>
    <label>Description (optional)<input value={form.description} onChange={(e)=>setForm({...form,description:e.target.value})}/></label>
    <label>Price (₹)<input required type="number" min="1" value={form.price} onChange={(e)=>setForm({...form,price:e.target.value})}/></label>
    <label>MRP (₹, optional)<input type="number" min="0" value={form.mrp} onChange={(e)=>setForm({...form,mrp:e.target.value})}/></label>
    <label>Unit / pack size (optional)<input value={form.unit} onChange={(e)=>setForm({...form,unit:e.target.value})}/></label>
    <label>Stock<input type="number" min="0" value={form.stock} onChange={(e)=>setForm({...form,stock:e.target.value})}/></label>
    {product.service==="Medicine"&&<label className="checkbox-label"><input type="checkbox" checked={form.prescriptionRequired} onChange={(e)=>setForm({...form,prescriptionRequired:e.target.checked})}/>Prescription required (Rx)</label>}
    {error&&<p className="auth-error">{error}</p>}
    <div className="row-actions" style={{display:"flex",gap:8}}>
      <button className="primary" disabled={busy}>{busy?"Saving…":"Save changes"}</button>
      <button type="button" className="secondary" onClick={onCancel}>Cancel</button>
    </div>
  </form>;
}
function AdminSettings({state,act}:{state:Snapshot;act:(x:Record<string,unknown>)=>Promise<boolean>}){return <WorkspacePage eyebrow="SERVICE AREA" title="Jangareddigudem" copy="Manage service availability and the Goocart store pickup point."><StoreLocationSettings/><div className="setting-list">{state.services.map((s)=><article key={s.service}><i>{s.service[0]}</i><span><b>{s.service}</b><small>{s.enabled?"Available to customers":"Temporarily unavailable"}</small></span><button className={s.enabled?"toggle on":"toggle"} onClick={()=>void act({action:"service.toggle",service:s.service,enabled:!s.enabled})}><i/></button></article>)}</div></WorkspacePage>}

function StoreLocationSettings(){
  const [latitude,setLatitude]=useState("");
  const [longitude,setLongitude]=useState("");
  const [address,setAddress]=useState("Goocart Office / Store");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [saved,setSaved]=useState("");
  const load=useCallback(async()=>{
    try{const result=await adminApi<{location:{latitude:number;longitude:number;address?:string}|null}>("/store-location");if(result.location){setLatitude(String(result.location.latitude));setLongitude(String(result.location.longitude));setAddress(result.location.address||"Goocart Office / Store");}}
    catch(e){setError(e instanceof Error?e.message:"Could not load the saved store location");}
  },[]);
  useEffect(()=>{const timer=setTimeout(()=>void load(),0);return()=>clearTimeout(timer);},[load]);
  const useDeviceLocation=()=>{
    setError("");setSaved("");
    if(!navigator.geolocation){setError("This browser does not provide location access.");return;}
    setBusy(true);
    navigator.geolocation.getCurrentPosition((position)=>{setLatitude(position.coords.latitude.toFixed(6));setLongitude(position.coords.longitude.toFixed(6));setBusy(false);},(reason)=>{setError(reason.message||"Allow location access and try again.");setBusy(false);},{enableHighAccuracy:true,timeout:15000,maximumAge:0});
  };
  const save=async()=>{
    setBusy(true);setError("");setSaved("");
    try{const result=await adminApi<{location:{latitude:number;longitude:number;address:string}}>("/store-location",{method:"PATCH",body:JSON.stringify({latitude:Number(latitude),longitude:Number(longitude),address})});setLatitude(String(result.location.latitude));setLongitude(String(result.location.longitude));setSaved("Store location saved. New store deliveries will use this as their origin.");}
    catch(e){setError(e instanceof Error?e.message:"Could not save the store location");}
    finally{setBusy(false);}
  };
  return <section className="panel" style={{marginBottom:20}}><div><span><h2>Goocart store pickup point</h2><small>Set this once from the office device. Customers see this as the store origin; it does not use their phone location.</small></span></div>
    <div style={{display:"flex",gap:10,flexWrap:"wrap",alignItems:"end",padding:16}}>
      <label style={{flex:"1 1 220px"}}>Latitude<input value={latitude} onChange={e=>setLatitude(e.target.value)} placeholder="Use device location" inputMode="decimal"/></label>
      <label style={{flex:"1 1 220px"}}>Longitude<input value={longitude} onChange={e=>setLongitude(e.target.value)} placeholder="Use device location" inputMode="decimal"/></label>
      <button className="secondary" disabled={busy} onClick={useDeviceLocation}>{busy?"Getting location…":"Use this device location"}</button>
      <button className="primary" disabled={busy||!latitude||!longitude} onClick={()=>void save()}>{busy?"Saving…":"Save store location"}</button>
    </div>
    {error&&<p className="auth-error" style={{padding:"0 16px 12px"}}>{error}</p>}{saved&&<p className="muted-note" style={{padding:"0 16px 12px"}}>{saved}</p>}
    {latitude&&longitude&&<p className="muted-note" style={{padding:"0 16px 12px"}}>Saved pin: {latitude}, {longitude}</p>}
  </section>;
}

type AdminAutomationSettings = {
  featureFlags:Record<string,boolean>;
  dispatch:{ offerTimeoutSeconds:number; initialRadiusKm:number; maxRadiusKm:number; radiusStepKm:number; maxOfferAttempts:number; averageCitySpeedKmph:number; targetArrivalBufferMinutes:number; weights:Record<string,number> };
  vendor:{ smartAutoAcceptEnabled:boolean; defaultMaxSimultaneousOrders:number; defaultAveragePreparationMinutes:number; defaultMaximumQueue:number };
};

const AUTOMATION_FLAGS:{key:string;label:string;copy:string}[] = [
  {key:"smart_dispatch",label:"Smart delivery dispatch",copy:"Scores partners by distance, ETA, availability, reliability and workload."},
  {key:"vendor_auto_accept",label:"Vendor auto accept",copy:"Lets eligible restaurants accept orders automatically when they are open and not overloaded."},
  {key:"smart_coupons",label:"Smart coupons",copy:"Reserved switch for behavior-based offers and recovery discounts."},
  {key:"order_recovery",label:"Order recovery",copy:"Reserved switch for abandoned cart and failed order recovery."},
  {key:"loyalty",label:"Loyalty & wallet",copy:"Reserved switch for future wallet, coins and membership flows."},
  {key:"fraud_detection",label:"Risk checks",copy:"Reserved switch for duplicate/fraud pattern detection."}
];

function AdminAutomation(){
  const [settings,setSettings]=useState<AdminAutomationSettings|null>(null);
  const [form,setForm]=useState<AdminAutomationSettings|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [saved,setSaved]=useState("");
  const load=useCallback(async()=>{try{const r=await adminApi<{settings:AdminAutomationSettings}>("/automation/settings");setSettings(r.settings);setForm(r.settings);setError("");}catch(e){setError(e instanceof Error?e.message:"Could not load automation settings");}},[]);
  useEffect(()=>{const initial=setTimeout(()=>void load(),0);return()=>clearTimeout(initial);},[load]);
  const setFlag=(key:string,value:boolean)=>{if(!form)return;setForm({...form,featureFlags:{...form.featureFlags,[key]:value}});};
  const setDispatch=(key:keyof AdminAutomationSettings["dispatch"],value:number)=>{if(!form)return;setForm({...form,dispatch:{...form.dispatch,[key]:value}});};
  const setVendor=(key:keyof AdminAutomationSettings["vendor"],value:number|boolean)=>{if(!form)return;setForm({...form,vendor:{...form.vendor,[key]:value}});};
  const save=async()=>{if(!form)return;setBusy(true);setError("");setSaved("");try{const r=await adminApi<{settings:AdminAutomationSettings}>("/automation/settings",{method:"PATCH",body:JSON.stringify(form)});setSettings(r.settings);setForm(r.settings);setSaved("Automation settings saved. New orders will use this flow.");setTimeout(()=>setSaved(""),3000);}catch(e){setError(e instanceof Error?e.message:"Could not save automation settings");}finally{setBusy(false);}};
  if(!form)return <WorkspacePage eyebrow="AUTOMATION CONTROL" title="Automation" copy="Loading smart dispatch and vendor automation settings.">{error?<p className="auth-error">{error}</p>:<Empty title="Loading…" copy="Fetching automation rules."/>}</WorkspacePage>;
  const activeFlags=Object.values(form.featureFlags).filter(Boolean).length;
  return <WorkspacePage eyebrow="AUTOMATION CONTROL" title="Smart operations" copy="Control which automatic flows are live. These settings affect fresh orders without redeploying the app.">
    {error&&<p className="auth-error">{error}</p>}
    {saved&&<p className="success-note">{saved}</p>}
    <Kpis items={[[String(activeFlags),"Active automation flags","Platform"],[`${form.dispatch.initialRadiusKm}-${form.dispatch.maxRadiusKm} km`,"Dispatch search radius","Auto expands"],[`${form.dispatch.offerTimeoutSeconds}s`,"Partner offer timer","Before retry"],[String(form.vendor.defaultMaxSimultaneousOrders),"Default vendor capacity","Orders"]]}/>
    <section className="panel">
      <div><span><h2>Live switches</h2><small>Turn major automatic flows on or off from admin.</small></span></div>
      <div className="setting-list">{AUTOMATION_FLAGS.map((flag)=><article key={flag.key}><i>{flag.label[0]}</i><span><b>{flag.label}</b><small>{flag.copy}</small></span><button className={form.featureFlags[flag.key]?"toggle on":"toggle"} onClick={()=>setFlag(flag.key,!form.featureFlags[flag.key])}><i/></button></article>)}</div>
    </section>
    <section className="panel">
      <div><span><h2>Smart delivery dispatch</h2><small>Partner matching now scores real readiness, distance and workload.</small></span></div>
      <form className="auth-form inline-form">
        <label>Offer timeout (seconds)<input type="number" min="10" max="180" value={form.dispatch.offerTimeoutSeconds} onChange={(e)=>setDispatch("offerTimeoutSeconds",Number(e.target.value))}/></label>
        <label>Initial radius (km)<input type="number" min="0.5" step="0.5" value={form.dispatch.initialRadiusKm} onChange={(e)=>setDispatch("initialRadiusKm",Number(e.target.value))}/></label>
        <label>Maximum radius (km)<input type="number" min="1" step="0.5" value={form.dispatch.maxRadiusKm} onChange={(e)=>setDispatch("maxRadiusKm",Number(e.target.value))}/></label>
        <label>Radius step (km)<input type="number" min="0.5" step="0.5" value={form.dispatch.radiusStepKm} onChange={(e)=>setDispatch("radiusStepKm",Number(e.target.value))}/></label>
        <label>Maximum offer attempts<input type="number" min="1" max="10" value={form.dispatch.maxOfferAttempts} onChange={(e)=>setDispatch("maxOfferAttempts",Number(e.target.value))}/></label>
        <label>City speed estimate (km/h)<input type="number" min="5" max="80" value={form.dispatch.averageCitySpeedKmph} onChange={(e)=>setDispatch("averageCitySpeedKmph",Number(e.target.value))}/></label>
        <label>Arrival buffer (minutes)<input type="number" min="0" max="30" value={form.dispatch.targetArrivalBufferMinutes} onChange={(e)=>setDispatch("targetArrivalBufferMinutes",Number(e.target.value))}/></label>
      </form>
    </section>
    <section className="panel">
      <div><span><h2>Vendor smart auto accept</h2><small>Restaurants can auto-accept only while open, active and below capacity.</small></span></div>
      <form className="auth-form inline-form">
        <label className="checkbox-label"><input type="checkbox" checked={form.vendor.smartAutoAcceptEnabled} onChange={(e)=>setVendor("smartAutoAcceptEnabled",e.target.checked)}/>Enable smart vendor auto-accept globally</label>
        <label>Default max live orders<input type="number" min="1" max="200" value={form.vendor.defaultMaxSimultaneousOrders} onChange={(e)=>setVendor("defaultMaxSimultaneousOrders",Number(e.target.value))}/></label>
        <label>Default preparation minutes<input type="number" min="1" max="240" value={form.vendor.defaultAveragePreparationMinutes} onChange={(e)=>setVendor("defaultAveragePreparationMinutes",Number(e.target.value))}/></label>
        <label>Default queue limit<input type="number" min="1" max="500" value={form.vendor.defaultMaximumQueue} onChange={(e)=>setVendor("defaultMaximumQueue",Number(e.target.value))}/></label>
      </form>
    </section>
    <button className="primary" disabled={busy||JSON.stringify(settings)===JSON.stringify(form)} onClick={()=>void save()}>{busy?"Saving…":"Save automation"}</button>
  </WorkspacePage>;
}

type AdminRestaurant = { id:string; name:string; imageUrl:string|null; cuisines?:string[]; area:string; address:string; businessType:string|null; latitude:number; longitude:number; isOpen:boolean; status:string; rating:number; ratingCount:number; commissionPercent:number|null; effectiveCommissionPercent:number; totalOrders:number; totalOrderValue:number; commissionPayout:number; manualOrderAcceptance:boolean; autoAcceptanceMode:"MANUAL"|"AUTOMATIC"|"SMART_AUTOMATIC"; temporaryBusyMode:boolean; maxSimultaneousOrders:number; averagePreparationMinutes:number; maximumQueue:number; owner:{id:string;name:string;email:string;phone:string|null;username:string|null}|null; offers:{id:string;title:string;description:string|null}[] };
type AdminVendorUser = { id:string; name:string; email:string; username?:string|null; role:string; status:string };
type AdminVendorTeamMember = { id:string; name:string; email:string; phone:string|null; role:string; status:string; staffTitle:string|null; isPrimaryOwner:boolean; permissions:string[] };
async function adminApi<T>(path:string,init?:RequestInit):Promise<T>{const res=await fetch(`/api/v1/admin${path}`,{...init,headers:{"content-type":"application/json",...init?.headers}});const json=await res.json() as {success:boolean;data?:T;error?:{message:string}};if(!json.success||!json.data)throw new Error(json.error?.message||"Request failed");return json.data;}

/** Multipart upload for banner images — do not set JSON content-type. */
async function adminUploadBanner(file:File, service:BannerServiceKey):Promise<string>{
  const body=new FormData();
  body.append("file",file);
  body.append("service",service);
  const res=await fetch(`/api/v1/admin/uploads/banner`,{method:"POST",body});
  const json=await res.json() as {success:boolean;data?:{imageUrl:string};error?:{message:string}};
  if(!json.success||!json.data?.imageUrl)throw new Error(json.error?.message||"Upload failed");
  return json.data.imageUrl;
}

const VENDOR_PERMISSIONS = ["CAN_VIEW_ORDERS","CAN_ACCEPT_ORDER","CAN_REJECT_ORDER","CAN_UPDATE_ORDER_STATUS","CAN_MARK_READY","CAN_MANAGE_PRODUCTS","CAN_MANAGE_STOCK","CAN_MANAGE_PRICES","CAN_MANAGE_OFFERS","CAN_VIEW_REPORTS","CAN_MANAGE_VENDOR_USERS"];

function AdminVendors(){
  const [restaurants,setRestaurants]=useState<AdminRestaurant[]|null>(null);
  const [vendors,setVendors]=useState<AdminVendorUser[]>([]);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [showCreate,setShowCreate]=useState(false);
  const [created,setCreated]=useState<{name:string;vendorId:string;address:string;area:string;businessType:string;ownerName:string;username:string;email:string;phone:string;password:string;menuRestaurant:Pick<AdminRestaurant,"id"|"name">}|null>(null);
  const [editing,setEditing]=useState<string|null>(null);
  const [expanded,setExpanded]=useState<string|null>(null);
  const [expandedOffers,setExpandedOffers]=useState<string|null>(null);
  const [expandedAutomation,setExpandedAutomation]=useState<string|null>(null);
  const [menuFor,setMenuFor]=useState<Pick<AdminRestaurant,"id"|"name">|null>(null);
  const load=useCallback(async()=>{try{const [r,v]=await Promise.all([adminApi<{restaurants:AdminRestaurant[]}>("/restaurants"),adminApi<{vendors:AdminVendorUser[]}>("/vendors")]);setRestaurants(r.restaurants);setVendors(v.vendors);setError("");}catch(e){setError(e instanceof Error?e.message:"Could not load vendors");}},[]);
  useEffect(()=>{const initial=setTimeout(()=>void load(),0);return()=>clearTimeout(initial);},[load]);
  const assign=async(restaurantId:string,userId:string)=>{setBusy(true);try{await adminApi(`/restaurants/${restaurantId}/owner`,{method:"PATCH",body:JSON.stringify({userId:userId||null})});await load();}catch(e){setError(e instanceof Error?e.message:"Could not assign owner");}finally{setBusy(false);}};
  const toggleManual=async(r:AdminRestaurant)=>{setBusy(true);try{await adminApi(`/restaurants/${r.id}/manual-acceptance`,{method:"PATCH",body:JSON.stringify({manualOrderAcceptance:!r.manualOrderAcceptance})});await load();}catch(e){setError(e instanceof Error?e.message:"Could not update this vendor's setting");}finally{setBusy(false);}};
  const remove=async(r:AdminRestaurant)=>{if(!confirm(`Delete "${r.name}"? Vendors with order history are disabled instead of permanently deleted.`))return;setBusy(true);try{const res=await adminApi<{deleted:boolean;disabled?:boolean}>(`/restaurants/${r.id}`,{method:"DELETE"});await load();if(res.disabled)alert(`"${r.name}" has order history, so it was disabled instead of deleted.`);}catch(e){setError(e instanceof Error?e.message:"Could not delete this vendor");}finally{setBusy(false);}};

  if(menuFor)return <VendorMenuGrid restaurant={menuFor} onBack={()=>setMenuFor(null)}/>;

  return <WorkspacePage eyebrow="VENDOR ACCOUNTS" title="Restaurants & owners" copy="Create vendors, link owners, control order acceptance, and manage each vendor's Vendor App team.">
    {error&&<p className="auth-error">{error}</p>}
    <FlowSteps steps={[
      ["1","Create vendor","Add restaurant details, a photo and the owner login credentials."],
      ["2","Set automation","Choose manual, auto, or smart auto-accept with kitchen capacity."],
      ["3","Add menu & offers","Create live dishes with photos and prices, and percentage offers."],
      ["4","Manage team","Add managers or staff and give only the permissions they need."],
    ]}/>
    <PrimaryActionButton label={showCreate?"Cancel":"+ Create Vendor"} onClick={()=>setShowCreate(!showCreate)}/>
    {showCreate&&<CreateVendorForm onCreated={(record)=>{setShowCreate(false);setCreated(record);void load();}}/>}
    {created&&<AccountCreatedNotice title="Vendor created — credentials" onDismiss={()=>setCreated(null)} action={{label:"+ Add menu",onClick:()=>setMenuFor(created.menuRestaurant)}} details={[["Business",created.name],["Vendor ID",created.vendorId],["Address",[created.address,created.area].filter(Boolean).join(", ")],["Business type",created.businessType],["Owner",created.ownerName],["Login",created.username?`@${created.username} • ${created.email}`:created.email],["Phone",created.phone],["Temporary password",created.password]]}/>}
    {restaurants===null?<Empty title="Loading…" copy="Fetching restaurants and vendor accounts."/>:!restaurants.length?<Empty title="No restaurants yet" copy="Create one above, or seed the catalog to see restaurants here."/>:
    <div className="directory">{restaurants.map((r)=><article key={r.id} className="vendor-row">
      <div className="vendor-row-head">
        {r.imageUrl?<img src={r.imageUrl} alt="" className="vendor-thumb"/>:<i>{r.name[0]}</i>}
        <span><b>{r.name}</b><small>Vendor ID {r.id}{r.businessType?` • ${r.businessType}`:""} • {r.address}{r.area?` • ${r.area}`:""} • Map pin {Number(r.latitude).toFixed(6)}, {Number(r.longitude).toFixed(6)} • {r.isOpen?"Open":"Closed"} • {r.status} • {label(r.autoAcceptanceMode)}{r.temporaryBusyMode?" • Busy mode":""}{r.owner?` • Owner: ${r.owner.name} (${r.owner.email})`:" • Unassigned"}</small>{r.owner&&<small>Vendor mobile: {r.owner.phone?<a href={`tel:${r.owner.phone}`}>{r.owner.phone}</a>:"Not provided"}</small>}</span>
        <button className="toggle-labelled" onClick={()=>void toggleManual(r)} disabled={busy} title="Require Vendor Order Acceptance">
          <span className={r.manualOrderAcceptance?"toggle on":"toggle"}><i/></span>
          <small>{r.manualOrderAcceptance?"Manual accept ON":"Auto-accept ON"}</small>
        </button>
      </div>
      <div className="vendor-stats">
        <span><b>{r.totalOrders}</b><small>Successful orders</small></span>
        <span><b>{money(r.totalOrderValue)}</b><small>Order value</small></span>
        <span><b>{money(r.commissionPayout)}</b><small>Commission ({r.effectiveCommissionPercent}%)</small></span>
        <span><b>★ {(r.rating||0).toFixed(1)}</b><small>{r.ratingCount} ratings</small></span>
      </div>
      <div className="vendor-row-actions">
        <select disabled={busy} value={r.owner?.id||""} onChange={(e)=>void assign(r.id,e.target.value)} aria-label={`Assign owner for ${r.name}`}>
          <option value="">Unassigned</option>
          {vendors.map((v)=><option key={v.id} value={v.id}>{v.name} ({v.email})</option>)}
        </select>
        <button className="secondary" onClick={()=>setEditing(editing===r.id?null:r.id)}>{editing===r.id?"Cancel edit":"Edit vendor"}</button>
        <button className="secondary" onClick={()=>setMenuFor(r)}>Menu</button>
        <button className="secondary" onClick={()=>setExpandedOffers(expandedOffers===r.id?null:r.id)}>{expandedOffers===r.id?"Hide offers":"Offers (%)"}</button>
        <button className="secondary" onClick={()=>setExpanded(expanded===r.id?null:r.id)}>{expanded===r.id?"Hide team":"Team"}</button>
        <button className="secondary" onClick={()=>setExpandedAutomation(expandedAutomation===r.id?null:r.id)}>{expandedAutomation===r.id?"Hide automation":"Automation"}</button>
        <button className="secondary danger-text" disabled={busy} onClick={()=>void remove(r)}>Delete</button>
      </div>
      {editing===r.id&&<EditVendorForm restaurant={r} onSaved={()=>{setEditing(null);void load();}}/>}
      {expanded===r.id&&<VendorTeamPanel restaurantId={r.id}/>}
      {expandedAutomation===r.id&&<RestaurantAutomationPanel restaurant={r} onChange={load}/>}
      {expandedOffers===r.id&&<VendorPercentOffersPanel restaurantId={r.id}/>}
    </article>)}</div>}
  </WorkspacePage>;
}

function PrimaryActionButton({label,onClick}:{label:string;onClick:()=>void}){return <button className="primary" style={{width:"max-content",marginBottom:14}} onClick={onClick}>{label}</button>;}

function FlowSteps({steps}:{steps:[string,string,string][]}){return <div className="flow-steps">{steps.map((step)=><article key={step[0]}><i>{step[0]}</i><span><b>{step[1]}</b><small>{step[2]}</small></span></article>)}</div>;}

function AccountCreatedNotice({title,details,onDismiss,action}:{title:string;details:[string,string][];onDismiss:()=>void;action?:{label:string;onClick:()=>void}}){return <div className="auth-form inline-form"><p><b>{title}</b></p><div className="vendor-stats">{details.filter(([,value])=>value).map(([key,value])=><span key={key}><small>{key}</small><b>{value}</b></span>)}</div><div className="vendor-row-actions">{action&&<button type="button" className="primary" onClick={action.onClick}>{action.label}</button>}<button type="button" className="secondary" onClick={onDismiss}>Dismiss</button></div></div>;}

function CreateVendorForm({onCreated}:{onCreated:(record:{name:string;vendorId:string;address:string;area:string;businessType:string;ownerName:string;username:string;email:string;phone:string;password:string;menuRestaurant:Pick<AdminRestaurant,"id"|"name">})=>void}){
  const [form,setForm]=useState({name:"",imageUrl:"",area:"",address:"",latitude:"",longitude:"",businessType:"",commissionPercent:"",ownerName:"",ownerUsername:"",ownerEmail:"",ownerPhone:"",initialPassword:"",manualOrderAcceptance:true});
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const submit=async(e:React.FormEvent)=>{e.preventDefault();setBusy(true);setError("");
    try{
      const res=await adminApi<{restaurant:Pick<AdminRestaurant,"id"|"name">}>("/restaurants",{method:"POST",body:JSON.stringify({name:form.name,imageUrl:form.imageUrl||null,area:form.area,address:form.address,latitude:form.latitude||undefined,longitude:form.longitude||undefined,businessType:form.businessType||null,commissionPercent:form.commissionPercent===""?null:Number(form.commissionPercent),ownerName:form.ownerName,ownerUsername:form.ownerUsername||undefined,ownerEmail:form.ownerEmail,ownerPhone:form.ownerPhone||undefined,initialPassword:form.initialPassword,manualOrderAcceptance:form.manualOrderAcceptance})});
      const record={name:form.name,vendorId:res.restaurant.id,address:form.address,area:form.area,businessType:form.businessType,ownerName:form.ownerName,username:form.ownerUsername,email:form.ownerEmail,phone:form.ownerPhone,password:form.initialPassword,menuRestaurant:res.restaurant};
      onCreated(record);
    }catch(e){setError(e instanceof Error?e.message:"Could not create vendor");}finally{setBusy(false);}
  };
  return <form className="auth-form inline-form" onSubmit={(e)=>void submit(e)}>
    <ImageUploadField label="Shop / restaurant photo" value={form.imageUrl} onChange={(imageUrl)=>setForm({...form,imageUrl})}/>
    <label>Business (shop / restaurant) name<input required value={form.name} onChange={(e)=>setForm({...form,name:e.target.value})}/></label>
    <label>Address<input required value={form.address} onChange={(e)=>setForm({...form,address:e.target.value})}/></label>
    <label>Area<input required value={form.area} onChange={(e)=>setForm({...form,area:e.target.value})}/></label>
    <div className="vendor-row-actions" style={{display:"flex",gap:8,flexWrap:"wrap"}}>
      <label>Exact latitude<input type="number" step="any" min="-90" max="90" inputMode="decimal" value={form.latitude} onChange={(e)=>setForm({...form,latitude:e.target.value})} placeholder="e.g. 17.117022"/></label>
      <label>Exact longitude<input type="number" step="any" min="-180" max="180" inputMode="decimal" value={form.longitude} onChange={(e)=>setForm({...form,longitude:e.target.value})} placeholder="e.g. 81.295422"/></label>
      <button type="button" className="secondary" disabled={busy} onClick={()=>{setError("");if(!navigator.geolocation){setError("This browser does not support location access.");return;}setBusy(true);navigator.geolocation.getCurrentPosition((position)=>{setForm(current=>({...current,latitude:position.coords.latitude.toFixed(6),longitude:position.coords.longitude.toFixed(6)}));setBusy(false);},reason=>{setError(reason.message||"Allow location access and try again.");setBusy(false);},{enableHighAccuracy:true,timeout:15000,maximumAge:0});}}>{busy?"Getting GPS…":"Use current GPS"}</button>
    </div>
    <small className="muted-note">GPS fills the exact pin for this business. You can also enter its exact coordinates manually. When coordinates are provided, the customer app uses them for restaurant distance and delivery estimates.</small>
    <label>Business type<input value={form.businessType} onChange={(e)=>setForm({...form,businessType:e.target.value})}/></label>
    <label>Commission rate (%)<input type="number" min="0" max="100" step="0.1" placeholder="Platform default" value={form.commissionPercent} onChange={(e)=>setForm({...form,commissionPercent:e.target.value})}/></label>
    <label>Owner full name<input required value={form.ownerName} onChange={(e)=>setForm({...form,ownerName:e.target.value})}/></label>
    <label>Owner username (optional)<input value={form.ownerUsername} onChange={(e)=>setForm({...form,ownerUsername:e.target.value.toLowerCase()})}/></label>
    <label>Owner email<input required type="email" value={form.ownerEmail} onChange={(e)=>setForm({...form,ownerEmail:e.target.value})}/></label>
    <label>Owner phone<input value={form.ownerPhone} onChange={(e)=>setForm({...form,ownerPhone:e.target.value})}/></label>
    <PasswordField label="Temporary password" value={form.initialPassword} onChange={(value)=>setForm({...form,initialPassword:value})}/>
    <label className="checkbox-label"><input type="checkbox" checked={form.manualOrderAcceptance} onChange={(e)=>setForm({...form,manualOrderAcceptance:e.target.checked})}/>Require vendor order acceptance</label>
    <p className="muted-note">If exact coordinates are blank, the map pin is estimated from the address. A welcome email with the username, email and temporary password is sent to the owner on creation.</p>
    {error&&<p className="auth-error">{error}</p>}
    <button className="primary" disabled={busy}>{busy?"Creating…":"Create vendor"}</button>
  </form>;
}

function EditVendorForm({restaurant,onSaved}:{restaurant:AdminRestaurant;onSaved:()=>void}){
  const [form,setForm]=useState({name:restaurant.name,imageUrl:restaurant.imageUrl||"",area:restaurant.area,address:restaurant.address||"",latitude:restaurant.latitude||restaurant.longitude?String(restaurant.latitude??""):"",longitude:restaurant.latitude||restaurant.longitude?String(restaurant.longitude??""):"",commissionPercent:restaurant.commissionPercent===null?"":String(restaurant.commissionPercent)});
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const save=async(e:React.FormEvent)=>{e.preventDefault();setBusy(true);setError("");
    try{
      const hasLatitude=form.latitude.trim()!=="",hasLongitude=form.longitude.trim()!=="";
      if(hasLatitude!==hasLongitude)throw new Error("Enter both latitude and longitude, or leave both blank.");
      const latitude=hasLatitude?Number(form.latitude):undefined,longitude=hasLongitude?Number(form.longitude):undefined;
      if(hasLatitude&&(!Number.isFinite(latitude)||latitude! < -90||latitude! > 90||!Number.isFinite(longitude)||longitude! < -180||longitude! > 180))throw new Error("Enter valid coordinates (latitude −90 to 90, longitude −180 to 180).");
      await adminApi(`/restaurants/${restaurant.id}`,{method:"PATCH",body:JSON.stringify({name:form.name,imageUrl:form.imageUrl||null,area:form.area,address:form.address,latitude:form.latitude===""?undefined:Number(form.latitude),longitude:form.longitude===""?undefined:Number(form.longitude),commissionPercent:form.commissionPercent===""?null:Number(form.commissionPercent)})});
      onSaved();
    }catch(e){setError(e instanceof Error?e.message:"Could not save this vendor");}finally{setBusy(false);}
  };
  return <form className="auth-form inline-form" onSubmit={(e)=>void save(e)}>
    <ImageUploadField label="Shop / restaurant photo" value={form.imageUrl} onChange={(imageUrl)=>setForm({...form,imageUrl})}/>
    <label>Business name<input required value={form.name} onChange={(e)=>setForm({...form,name:e.target.value})}/></label>
    <label>Address<input required value={form.address} onChange={(e)=>setForm({...form,address:e.target.value})}/></label>
    <label>Area<input required value={form.area} onChange={(e)=>setForm({...form,area:e.target.value})}/></label>
    <div className="vendor-row-actions" style={{display:"flex",gap:8,flexWrap:"wrap"}}>
      <label>Exact latitude<input type="number" step="any" min="-90" max="90" inputMode="decimal" value={form.latitude} onChange={(e)=>setForm({...form,latitude:e.target.value})}/></label>
      <label>Exact longitude<input type="number" step="any" min="-180" max="180" inputMode="decimal" value={form.longitude} onChange={(e)=>setForm({...form,longitude:e.target.value})}/></label>
      <button type="button" className="secondary" disabled={busy} onClick={()=>{setError("");if(!navigator.geolocation){setError("This browser does not support location access.");return;}setBusy(true);navigator.geolocation.getCurrentPosition((position)=>{setForm(current=>({...current,latitude:position.coords.latitude.toFixed(6),longitude:position.coords.longitude.toFixed(6)}));setBusy(false);},reason=>{setError(reason.message||"Allow location access and try again.");setBusy(false);},{enableHighAccuracy:true,timeout:15000,maximumAge:0});}}>{busy?"Getting GPS…":"Use current GPS"}</button>
    </div>
    <label>Commission rate (%)<input type="number" min="0" max="100" step="0.1" placeholder="Platform default" value={form.commissionPercent} onChange={(e)=>setForm({...form,commissionPercent:e.target.value})}/></label>
    <p className="muted-note">Saving exact coordinates updates the business map pin. If you leave them blank, changing the address or area re-derives the pin automatically.</p>
    {error&&<p className="auth-error">{error}</p>}
    <button className="primary" disabled={busy}>{busy?"Saving…":"Save vendor"}</button>
  </form>;
}

function RestaurantAutomationPanel({restaurant,onChange}:{restaurant:AdminRestaurant;onChange:()=>Promise<void>}){
  const [form,setForm]=useState({
    autoAcceptanceMode:restaurant.autoAcceptanceMode||"MANUAL",
    temporaryBusyMode:restaurant.temporaryBusyMode,
    maxSimultaneousOrders:String(restaurant.maxSimultaneousOrders||12),
    averagePreparationMinutes:String(restaurant.averagePreparationMinutes||25),
    maximumQueue:String(restaurant.maximumQueue||20)
  });
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const save=async(e:React.FormEvent)=>{e.preventDefault();setBusy(true);setError("");
    try{
      await adminApi(`/restaurants/${restaurant.id}/automation`,{method:"PATCH",body:JSON.stringify({
        autoAcceptanceMode:form.autoAcceptanceMode,
        temporaryBusyMode:form.temporaryBusyMode,
        maxSimultaneousOrders:Number(form.maxSimultaneousOrders),
        averagePreparationMinutes:Number(form.averagePreparationMinutes),
        maximumQueue:Number(form.maximumQueue)
      })});
      await onChange();
    }catch(e){setError(e instanceof Error?e.message:"Could not save restaurant automation");}finally{setBusy(false);}
  };
  return <form className="auth-form inline-form" onSubmit={(e)=>void save(e)}>
    <label>Acceptance flow
      <select value={form.autoAcceptanceMode} onChange={(e)=>setForm({...form,autoAcceptanceMode:e.target.value as AdminRestaurant["autoAcceptanceMode"]})}>
        <option value="MANUAL">Manual accept in Vendor App</option>
        <option value="AUTOMATIC">Always auto-accept</option>
        <option value="SMART_AUTOMATIC">Smart auto-accept by capacity</option>
      </select>
    </label>
    <label>Max simultaneous live orders<input required type="number" min="1" max="200" value={form.maxSimultaneousOrders} onChange={(e)=>setForm({...form,maxSimultaneousOrders:e.target.value})}/></label>
    <label>Average preparation minutes<input required type="number" min="1" max="240" value={form.averagePreparationMinutes} onChange={(e)=>setForm({...form,averagePreparationMinutes:e.target.value})}/></label>
    <label>Maximum queue<input required type="number" min="1" max="500" value={form.maximumQueue} onChange={(e)=>setForm({...form,maximumQueue:e.target.value})}/></label>
    <label className="checkbox-label"><input type="checkbox" checked={form.temporaryBusyMode} onChange={(e)=>setForm({...form,temporaryBusyMode:e.target.checked})}/>Temporary busy mode</label>
    <p className="muted-note">Smart auto-accept only works when the restaurant is open, active, not in busy mode, and below these limits.</p>
    {error&&<p className="auth-error">{error}</p>}
    <button className="primary" disabled={busy}>{busy?"Saving…":"Save restaurant automation"}</button>
  </form>;
}

function VendorTeamPanel({restaurantId}:{restaurantId:string}){
  const [team,setTeam]=useState<AdminVendorTeamMember[]|null>(null);
  const [showAdd,setShowAdd]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const load=useCallback(async()=>{try{const r=await adminApi<{users:AdminVendorTeamMember[]}>(`/restaurants/${restaurantId}/users`);setTeam(r.users);setError("");}catch(e){setError(e instanceof Error?e.message:"Could not load the vendor's team");}},[restaurantId]);
  useEffect(()=>{const initial=setTimeout(()=>void load(),0);return()=>clearTimeout(initial);},[load]);

  const setStatus=async(userId:string,status:string)=>{setBusy(true);try{await adminApi(`/restaurants/${restaurantId}/users/${userId}`,{method:"PATCH",body:JSON.stringify({status})});await load();}catch(e){setError(e instanceof Error?e.message:"Could not update this user");}finally{setBusy(false);}};
  const togglePermission=async(member:AdminVendorTeamMember,permission:string)=>{
    if(member.isPrimaryOwner)return; // owner always has every permission, nothing to toggle
    const next=member.permissions.includes(permission)?member.permissions.filter((p)=>p!==permission):[...member.permissions,permission];
    setBusy(true);
    try{await adminApi(`/restaurants/${restaurantId}/users/${member.id}`,{method:"PATCH",body:JSON.stringify({permissions:next})});await load();}
    catch(e){setError(e instanceof Error?e.message:"Could not update permissions");}finally{setBusy(false);}
  };
  const resetAccess=async(userId:string)=>{const password=prompt("Enter a new temporary password (minimum 8 characters), or leave blank to only sign out existing devices:")??"";if(password&&password.length<8){setError("Password must be at least 8 characters.");return;}setBusy(true);try{await adminApi(`/restaurants/${restaurantId}/users/${userId}/reset-access`,{method:"POST",body:JSON.stringify({password})});}catch(e){setError(e instanceof Error?e.message:"Could not reset access");}finally{setBusy(false);}};
  const remove=async(userId:string)=>{if(!confirm("Remove this vendor user?"))return;setBusy(true);try{await adminApi(`/restaurants/${restaurantId}/users/${userId}`,{method:"DELETE"});await load();}catch(e){setError(e instanceof Error?e.message:"Could not remove this user");}finally{setBusy(false);}};

  return <div className="team-panel">
    {error&&<p className="auth-error">{error}</p>}
    {team===null?<p className="muted-note">Loading team…</p>:!team.length?<p className="muted-note">No vendor users yet.</p>:
      <div className="team-list">{team.map((m)=><div key={m.id} className="team-member">
        <div className="team-member-head">
          <b>{m.name}</b><small>{m.email}{m.staffTitle?` • ${m.staffTitle}`:""} • {label(m.role)}{m.isPrimaryOwner?" • Owner":""}</small>
          <span className={`status status-${m.status.toLowerCase()}`}>● {label(m.status)}</span>
        </div>
        <div className="permission-grid">
          {VENDOR_PERMISSIONS.map((p)=><label key={p} className="checkbox-label small">
            <input type="checkbox" disabled={busy||m.isPrimaryOwner} checked={m.isPrimaryOwner||m.permissions.includes(p)} onChange={()=>void togglePermission(m,p)}/>
            {label(p.replace("CAN_",""))}
          </label>)}
        </div>
        <div className="team-member-actions">
          {m.status==="ACTIVE"?<button className="secondary" disabled={busy} onClick={()=>void setStatus(m.id,"SUSPENDED")}>Suspend</button>:<button className="secondary" disabled={busy} onClick={()=>void setStatus(m.id,"ACTIVE")}>Activate</button>}
          <button className="secondary" disabled={busy} onClick={()=>void resetAccess(m.id)}>Reset login access</button>
          {!m.isPrimaryOwner&&<button className="secondary danger-text" disabled={busy} onClick={()=>void remove(m.id)}>Remove</button>}
        </div>
      </div>)}</div>}
    <PrimaryActionButton label={showAdd?"Cancel":"+ Add Vendor User"} onClick={()=>setShowAdd(!showAdd)}/>
    {showAdd&&<AddVendorUserForm restaurantId={restaurantId} onCreated={()=>{setShowAdd(false);void load();}}/>}
  </div>;
}

function AddVendorUserForm({restaurantId,onCreated}:{restaurantId:string;onCreated:()=>void}){
  const [form,setForm]=useState({name:"",email:"",phone:"",role:"VENDOR_STAFF",staffTitle:"",initialPassword:""});
  const [permissions,setPermissions]=useState<string[]>(["CAN_VIEW_ORDERS"]);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const togglePerm=(p:string)=>setPermissions(permissions.includes(p)?permissions.filter((x)=>x!==p):[...permissions,p]);
  const submit=async(e:React.FormEvent)=>{e.preventDefault();setBusy(true);setError("");
    try{
      await adminApi(`/restaurants/${restaurantId}/users`,{method:"POST",body:JSON.stringify({name:form.name,email:form.email,phone:form.phone||undefined,role:form.role,staffTitle:form.staffTitle||null,initialPassword:form.initialPassword,permissions})});
      onCreated();
    }catch(e){setError(e instanceof Error?e.message:"Could not create this vendor user");}finally{setBusy(false);}
  };
  return <form className="auth-form inline-form" onSubmit={(e)=>void submit(e)}>
    <label>Full name<input required value={form.name} onChange={(e)=>setForm({...form,name:e.target.value})}/></label>
    <label>Email<input required type="email" value={form.email} onChange={(e)=>setForm({...form,email:e.target.value})}/></label>
    <label>Phone (optional)<input value={form.phone} onChange={(e)=>setForm({...form,phone:e.target.value})}/></label>
    <label>Title (e.g. Kitchen Staff)<input value={form.staffTitle} onChange={(e)=>setForm({...form,staffTitle:e.target.value})}/></label>
    <PasswordField label="Initial password" value={form.initialPassword} onChange={(value)=>setForm({...form,initialPassword:value})}/>
    <label>Role
      <select value={form.role} onChange={(e)=>setForm({...form,role:e.target.value})}>
        <option value="VENDOR_OWNER">Owner</option>
        <option value="VENDOR_MANAGER">Manager</option>
        <option value="VENDOR_STAFF">Staff</option>
      </select>
    </label>
    <div className="permission-grid">{VENDOR_PERMISSIONS.map((p)=><label key={p} className="checkbox-label small"><input type="checkbox" checked={permissions.includes(p)} onChange={()=>togglePerm(p)}/>{label(p.replace("CAN_",""))}</label>)}</div>
    <p className="muted-note">They can sign in with this password or request an email OTP. Existing sessions are always revocable here.</p>
    {error&&<p className="auth-error">{error}</p>}
    <button className="primary" disabled={busy}>{busy?"Creating…":"Create vendor user"}</button>
  </form>;
}

function VendorPercentOffersPanel({restaurantId}:{restaurantId:string}){
  const [coupons,setCoupons]=useState<AdminCoupon[]|null>(null);
  const [showAdd,setShowAdd]=useState(false);
  const [form,setForm]=useState({title:"",percent:"",minOrder:"0"});
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const load=useCallback(async()=>{try{const r=await adminApi<{coupons:AdminCoupon[]}>("/coupons");setCoupons(r.coupons.filter((c)=>c.targetRestaurantIds.includes(restaurantId)));setError("");}catch(e){setError(e instanceof Error?e.message:"Could not load offers");}},[restaurantId]);
  useEffect(()=>{const initial=setTimeout(()=>void load(),0);return()=>clearTimeout(initial);},[load]);

  const add=async(e:React.FormEvent)=>{e.preventDefault();setBusy(true);setError("");
    try{
      const code=`${(form.title.toLowerCase().replace(/[a-z0-9]+/g,"").slice(0,10)||"offer")}${Date.now().toString(36)}`.toUpperCase();
      await adminApi("/coupons",{method:"POST",body:JSON.stringify({code,title:form.title,type:"PERCENT",value:Number(form.percent),minOrder:Number(form.minOrder)||0,targetRestaurantIds:[restaurantId]})});
      setForm({title:"",percent:"",minOrder:"0"});setShowAdd(false);await load();
    }catch(e){setError(e instanceof Error?e.message:"Could not add this offer");}finally{setBusy(false);}
  };
  const toggle=async(c:AdminCoupon)=>{setBusy(true);try{await adminApi(`/coupons/${c.id}`,{method:"PATCH",body:JSON.stringify({active:!c.active})});await load();}catch(e){setError(e instanceof Error?e.message:"Could not update this offer");}finally{setBusy(false);}};
  const remove=async(c:AdminCoupon)=>{setBusy(true);try{await adminApi(`/coupons/${c.id}`,{method:"DELETE"});await load();}catch(e){setError(e instanceof Error?e.message:"Could not remove this offer");}finally{setBusy(false);}};

  return <div className="team-panel">
    {error&&<p className="auth-error">{error}</p>}
    <p className="muted-note">These are real, functioning percentage discounts customers can apply at checkout for this vendor (not just a display banner).</p>
    {coupons===null?<p className="muted-note">Loading offers…</p>:!coupons.length?<p className="muted-note">No percentage offers for this vendor yet.</p>:
      <div className="team-list">{coupons.map((c)=><div key={c.id} className="team-member">
        <div className="team-member-head">
          <b>{c.title||c.code}</b><small>{c.value}% off{c.minOrder?` • Min order ₹${c.minOrder}`:""} • Code {c.code}</small>
          <span className={`status status-${c.active?"active":"suspended"}`}>● {c.active?"Active":"Paused"}</span>
        </div>
        <div className="team-member-actions">
          <button className="secondary" disabled={busy} onClick={()=>void toggle(c)}>{c.active?"Pause":"Activate"}</button>
          <button className="secondary danger-text" disabled={busy} onClick={()=>void remove(c)}>Remove</button>
        </div>
      </div>)}</div>}
    <PrimaryActionButton label={showAdd?"Cancel":"+ Add % Offer"} onClick={()=>setShowAdd(!showAdd)}/>
    {showAdd&&<form className="auth-form inline-form" onSubmit={(e)=>void add(e)}>
      <label>{'Offer title (e.g. "Weekend 20% off")'}<input required value={form.title} onChange={(e)=>setForm({...form,title:e.target.value})}/></label>
      <label>Discount (%)<input required type="number" min="1" max="100" value={form.percent} onChange={(e)=>setForm({...form,percent:e.target.value})}/></label>
      <label>Minimum order (₹, optional)<input type="number" min="0" value={form.minOrder} onChange={(e)=>setForm({...form,minOrder:e.target.value})}/></label>
      {error&&<p className="auth-error">{error}</p>}
      <button className="primary" disabled={busy}>{busy?"Adding…":"Add offer"}</button>
    </form>}
  </div>;
}

type AdminMenuItem = { id:string; name:string; description:string; imageUrl:string|null; price:number; discountPercent:number; veg:boolean; available:boolean; categoryId:string };

function VendorMenuGrid({restaurant,onBack}:{restaurant:Pick<AdminRestaurant,"id"|"name">;onBack:()=>void}){
  const [items,setItems]=useState<AdminMenuItem[]|null>(null);
  const [showAdd,setShowAdd]=useState(false);
  const [editingItem,setEditingItem]=useState<AdminMenuItem|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const load=useCallback(async()=>{try{const r=await adminApi<{items:AdminMenuItem[]}>(`/restaurants/${restaurant.id}/menu`);setItems(r.items);setError("");}catch(e){setError(e instanceof Error?e.message:"Could not load this restaurant's menu");}},[restaurant.id]);
  useEffect(()=>{const initial=setTimeout(()=>void load(),0);return()=>clearTimeout(initial);},[load]);

  const toggleAvailable=async(item:AdminMenuItem)=>{setBusy(true);try{await adminApi(`/restaurants/${restaurant.id}/menu/${item.id}`,{method:"PATCH",body:JSON.stringify({available:!item.available})});await load();}catch(e){setError(e instanceof Error?e.message:"Could not update this item");}finally{setBusy(false);}};
  const remove=async(item:AdminMenuItem)=>{if(!confirm(`Delete "${item.name}"?`))return;setBusy(true);try{await adminApi(`/restaurants/${restaurant.id}/menu/${item.id}`,{method:"DELETE"});await load();}catch(e){setError(e instanceof Error?e.message:"Could not delete this item");}finally{setBusy(false);}};

  return <WorkspacePage eyebrow={`MENU — ${restaurant.name.toUpperCase()}`} title="Menu items" copy="Every dish on this vendor's menu, with photos, pricing and per-item discounts.">
    <button className="secondary" style={{marginBottom:14}} onClick={onBack}>← Back to vendors</button>
    {error&&<p className="auth-error">{error}</p>}
    <div className="menu-grid-toolbar">
      <PrimaryActionButton label={showAdd?"Cancel":"+ Add Menu Item"} onClick={()=>{setEditingItem(null);setShowAdd(!showAdd);}}/>
    </div>
    {showAdd&&<MenuItemForm restaurantId={restaurant.id} onDone={()=>{setShowAdd(false);void load();}}/>}
    {items===null?<Empty title="Loading…" copy="Fetching this vendor's menu."/>:!items.length?<Empty title="No menu items yet" copy="Add the first dish above."/>:
    <div className="menu-grid">{items.map((item)=><article key={item.id} className="menu-card">
      {item.imageUrl?<img src={item.imageUrl} alt="" className="menu-card-image"/>:<div className="menu-card-image menu-card-image-empty">No photo</div>}
      {item.discountPercent>0&&<span className="menu-card-discount">{item.discountPercent}% OFF</span>}
      <div className="menu-card-body">
        <b>{item.name}</b>
        <small>{item.veg?"Veg":"Non-veg"} • ₹{item.price}</small>
        {item.description&&<p className="muted-note">{item.description}</p>}
        <span className={`status status-${item.available?"active":"suspended"}`}>● {item.available?"Available":"Unavailable"}</span>
      </div>
      {editingItem?.id===item.id?<MenuItemForm restaurantId={restaurant.id} item={item} onDone={()=>{setEditingItem(null);void load();}}/>:
      <div className="menu-card-actions">
        <button className="secondary" disabled={busy} onClick={()=>{setShowAdd(false);setEditingItem(item);}}>Edit</button>
        <button className="secondary" disabled={busy} onClick={()=>void toggleAvailable(item)}>{item.available?"Mark unavailable":"Mark available"}</button>
        <button className="secondary danger-text" disabled={busy} onClick={()=>void remove(item)}>Delete</button>
      </div>}
    </article>)}</div>}
  </WorkspacePage>;
}

function MenuItemForm({restaurantId,item,onDone}:{restaurantId:string;item?:AdminMenuItem;onDone:()=>void}){
  const [form,setForm]=useState({name:item?.name||"",description:item?.description||"",imageUrl:item?.imageUrl||"",price:item?item.price!==undefined?String(item.price):"":"",discountPercent:item?String(item.discountPercent||0):"0",categoryKey:item?.categoryId||"mains",veg:item?item.veg:true});
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const submit=async(e:React.FormEvent)=>{e.preventDefault();setBusy(true);setError("");
    try{
      const body=JSON.stringify({name:form.name,description:form.description,imageUrl:form.imageUrl||null,price:Number(form.price),discountPercent:Number(form.discountPercent)||0,categoryKey:form.categoryKey,veg:form.veg});
      if(item)await adminApi(`/restaurants/${restaurantId}/menu/${item.id}`,{method:"PATCH",body});
      else await adminApi(`/restaurants/${restaurantId}/menu`,{method:"POST",body});
      onDone();
    }catch(e){setError(e instanceof Error?e.message:"Could not save this menu item");}finally{setBusy(false);}
  };
  return <form className="auth-form inline-form" onSubmit={(e)=>void submit(e)}>
    <ImageUploadField label="Dish photo" value={form.imageUrl} onChange={(imageUrl)=>setForm({...form,imageUrl})}/>
    <label>Dish name<input required value={form.name} onChange={(e)=>setForm({...form,name:e.target.value})}/></label>
    <label>Description (optional)<input value={form.description} onChange={(e)=>setForm({...form,description:e.target.value})}/></label>
    <label>Price (₹)<input required type="number" min="1" value={form.price} onChange={(e)=>setForm({...form,price:e.target.value})}/></label>
    <label>Discount (%, optional)<input type="number" min="0" max="100" value={form.discountPercent} onChange={(e)=>setForm({...form,discountPercent:e.target.value})}/></label>
    <label>Category key (e.g. mains, starters)<input required value={form.categoryKey} onChange={(e)=>setForm({...form,categoryKey:e.target.value})}/></label>
    <label className="checkbox-label"><input type="checkbox" checked={form.veg} onChange={(e)=>setForm({...form,veg:e.target.checked})}/>Vegetarian</label>
    {error&&<p className="auth-error">{error}</p>}
    <button className="primary" disabled={busy}>{busy?"Saving…":item?"Save changes":"Add menu item"}</button>
  </form>;
}

type AdminCustomerRow = { id:string; name:string; email:string; phone:string|null; status:string; joinedAt:string; orders:number; completedOrders:number; cancelledOrders:number; totalSpend:number; lastOrderAt:string|null };

function AdminCustomers(){
  const [customers,setCustomers]=useState<AdminCustomerRow[]|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const load=useCallback(async()=>{try{const r=await adminApi<{customers:AdminCustomerRow[]}>("/customers");setCustomers(r.customers);setError("");}catch(e){setError(e instanceof Error?e.message:"Could not load customers");}},[]);
  useEffect(()=>{const initial=setTimeout(()=>void load(),0);return()=>clearTimeout(initial);},[load]);
  const setStatus=async(id:string,status:string)=>{setBusy(true);try{await adminApi(`/customers/${id}/status`,{method:"PATCH",body:JSON.stringify({status})});await load();}catch(e){setError(e instanceof Error?e.message:"Could not update this customer");}finally{setBusy(false);}};

  return <WorkspacePage eyebrow="CUSTOMER ACCOUNTS" title="Customers" copy="Every registered customer, their order history and account status.">
    {error&&<p className="auth-error">{error}</p>}
    {customers===null?<Empty title="Loading…" copy="Fetching customers."/>:!customers.length?<Empty title="No customers yet" copy="Customers appear here once they sign up in the app."/>:
    <div className="directory">{customers.map((c)=><article key={c.id}>
      <i>{c.name[0]||"?"}</i>
      <span><b>{c.name}</b><small>{c.email}{c.phone?` • ${c.phone}`:""} • {c.orders} orders ({c.completedOrders} completed, {c.cancelledOrders} cancelled) • {money(c.totalSpend)} lifetime</small></span>
      <span className={`status status-${c.status.toLowerCase()}`}>● {label(c.status)}</span>
      {c.status==="ACTIVE"?<button className="secondary" disabled={busy} onClick={()=>void setStatus(c.id,"SUSPENDED")}>Suspend</button>:<button className="secondary" disabled={busy} onClick={()=>void setStatus(c.id,"ACTIVE")}>Activate</button>}
    </article>)}</div>}
  </WorkspacePage>;
}

type AdminPartnerRow = { id:string; name:string; email:string; phone:string|null; photoUrl:string|null; vehicleType:string|null; vehicleNumber:string|null; licenceNumber:string|null; rcNumber:string|null; aadhaarNumber:string|null; panNumber:string|null; bankDetails:{accountNumber?:string;ifsc?:string;accountHolderName?:string}|null; status:string; partnerApprovalStatus:string; partnerOnline:boolean; partnerBusy:boolean; partnerRating:number; partnerCompletedDeliveries:number };

function AdminPartners(){
  const [partners,setPartners]=useState<AdminPartnerRow[]|null>(null);
  const [showCreate,setShowCreate]=useState(false);
  const [created,setCreated]=useState<{name:string;partnerId:string;email:string;phone:string;vehicle:string;approval:string;password:string}|null>(null);
  const [editing,setEditing]=useState<string|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const load=useCallback(async()=>{try{const r=await adminApi<{partners:AdminPartnerRow[]}>("/partners");setPartners(r.partners);setError("");}catch(e){setError(e instanceof Error?e.message:"Could not load delivery partners");}},[]);
  useEffect(()=>{const initial=setTimeout(()=>void load(),0);const t=setInterval(()=>void load(),8000);return()=>{clearTimeout(initial);clearInterval(t);};},[load]);
  const setApproval=async(id:string,approvalStatus:string)=>{setBusy(true);try{await adminApi(`/partners/${id}/approval`,{method:"PATCH",body:JSON.stringify({approvalStatus})});await load();}catch(e){setError(e instanceof Error?e.message:"Could not update approval");}finally{setBusy(false);}};
  const setStatus=async(id:string,status:string)=>{setBusy(true);try{await adminApi(`/partners/${id}/status`,{method:"PATCH",body:JSON.stringify({status})});await load();}catch(e){setError(e instanceof Error?e.message:"Could not update status");}finally{setBusy(false);}};
  const remove=async(p:AdminPartnerRow)=>{if(!confirm(`Delete "${p.name}"? Partners with delivery history are disabled instead of permanently deleted.`))return;setBusy(true);try{const res=await adminApi<{deleted:boolean;disabled?:boolean}>(`/partners/${p.id}`,{method:"DELETE"});await load();if(res.disabled)alert(`"${p.name}" has delivery history, so the account was disabled instead of deleted.`);}catch(e){setError(e instanceof Error?e.message:"Could not delete this partner");}finally{setBusy(false);}};

  return <WorkspacePage eyebrow="DELIVERY FLEET" title="Delivery partners" copy="Approve new partners, and control who can go online and receive deliveries.">
    {error&&<p className="auth-error">{error}</p>}
    <FlowSteps steps={[
      ["1","Create partner login","Enter identity, KYC documents, bank details and a temporary password."],
      ["2","Verify & approve","Keep pending until documents are checked, or approve immediately."],
      ["3","Keep active","Only active and approved partners can go online."],
      ["4","Partner goes online","The Partner app receives offers only after online + location update."],
    ]}/>
    <PrimaryActionButton label={showCreate?"Cancel":"+ Create Delivery Partner"} onClick={()=>setShowCreate(!showCreate)}/>
    {created&&<AccountCreatedNotice title="Delivery partner created" onDismiss={()=>setCreated(null)} details={[["Partner",created.name],["Partner ID",created.partnerId],["Login",created.email],["Mobile",created.phone],["Vehicle",created.vehicle],["Approval",created.approval],["Temporary password",created.password]]}/>}
    {showCreate&&<CreatePartnerForm onCreated={(record)=>{setShowCreate(false);setCreated(record);void load();}}/>}
    {partners===null?<Empty title="Loading…" copy="Fetching delivery partners."/>:!partners.length?<Empty title="No delivery partners yet" copy="Create one above to get started."/>:
    <div className="data-table-wrap">
      <table className="data-table partners-table">
        <thead>
          <tr>
            <th>Partner</th>
            <th>Partner ID</th>
            <th>Email</th>
            <th>Mobile</th>
            <th>Vehicle</th>
            <th>Rating</th>
            <th>Deliveries</th>
            <th>Status</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {partners.map((p)=><Fragment key={p.id}>
            <tr>
              <td>
                <div className="data-table-person">
                  {p.photoUrl?<img src={p.photoUrl} alt="" className="vendor-thumb"/>:<i>{p.name[0]||"?"}</i>}
                  <b>{p.name}</b>
                </div>
              </td>
              <td><code className="data-table-id">{p.id}</code></td>
              <td>{p.email}</td>
              <td><b>{p.phone||"—"}</b></td>
              <td>{[p.vehicleType,p.vehicleNumber].filter(Boolean).join(" ")||"—"}</td>
              <td>★ {(p.partnerRating||0).toFixed(1)}</td>
              <td>{p.partnerCompletedDeliveries}</td>
              <td><span className={`status status-${p.partnerOnline?"online":"suspended"}`}>● {p.partnerBusy?"On a delivery":p.partnerOnline?"Online":"Offline"}</span></td>
              <td>
                <div className="data-table-actions">
                  {p.partnerApprovalStatus==="PENDING"?<>
                    <button className="secondary" disabled={busy} onClick={()=>void setApproval(p.id,"APPROVED")}>Approve</button>
                    <button className="secondary danger-text" disabled={busy} onClick={()=>void setApproval(p.id,"REJECTED")}>Reject</button>
                  </>:p.status==="ACTIVE"?
                    <button className="secondary" disabled={busy} onClick={()=>void setStatus(p.id,"SUSPENDED")}>Suspend</button>:
                    <button className="secondary" disabled={busy} onClick={()=>void setStatus(p.id,"ACTIVE")}>Activate</button>}
                  <button className="secondary" onClick={()=>setEditing(editing===p.id?null:p.id)}>{editing===p.id?"Cancel":"Edit"}</button>
                  <button className="secondary danger-text" disabled={busy} onClick={()=>void remove(p)}>Delete</button>
                </div>
              </td>
            </tr>
            {editing===p.id&&<tr className="data-table-edit-row"><td colSpan={9}><EditPartnerForm partner={p} onSaved={()=>{setEditing(null);void load();}}/></td></tr>}
          </Fragment>)}
        </tbody>
      </table>
    </div>}
  </WorkspacePage>;
}

function CreatePartnerForm({onCreated}:{onCreated:(record:{name:string;partnerId:string;email:string;phone:string;vehicle:string;approval:string;password:string})=>void}){
  const [form,setForm]=useState({name:"",email:"",phone:"",photoUrl:"",vehicleType:"Bike",vehicleNumber:"",licenceNumber:"",aadhaarNumber:"",panNumber:"",bankAccountNumber:"",bankIfsc:"",bankAccountHolderName:"",initialPassword:"",approveNow:true});
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const submit=async(e:React.FormEvent)=>{e.preventDefault();setBusy(true);setError("");
    try{
      const res=await adminApi<{partner:{id:string}}>("/partners",{method:"POST",body:JSON.stringify({
        name:form.name,email:form.email,phone:form.phone||undefined,photoUrl:form.photoUrl||null,
        vehicleType:form.vehicleType||null,vehicleNumber:form.vehicleNumber||null,licenceNumber:form.licenceNumber||null,
        aadhaarNumber:form.aadhaarNumber,panNumber:form.panNumber||undefined,
        bankDetails:(form.bankAccountNumber||form.bankIfsc||form.bankAccountHolderName)?{accountNumber:form.bankAccountNumber,ifsc:form.bankIfsc,accountHolderName:form.bankAccountHolderName}:null,
        initialPassword:form.initialPassword,approveNow:form.approveNow,
      })});
      const record={name:form.name,partnerId:res.partner.id,email:form.email,phone:form.phone,vehicle:[form.vehicleType,form.vehicleNumber].filter(Boolean).join(" • "),approval:form.approveNow?"Approved":"Pending approval",password:form.initialPassword};
      onCreated(record);
    }
    catch(e){setError(e instanceof Error?e.message:"Could not create this delivery partner");}finally{setBusy(false);}
  };
  return <form className="auth-form inline-form" onSubmit={(e)=>void submit(e)}>
    <ImageUploadField label="Partner photo" value={form.photoUrl} onChange={(photoUrl)=>setForm({...form,photoUrl})}/>
    <label>Full name<input required value={form.name} onChange={(e)=>setForm({...form,name:e.target.value})}/></label>
    <label>Email<input required type="email" value={form.email} onChange={(e)=>setForm({...form,email:e.target.value})}/></label>
    <label>Mobile number<input required value={form.phone} onChange={(e)=>setForm({...form,phone:e.target.value})}/></label>
    <label>Aadhaar number<input required inputMode="numeric" maxLength={12} value={form.aadhaarNumber} onChange={(e)=>setForm({...form,aadhaarNumber:e.target.value.replace(/\D/g,"")})}/></label>
    <label>PAN (optional)<input value={form.panNumber} onChange={(e)=>setForm({...form,panNumber:e.target.value.toUpperCase()})}/></label>
    <label>Driving licence number (optional)<input value={form.licenceNumber} onChange={(e)=>setForm({...form,licenceNumber:e.target.value})}/></label>
    <label>Vehicle type<input value={form.vehicleType} onChange={(e)=>setForm({...form,vehicleType:e.target.value})}/></label>
    <label>Vehicle number<input value={form.vehicleNumber} onChange={(e)=>setForm({...form,vehicleNumber:e.target.value})}/></label>
    <p className="muted-note" style={{margin:"4px 0 -6px"}}>Bank account for delivery payouts</p>
    <label>Account number<input value={form.bankAccountNumber} onChange={(e)=>setForm({...form,bankAccountNumber:e.target.value})}/></label>
    <label>IFSC<input value={form.bankIfsc} onChange={(e)=>setForm({...form,bankIfsc:e.target.value.toUpperCase()})}/></label>
    <label>Account holder name<input value={form.bankAccountHolderName} onChange={(e)=>setForm({...form,bankAccountHolderName:e.target.value})}/></label>
    <PasswordField label="Temporary password" value={form.initialPassword} onChange={(value)=>setForm({...form,initialPassword:value})}/>
    <label className="checkbox-label"><input type="checkbox" checked={form.approveNow} onChange={(e)=>setForm({...form,approveNow:e.target.checked})}/>Approve this partner immediately</label>
    <p className="muted-note">The partner ID is generated automatically. A welcome email with the login email and temporary password is sent on creation.</p>
    {error&&<p className="auth-error">{error}</p>}
    <button className="primary" disabled={busy}>{busy?"Creating…":"Create delivery partner"}</button>
  </form>;
}

function EditPartnerForm({partner,onSaved}:{partner:AdminPartnerRow;onSaved:()=>void}){
  const bank=partner.bankDetails||{};
  const [form,setForm]=useState({
    name:partner.name,
    phone:partner.phone||"",
    photoUrl:partner.photoUrl||"",
    vehicleType:partner.vehicleType||"",
    vehicleNumber:partner.vehicleNumber||"",
    licenceNumber:partner.licenceNumber||"",
    aadhaarNumber:partner.aadhaarNumber||"",
    panNumber:partner.panNumber||"",
    bankAccountNumber:bank.accountNumber||"",
    bankIfsc:bank.ifsc||"",
    bankAccountHolderName:bank.accountHolderName||"",
  });
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const save=async(e:React.FormEvent)=>{e.preventDefault();setBusy(true);setError("");
    try{
      await adminApi(`/partners/${partner.id}`,{method:"PATCH",body:JSON.stringify({
        name:form.name,
        phone:form.phone||null,
        photoUrl:form.photoUrl||null,
        vehicleType:form.vehicleType||null,
        vehicleNumber:form.vehicleNumber||null,
        licenceNumber:form.licenceNumber||null,
        aadhaarNumber:form.aadhaarNumber||null,
        panNumber:form.panNumber||null,
        bankDetails:(form.bankAccountNumber||form.bankIfsc||form.bankAccountHolderName)?{accountNumber:form.bankAccountNumber,ifsc:form.bankIfsc,accountHolderName:form.bankAccountHolderName}:null,
      })});
      onSaved();
    }catch(e){setError(e instanceof Error?e.message:"Could not save this delivery partner");}finally{setBusy(false);}
  };
  return <form className="auth-form inline-form" onSubmit={(e)=>void save(e)}>
    <ImageUploadField label="Partner photo" value={form.photoUrl} onChange={(photoUrl)=>setForm({...form,photoUrl})}/>
    <label>Full name<input required value={form.name} onChange={(e)=>setForm({...form,name:e.target.value})}/></label>
    <label>Mobile number<input required value={form.phone} onChange={(e)=>setForm({...form,phone:e.target.value})}/></label>
    <label>Aadhaar number<input inputMode="numeric" maxLength={12} value={form.aadhaarNumber} onChange={(e)=>setForm({...form,aadhaarNumber:e.target.value.replace(/\D/g,"")})}/></label>
    <label>PAN (optional)<input value={form.panNumber} onChange={(e)=>setForm({...form,panNumber:e.target.value.toUpperCase()})}/></label>
    <label>Driving licence number (optional)<input value={form.licenceNumber} onChange={(e)=>setForm({...form,licenceNumber:e.target.value})}/></label>
    <label>Vehicle type<input value={form.vehicleType} onChange={(e)=>setForm({...form,vehicleType:e.target.value})}/></label>
    <label>Vehicle number<input value={form.vehicleNumber} onChange={(e)=>setForm({...form,vehicleNumber:e.target.value})}/></label>
    <p className="muted-note" style={{margin:"4px 0 -6px"}}>Bank account for delivery payouts</p>
    <label>Account number<input value={form.bankAccountNumber} onChange={(e)=>setForm({...form,bankAccountNumber:e.target.value})}/></label>
    <label>IFSC<input value={form.bankIfsc} onChange={(e)=>setForm({...form,bankIfsc:e.target.value.toUpperCase()})}/></label>
    <label>Account holder name<input value={form.bankAccountHolderName} onChange={(e)=>setForm({...form,bankAccountHolderName:e.target.value})}/></label>
    {error&&<p className="auth-error">{error}</p>}
    <button className="primary" disabled={busy}>{busy?"Saving…":"Save partner"}</button>
  </form>;
}

type AdminLiveOrder = { id:string; orderNumber:string; customerName:string; customerPhone?:string|null; customerEmail?:string|null; restaurantName:string; restaurantPhone?:string|null; vendorPhone?:string|null; status:string; total:number; paymentStatus:string; deliveryOfferStatus:string; partner:{id:string;name:string|null;phone?:string|null;latitude:number|null;longitude:number|null;locationUpdatedAt:string|null}|null; createdAt:string; estimatedDeliveryMinutes:number };
type PhoneCustomerHit = { id:string; name:string; phone:string|null; email:string };
type PhoneMenuItem = { id:string; name:string; price:number; available:boolean; veg:boolean };
type PhonePartner = { id:string; name:string; phone:string|null; partnerOnline:boolean; partnerBusy:boolean; partnerApprovalStatus:string; status:string };
type PhoneRestaurant = { id:string; name:string; area:string; isOpen:boolean; status:string };

function AdminOrdersPage({orders,ordersMeta,act,busy,setOrdersPage,reload}:{orders:Order[];ordersMeta?:PageMeta;act:(x:Record<string,unknown>)=>Promise<boolean>;busy:boolean;setOrdersPage:(page:number)=>void;reload?:()=>void}){
  const [showPlace,setShowPlace]=useState(false);
  return <WorkspacePage eyebrow="ORDERS" title="Orders" copy="Monitor every job, or place a phone order for a customer who called the team.">
    <PrimaryActionButton label={showPlace?"Close phone order":"+ Place phone order"} onClick={()=>setShowPlace(!showPlace)}/>
    {showPlace&&<AdminPlaceOrder onPlaced={()=>setShowPlace(false)}/>}
    <OrdersTable orders={orders} act={act} busy={busy} reload={reload}/>
    <Pager meta={ordersMeta} onPage={setOrdersPage} busy={busy}/>
  </WorkspacePage>;
}

function AdminPlaceOrder({onPlaced}:{onPlaced:()=>void}){
  const [customerQuery,setCustomerQuery]=useState("");
  const [customerHits,setCustomerHits]=useState<PhoneCustomerHit[]>([]);
  const [customerId,setCustomerId]=useState("");
  const [customerName,setCustomerName]=useState("");
  const [customerPhone,setCustomerPhone]=useState("");
  const [house,setHouse]=useState("");
  const [street,setStreet]=useState("");
  const [landmark,setLandmark]=useState("");
  const [area,setArea]=useState("");
  const [city,setCity]=useState("Jangareddigudem");
  const [pincode,setPincode]=useState("");
  const [latitude,setLatitude]=useState("");
  const [longitude,setLongitude]=useState("");
  const [restaurants,setRestaurants]=useState<PhoneRestaurant[]>([]);
  const [restaurantId,setRestaurantId]=useState("");
  const [menu,setMenu]=useState<PhoneMenuItem[]>([]);
  const [cart,setCart]=useState<{foodItemId:string;name:string;price:number;quantity:number}[]>([]);
  const [partners,setPartners]=useState<PhonePartner[]>([]);
  const [fulfillmentMode,setFulfillmentMode]=useState<"VENDOR"|"RIDER">("VENDOR");
  const [partnerId,setPartnerId]=useState("");
  const [paymentMethod,setPaymentMethod]=useState("COD");
  const [notes,setNotes]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [success,setSuccess]=useState("");

  useEffect(()=>{
    const t=setTimeout(()=>void (async()=>{
      try{
        const [r,p]=await Promise.all([
          adminApi<{restaurants:AdminRestaurant[]}>("/restaurants"),
          adminApi<{partners:PhonePartner[]}>("/partners"),
        ]);
        setRestaurants(r.restaurants.map((x)=>({id:x.id,name:x.name,area:x.area,isOpen:x.isOpen,status:x.status})));
        setPartners(p.partners);
      }catch(e){setError(e instanceof Error?e.message:"Could not load restaurants or partners");}
    })(),0);
    return()=>clearTimeout(t);
  },[]);

  useEffect(()=>{
    if(customerQuery.trim().length<2){setCustomerHits([]);return;}
    const t=setTimeout(()=>void (async()=>{
      try{
        const r=await adminApi<{customers:PhoneCustomerHit[]}>(`/customers?q=${encodeURIComponent(customerQuery.trim())}`);
        setCustomerHits(r.customers.slice(0,8));
      }catch{setCustomerHits([]);}
    })(),280);
    return()=>clearTimeout(t);
  },[customerQuery]);

  useEffect(()=>{
    if(!restaurantId){setMenu([]);setCart([]);return;}
    const t=setTimeout(()=>void (async()=>{
      try{
        const r=await adminApi<{items:PhoneMenuItem[]}>(`/restaurants/${restaurantId}/menu`);
        setMenu(r.items.filter((i)=>i.available));
        setCart([]);
      }catch(e){setError(e instanceof Error?e.message:"Could not load menu");setMenu([]);}
    })(),0);
    return()=>clearTimeout(t);
  },[restaurantId]);

  const pickCustomer=async(c:PhoneCustomerHit)=>{
    setCustomerId(c.id);setCustomerName(c.name);setCustomerPhone(c.phone||"");setCustomerQuery("");setCustomerHits([]);
    try{
      const detail=await adminApi<{customer:{addresses:{house:string;street:string;landmark:string;area:string;city:string;pincode:string;latitude:number;longitude:number;isDefault:boolean}[]}}>(`/customers/${c.id}`);
      const addr=detail.customer.addresses.find((a)=>a.isDefault)||detail.customer.addresses[0];
      if(addr){
        setHouse(addr.house||"");setStreet(addr.street||"");setLandmark(addr.landmark||"");
        setArea(addr.area||"");setCity(addr.city||"Jangareddigudem");setPincode(addr.pincode||"");
        setLatitude(addr.latitude!=null?String(addr.latitude):"");setLongitude(addr.longitude!=null?String(addr.longitude):"");
      }
    }catch{/* keep manual address entry */}
  };

  const addItem=(item:PhoneMenuItem)=>{
    setCart((prev)=>{
      const existing=prev.find((x)=>x.foodItemId===item.id);
      if(existing)return prev.map((x)=>x.foodItemId===item.id?{...x,quantity:x.quantity+1}:x);
      return [...prev,{foodItemId:item.id,name:item.name,price:item.price,quantity:1}];
    });
  };
  const setQty=(id:string,quantity:number)=>{
    setCart((prev)=>prev.map((x)=>x.foodItemId===id?{...x,quantity:Math.max(1,Math.min(50,quantity))}:x).filter((x)=>x.quantity>0));
  };
  const removeItem=(id:string)=>setCart((prev)=>prev.filter((x)=>x.foodItemId!==id));

  const availablePartners=partners.filter((p)=>p.status==="ACTIVE"&&p.partnerApprovalStatus==="APPROVED"&&p.partnerOnline&&!p.partnerBusy);
  const cartTotal=cart.reduce((s,x)=>s+x.price*x.quantity,0);

  const submit=async(e:React.FormEvent)=>{
    e.preventDefault();setBusy(true);setError("");setSuccess("");
    try{
      if(!restaurantId)throw new Error("Choose a restaurant / vendor.");
      if(!cart.length)throw new Error("Add at least one menu item.");
      if(!customerId&&(!customerName.trim()||!customerPhone.trim()))throw new Error("Search an existing customer or enter name and phone.");
      if(!house.trim()&&!street.trim()&&!area.trim())throw new Error("Enter the delivery address.");

      const payload={
        customerId:customerId||undefined,
        customerName:customerName.trim(),
        customerPhone:customerPhone.trim(),
        restaurantId,
        items:cart.map((x)=>({foodItemId:x.foodItemId,quantity:x.quantity})),
        paymentMethod,
        fulfillmentMode,
        partnerId:fulfillmentMode==="RIDER"&&partnerId?partnerId:undefined,
        notes:notes.trim()||undefined,
        deliveryAddress:{
          label:"Phone order",
          house:house.trim(),
          street:street.trim(),
          landmark:landmark.trim(),
          area:area.trim(),
          city:city.trim()||"Jangareddigudem",
          pincode:pincode.trim(),
          latitude:latitude?Number(latitude):undefined,
          longitude:longitude?Number(longitude):undefined,
          contactName:customerName.trim(),
          contactPhone:customerPhone.trim(),
        },
      };
      const result=await adminApi<{order:{orderNumber:string;id:string};assignment:{mode:string;partnerName?:string|null};addressApproximate?:boolean;customer:{created:boolean}}>("/orders/place",{method:"POST",body:JSON.stringify(payload)});
      const assignNote=result.assignment.mode==="ASSIGNED"?` Assigned to ${result.assignment.partnerName}.`:result.assignment.mode.startsWith("BROADCAST")?" Searching for a nearby rider.": " Sent to vendor.";
      setSuccess(`Order ${result.order.orderNumber} placed.${result.customer.created?" New customer account created.":""}${assignNote}${result.addressApproximate?" Map pin is approximate — refine lat/lng if needed.":""}`);
      setCart([]);setNotes("");setPartnerId("");
      setTimeout(()=>onPlaced(),1800);
    }catch(err){setError(err instanceof Error?err.message:"Could not place this phone order");}
    finally{setBusy(false);}
  };

  return <form className="auth-form inline-form phone-order-form" onSubmit={(e)=>void submit(e)}>
    <p><b>Place phone order</b> — for customers who call the team. Address coordinates are stored so the partner can open the drop on maps.</p>
    {error&&<p className="auth-error">{error}</p>}
    {success&&<p className="success-note">{success}</p>}

    <div className="catalog-level">
      <div className="catalog-level-head"><h2>1. Customer</h2><small>Search or enter new</small></div>
      <label>Search customer<input value={customerQuery} onChange={(e)=>setCustomerQuery(e.target.value)} placeholder="Name or phone…"/></label>
      {customerHits.length>0&&<div className="catalog-chips">{customerHits.map((c)=><button key={c.id} type="button" className="catalog-chip" onClick={()=>void pickCustomer(c)}>{c.name}{c.phone?` · ${c.phone}`:""}</button>)}</div>}
      <label>Name<input required value={customerName} onChange={(e)=>{setCustomerName(e.target.value);setCustomerId("");}}/></label>
      <label>Phone<input required value={customerPhone} onChange={(e)=>{setCustomerPhone(e.target.value);setCustomerId("");}} placeholder="+91…"/></label>
    </div>

    <div className="catalog-level">
      <div className="catalog-level-head"><h2>2. Delivery address</h2><small>Shown to the rider on maps</small></div>
      <label>House / flat<input value={house} onChange={(e)=>setHouse(e.target.value)} placeholder="H.No / flat"/></label>
      <label>Street / road<input value={street} onChange={(e)=>setStreet(e.target.value)}/></label>
      <label>Landmark (optional)<input value={landmark} onChange={(e)=>setLandmark(e.target.value)}/></label>
      <label>Area<input value={area} onChange={(e)=>setArea(e.target.value)}/></label>
      <label>City<input value={city} onChange={(e)=>setCity(e.target.value)}/></label>
      <label>Pincode<input value={pincode} onChange={(e)=>setPincode(e.target.value)}/></label>
      <label>Latitude (optional)<input value={latitude} onChange={(e)=>setLatitude(e.target.value)} placeholder="Auto-geocoded if empty"/></label>
      <label>Longitude (optional)<input value={longitude} onChange={(e)=>setLongitude(e.target.value)} placeholder="Auto-geocoded if empty"/></label>
      <p className="muted-note">If lat/lng are blank, Goocart geocodes the typed address so partners still get a map pin.</p>
    </div>

    <div className="catalog-level">
      <div className="catalog-level-head"><h2>3. Vendor & items</h2><small>Food menu from a restaurant</small></div>
      <label>Restaurant / vendor
        <select required value={restaurantId} onChange={(e)=>setRestaurantId(e.target.value)}>
          <option value="">Select…</option>
          {restaurants.map((r)=><option key={r.id} value={r.id}>{r.name}{r.area?` · ${r.area}`:""}{r.isOpen?"":" (closed)"}</option>)}
        </select>
      </label>
      {menu.length>0&&<div className="catalog-chips">{menu.slice(0,40).map((item)=><button key={item.id} type="button" className="catalog-chip" onClick={()=>addItem(item)}>{item.name} · {money(item.price)}</button>)}</div>}
      {cart.length>0&&<div className="inventory-list">{cart.map((line)=><article key={line.foodItemId}>
        <i>{line.name[0]}</i>
        <span><h3>{line.name}</h3><p>{money(line.price)} each</p></span>
        <div className="qty">
          <button type="button" onClick={()=>setQty(line.foodItemId,line.quantity-1)}>−</button>
          <b>{line.quantity}</b>
          <button type="button" onClick={()=>setQty(line.foodItemId,line.quantity+1)}>+</button>
        </div>
        <button type="button" className="secondary danger-text" onClick={()=>removeItem(line.foodItemId)}>Remove</button>
      </article>)}</div>}
      {cart.length>0&&<p className="muted-note">Items subtotal ~ {money(cartTotal)} (fees calculated on place)</p>}
    </div>

    <div className="catalog-level">
      <div className="catalog-level-head"><h2>4. Fulfillment</h2><small>Vendor kitchen or direct rider</small></div>
      <div className="catalog-chips">
        <button type="button" className={fulfillmentMode==="VENDOR"?"catalog-chip active":"catalog-chip"} onClick={()=>setFulfillmentMode("VENDOR")}>Send to vendor</button>
        <button type="button" className={fulfillmentMode==="RIDER"?"catalog-chip active":"catalog-chip"} onClick={()=>setFulfillmentMode("RIDER")}>Assign / find rider</button>
      </div>
      {fulfillmentMode==="VENDOR"?<p className="muted-note">Restaurant receives the order like a normal app order (accept → prepare → ready).</p>:
        <>
          <p className="muted-note">Skips vendor acceptance and goes straight to delivery dispatch. Drop address is on the order for maps.</p>
          <label>Rider (optional — leave blank to auto-find nearby)
            <select value={partnerId} onChange={(e)=>setPartnerId(e.target.value)}>
              <option value="">Auto-find available rider</option>
              {availablePartners.map((p)=><option key={p.id} value={p.id}>{p.name}{p.phone?` · ${p.phone}`:""} · online</option>)}
            </select>
          </label>
          {!availablePartners.length&&<p className="muted-note">No riders are online right now — order will still broadcast when possible.</p>}
        </>}
      <label>Payment
        <select value={paymentMethod} onChange={(e)=>setPaymentMethod(e.target.value)}>
          <option value="COD">Cash on delivery</option>
          <option value="UPI">UPI (prepaid)</option>
          <option value="CARD">Card (prepaid)</option>
          <option value="WALLET">Wallet (prepaid)</option>
        </select>
      </label>
      <label>Notes for kitchen / rider<input value={notes} onChange={(e)=>setNotes(e.target.value)} placeholder="Extra spicy, call on arrival…"/></label>
    </div>

    <div className="row-actions" style={{display:"flex",gap:8}}>
      <button className="primary" disabled={busy}>{busy?"Placing…":"Place phone order"}</button>
      <button type="button" className="secondary" onClick={onPlaced}>Cancel</button>
    </div>
  </form>;
}

function AdminLiveOrders({act,busy}:{act:(x:Record<string,unknown>)=>Promise<boolean>;busy:boolean}){
  const [orders,setOrders]=useState<AdminLiveOrder[]|null>(null);
  const [error,setError]=useState("");
  const [expanded,setExpanded]=useState<string|null>(null);
  const [showPlace,setShowPlace]=useState(false);
  const inFlight=useRef(false);
  const load=useCallback(async()=>{if(inFlight.current)return;inFlight.current=true;try{const r=await adminApi<{orders:AdminLiveOrder[]}>("/orders/live");setOrders(r.orders);setError("");}catch(e){setError(e instanceof Error?e.message:"Could not load live orders");}finally{inFlight.current=false;}},[]);
  useEffect(()=>{const initial=setTimeout(()=>void load(),0);const t=setInterval(()=>void load(),4000);return()=>{clearTimeout(initial);clearInterval(t);};},[load]);

  return <WorkspacePage eyebrow="REALTIME OPERATIONS" title="Live Orders" copy="Every order still in flight, updating automatically every few seconds. Place phone orders for call-in customers here too.">
    <PrimaryActionButton label={showPlace?"Close phone order":"+ Place phone order"} onClick={()=>setShowPlace(!showPlace)}/>
    {showPlace&&<AdminPlaceOrder onPlaced={()=>{setShowPlace(false);void load();}}/>}
    {error&&<p className="auth-error">{error}</p>}
    {orders===null?<Empty title="Loading…" copy="Fetching live orders."/>:!orders.length?<Empty title="Nothing in flight" copy="Every order is either delivered or cancelled right now."/>:
    <div className="ops-table">
      <div className="ops-row ops-head"><span>ORDER</span><span>DETAILS</span><span>STATUS</span><span>VALUE</span><span>DELIVERY</span></div>
      {orders.map((o)=><div key={o.id}>
        <div className="ops-row" style={{cursor:"pointer"}} role="button" tabIndex={0} onClick={()=>setExpanded(expanded===o.id?null:o.id)} onKeyDown={(e)=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();setExpanded(expanded===o.id?null:o.id);}}}>
          <b>{o.orderNumber}</b>
          <span>{o.customerName}<small>{o.restaurantName}</small></span>
          <Status value={o.status}/>
          <strong>{money(o.total)}</strong>
          <span>{o.partner?o.partner.name:o.deliveryOfferStatus==="OFFERING"?"Finding partner…":"—"}</span>
        </div>
        {expanded===o.id&&<AdminOrderDetail orderId={o.id} liveOrder={o} act={act} busy={busy} onChanged={()=>void load()}/>}
      </div>)}
    </div>}
  </WorkspacePage>;
}

type AdminOrderEvent = { event:string; actorType:string; at:string; metadata:unknown };
type AdminOrderDetailOrder = {
  id:string; orderNumber?:string; status:string; total?:number; paymentStatus?:string; createdAt?:string;
  customerName?:string; customerPhone?:string|null; customerEmail?:string|null;
  customer?:{name?:string;phone?:string|null;email?:string|null}|null;
  restaurantName?:string; restaurantPhone?:string|null; vendorName?:string; vendorPhone?:string|null;
  restaurant?:{name?:string;phone?:string|null;email?:string|null}|null;
  items?:{id?:string;name?:string;quantity?:number;qty?:number;price?:number;total?:number}[];
  deliveryPartner?:{id:string;name:string;phone?:string|null}|null;
  deliveryAddress?:{latitude?:number;longitude?:number;house?:string;street?:string;area?:string;city?:string}|null;
};
function AdminOrderDetail({orderId,liveOrder,act,busy:globalBusy,onChanged}:{orderId:string;liveOrder:AdminLiveOrder;act:(x:Record<string,unknown>)=>Promise<boolean>;busy:boolean;onChanged?:()=>void}){
  const [detail,setDetail]=useState<{order:AdminOrderDetailOrder;events:AdminOrderEvent[];tracking:{latitude:number;longitude:number;updatedAt:string;partnerPhone:string|null}|null}|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [partners,setPartners]=useState<PhonePartner[]>([]);
  const [assignId,setAssignId]=useState("");
  const reload=useCallback(()=>{adminApi<{order:AdminOrderDetailOrder;events:AdminOrderEvent[];tracking:{latitude:number;longitude:number;updatedAt:string;partnerPhone:string|null}|null}>(`/orders/${orderId}/detail`).then(setDetail).catch((e)=>setError(e instanceof Error?e.message:"Could not load this order"));},[orderId]);
  useEffect(()=>{let cancelled=false;reload();const poll=setInterval(()=>{reload();adminApi<{partners:PhonePartner[]}>("/partners").then((r)=>{if(!cancelled)setPartners(r.partners);}).catch(()=>{});},8000);adminApi<{partners:PhonePartner[]}>("/partners").then((r)=>{if(!cancelled)setPartners(r.partners);}).catch(()=>{});return()=>{cancelled=true;clearInterval(poll);};},[reload]);
  const reassign=async()=>{setBusy(true);try{await adminApi(`/orders/${orderId}/reassign-partner`,{method:"POST"});reload();onChanged?.();}catch(e){setError(e instanceof Error?e.message:"Could not reassign");}finally{setBusy(false);}};
  const assign=async()=>{if(!assignId)return;setBusy(true);try{await adminApi(`/orders/${orderId}/assign-partner`,{method:"POST",body:JSON.stringify({partnerId:assignId})});setAssignId("");reload();onChanged?.();}catch(e){setError(e instanceof Error?e.message:"Could not assign partner");}finally{setBusy(false);}};
  const cancelOrder=async()=>{if(!confirm("Cancel this order?"))return;setBusy(true);try{await fetch(`/api/v1/orders/${orderId}/cancel`,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({reason:"Admin override"})});reload();onChanged?.();}catch(e){setError(e instanceof Error?e.message:"Could not cancel");}finally{setBusy(false);}};
  const acceptForVendor=async()=>{setBusy(true);setError("");try{const ok=await act({action:"order.transition",id:orderId,to:"VENDOR_ACCEPTED"});if(!ok)throw new Error("The backend did not accept this admin override.");await reload();onChanged?.();}catch(e){setError(e instanceof Error?e.message:"Could not accept for vendor");}finally{setBusy(false);}};

  if(error&&!detail)return <div className="order-detail"><p className="auth-error">{error}</p></div>;
  if(!detail)return <div className="order-detail"><p className="muted-note">Loading order detail…</p></div>;
  const addr=detail.order.deliveryAddress;
  const available=partners.filter((p)=>p.status==="ACTIVE"&&p.partnerApprovalStatus==="APPROVED"&&p.partnerOnline&&!p.partnerBusy);
  const canAssign=detail.order.status==="READY_FOR_PICKUP"&&!detail.order.deliveryPartner;
  const waitingForVendor=["PENDING","PLACED","PENDING_VENDOR","PENDING_VENDOR_ACCEPTANCE","WAITING_FOR_VENDOR"].includes(detail.order.status);
  const customerName=detail.order.customer?.name??detail.order.customerName??liveOrder.customerName;
  const customerPhone=detail.order.customer?.phone??detail.order.customerPhone??liveOrder.customerPhone;
  const customerEmail=detail.order.customer?.email??detail.order.customerEmail??liveOrder.customerEmail;
  const vendorName=detail.order.restaurant?.name??detail.order.restaurantName??detail.order.vendorName??liveOrder.restaurantName;
  const vendorPhone=detail.order.restaurant?.phone??detail.order.restaurantPhone??detail.order.vendorPhone??liveOrder.restaurantPhone??liveOrder.vendorPhone;
  const partnerName=detail.order.deliveryPartner?.name??liveOrder.partner?.name;
  const partnerPhone=detail.order.deliveryPartner?.phone??liveOrder.partner?.phone??detail.tracking?.partnerPhone;
  return <div className="order-detail">
    {error&&<p className="auth-error">{error}</p>}
    <div className="order-detail-grid">
      <div>
        <h4>Order & contacts</h4>
        <p className="muted-note">{detail.order.orderNumber??liveOrder.orderNumber} · {detail.order.createdAt?new Date(detail.order.createdAt).toLocaleString():new Date(liveOrder.createdAt).toLocaleString()}<br/>{detail.order.items?.length?detail.order.items.map((item)=>`${item.quantity??item.qty??1}× ${item.name??"Item"}`).join(", "):"Order items are unavailable in the detail response."}<br/>Customer: {customerName}{customerPhone?<> · <a href={`tel:${customerPhone}`}>{customerPhone}</a></>:" · phone unavailable"}{customerEmail?<> · <a href={`mailto:${customerEmail}`}>{customerEmail}</a></>:null}<br/>Vendor: {vendorName}{vendorPhone?<> · <a href={`tel:${vendorPhone}`}>{vendorPhone}</a></>:" · phone unavailable"}<br/>Rider: {partnerName??"Unassigned"}{partnerPhone?<> · <a href={`tel:${partnerPhone}`}>{partnerPhone}</a></>:null}</p>
        {waitingForVendor&&<button className="primary" disabled={busy||globalBusy} onClick={()=>void acceptForVendor()}>Accept for vendor</button>}
        <h4>Timeline</h4>
        <ul className="event-list">{detail.events.map((e,i)=><li key={i}><b>{label(e.event)}</b><small>{e.actorType} • {new Date(e.at).toLocaleTimeString()}</small></li>)}</ul>
      </div>
      <div>
        <h4>Drop address</h4>
        {addr?<p className="muted-note">{[addr.house,addr.street,addr.area,addr.city].filter(Boolean).join(", ")||"Saved on order"}{typeof addr.latitude==="number"&&typeof addr.longitude==="number"?<><br/>Map pin: {addr.latitude.toFixed(5)}, {addr.longitude.toFixed(5)}</>:null}</p>:<p className="muted-note">No delivery address on this order.</p>}
        <h4>Live tracking</h4>
        {detail.tracking?<p className="muted-note">Lat {detail.tracking.latitude.toFixed(4)}, Lng {detail.tracking.longitude.toFixed(4)}<br/>Updated {new Date(detail.tracking.updatedAt).toLocaleTimeString()}{detail.tracking.partnerPhone?<><br/>Phone: {detail.tracking.partnerPhone}</>:null}</p>:<p className="muted-note">No delivery partner GPS yet.</p>}
        {canAssign&&<div style={{marginTop:10}}>
          <label>Assign available rider
            <select value={assignId} onChange={(e)=>setAssignId(e.target.value)}>
              <option value="">Select rider…</option>
              {partners.filter((p)=>p.status==="ACTIVE"&&p.partnerApprovalStatus==="APPROVED").map((p)=><option key={p.id} value={p.id} disabled={!p.partnerOnline||p.partnerBusy}>{p.name}{p.phone?` · ${p.phone}`:""} · {p.partnerOnline?(p.partnerBusy?"busy":"online"):"offline"}</option>)}
            </select>
          </label>
          <button className="primary" style={{marginTop:8}} disabled={busy||!assignId} onClick={()=>void assign()}>Assign rider</button>
        </div>}
        <div className="team-member-actions">
          <button className="secondary" disabled={busy} onClick={()=>void reassign()}>Reassign delivery partner</button>
          <button className="secondary danger-text" disabled={busy} onClick={()=>void cancelOrder()}>Cancel order</button>
        </div>
      </div>
    </div>
  </div>;
}

type AdminPricingSettings = { deliveryFee:number; platformFee:number; taxRatePercent:number; restaurantDiscountThreshold:number; restaurantDiscountAmount:number; vendorCommissionPercent:number; deliveryPartnerPayout:number };
type AdminCoupon = { id:string; code:string; title:string; description:string; type:"PERCENT"|"FLAT"|"FREE_DELIVERY"; value:number; minOrder:number; maxDiscount:number|null; active:boolean; targetRestaurantIds:string[]; targetFoodItemIds:string[]; showOnHome:boolean };
type AdminServicePricing = { service:"Bike Taxi"|"Parcel"; baseFare:number; perKm:number; platformFee:number; partnerPayoutPercent:number; firstRidePromoEnabled?:boolean; firstRidePromoTotal?:number; firstRidePromoMaxKm?:number };
type BannerServiceKey = "FOOD"|"GROCERY"|"VEGETABLES"|"MART"|"MEDICINE"|"BIKE_TAXI"|"PARCEL";
type AdminFoodGiftTier = { minimumOrder:number; bottleSizeMl:250|500|1000; gifts:{restaurantId:string;foodItemId:string;variantKey:string|null}[] };
type BannerDealType = "NONE"|"PERCENT_OFF"|"FLAT_OFF"|"FIXED_PRICE"|"FREE_DELIVERY"|"BUY_X_GET_Y"|"FOOD_GIFT_TIERS";
type AdminBanner = { id:string; service:BannerServiceKey; imageUrl:string; title:string; subtitle:string; linkType:"NONE"|"RESTAURANT"|"SERVICE"|"PRODUCTS"; linkTargetId:string|null; productIds?:string[]; dealType?:BannerDealType; dealValue?:number; buyQty?:number; getQty?:number; giftTiers?:AdminFoodGiftTier[]; dealLabel?:string; maxCustomers?:number; claimsCount?:number; remainingCustomers?:number|null; endsAt?:string|null; offerOpen?:boolean; active:boolean; sortOrder:number };
const BANNER_DEAL_PRESETS:{value:string;label:string;dealType:BannerDealType;dealValue?:number;buyQty?:number;getQty?:number}[] = [
  {value:"NONE",label:"No extra discount (items only)",dealType:"NONE"},
  {value:"FREE_DELIVERY",label:"Free delivery",dealType:"FREE_DELIVERY"},
  {value:"PERCENT_OFF",label:"Percentage off (set % below)",dealType:"PERCENT_OFF",dealValue:10},
  {value:"FLAT_OFF",label:"Flat ₹ off (set amount below)",dealType:"FLAT_OFF",dealValue:50},
  {value:"FIXED_PRICE",label:"Fixed total for a 15-item combo",dealType:"FIXED_PRICE",dealValue:300,buyQty:15},
  {value:"B1G1",label:"Buy 1 Get 1",dealType:"BUY_X_GET_Y",buyQty:1,getQty:1},
  {value:"B2G1",label:"Buy 2 Get 1",dealType:"BUY_X_GET_Y",buyQty:2,getQty:1},
  {value:"CUSTOM_BXGY",label:"Custom Buy X Get Y",dealType:"BUY_X_GET_Y",buyQty:3,getQty:1},
];
function bannerDealPresetValue(b?:AdminBanner):string{
  if(!b?.dealType||b.dealType==="NONE")return "NONE";
  if(b.dealType==="FREE_DELIVERY")return "FREE_DELIVERY";
  if(b.dealType==="PERCENT_OFF")return "PERCENT_OFF";
  if(b.dealType==="FLAT_OFF")return "FLAT_OFF";
  if(b.dealType==="FIXED_PRICE")return "FIXED_PRICE";
  if(b.dealType==="BUY_X_GET_Y"&&b.buyQty===1&&b.getQty===1)return "B1G1";
  if(b.dealType==="BUY_X_GET_Y"&&b.buyQty===2&&b.getQty===1)return "B2G1";
  if(b.dealType==="BUY_X_GET_Y")return "CUSTOM_BXGY";
  return "NONE";
}
type AdminProductOption = { id:string; name:string; service:string; price:number; mrp?:number|null; stock:number; unit?:string|null; imageUrl?:string|null };
const BANNER_SERVICE_OPTIONS:{value:BannerServiceKey;label:string}[] = [
  {value:"FOOD",label:"Food"},
  {value:"GROCERY",label:"Grocery"},
  {value:"VEGETABLES",label:"Vegetables"},
  {value:"MART",label:"Mart"},
  {value:"MEDICINE",label:"Medicine"},
  {value:"BIKE_TAXI",label:"Bike Taxi"},
  {value:"PARCEL",label:"Parcel"},
];
const BANNER_OFFER_SERVICES:BannerServiceKey[] = ["FOOD","GROCERY","VEGETABLES","MART","MEDICINE"];
const bannerServiceToProductService = (s:BannerServiceKey) => ({GROCERY:"Grocery",VEGETABLES:"Vegetables",MART:"Mart",MEDICINE:"Medicine",FOOD:"",BIKE_TAXI:"",PARCEL:""} as Record<BannerServiceKey,string>)[s];
const bannerServiceLabel = (s:string) => BANNER_SERVICE_OPTIONS.find((o)=>o.value===s)?.label ?? s;
type AdminFoodItemOption = { id:string; name:string; price:number; restaurantId:string; restaurantName:string; veg:boolean; variants?:{key:string;name:string;price:number}[] };
type AdminSupportTicket = { id:string; ticketNumber:string; customerId:string; customerName:string; customerContact:string; orderId:string|null; orderNumber:string|null; orderStatus:string|null; category:string; subject:string; message:string; status:"OPEN"|"IN_PROGRESS"|"RESOLVED"|"CLOSED"; createdAt:string; updatedAt:string };

type FinanceData = {
  summary:{recognizedOrders:number;pendingOrders:number;cancelledOrders:number;customerRevenue:number;merchandiseValue:number;discounts:number;taxes:number;platformGrossRevenue:number;platformNetRevenue:number;vendorPayable:number;partnerPayable:number;legacyEstimatedOrders:number};
  byService:{service:string;orders:number;customerRevenue:number;platformNetRevenue:number;vendorPayable:number;partnerPayout:number}[];
  vendorSettlements:{vendorId:string;vendorName:string;orders:number;grossFoodSales:number;commission:number;payable:number}[];
};

function AdminFinance(){
  const [data,setData]=useState<FinanceData|null>(null);
  const [error,setError]=useState("");
  const load=useCallback(async()=>{try{const result=await adminApi<FinanceData>("/finance");setData(result);setError("");}catch(e){setError(e instanceof Error?e.message:"Could not calculate finance");}},[]);
  useEffect(()=>{const initial=setTimeout(()=>void load(),0);return()=>clearTimeout(initial);},[load]);
  if(!data)return <WorkspacePage eyebrow="FINANCE LEDGER" title="Platform finance" copy="Recognized only after an order is delivered or completed."><Empty title={error?"Finance unavailable":"Calculating…"} copy={error||"Reading order settlement records."}/></WorkspacePage>;
  const s=data.summary;
  return <WorkspacePage eyebrow="FINANCE LEDGER" title="Platform finance" copy="Real settlement values from completed order snapshots — pricing changes do not rewrite history.">
    <Kpis items={[[money(s.customerRevenue),"Customer revenue",`${s.recognizedOrders} completed`],[money(s.platformNetRevenue),"Net platform revenue","after partner payouts"],[money(s.vendorPayable),"Vendor payable","completed orders"],[money(s.partnerPayable),"Partner payable","delivery earnings"]]}/>
    <div className="stat-list">
      {[["Merchandise value",money(s.merchandiseValue)],["Discounts funded",money(s.discounts)],["Taxes collected",money(s.taxes)],["Gross platform revenue",money(s.platformGrossRevenue)],["Pending orders",String(s.pendingOrders)],["Cancelled orders",String(s.cancelledOrders)]].map((row)=><article key={row[0]}><span>{row[0]}</span><strong>{row[1]}</strong></article>)}
    </div>
    {s.legacyEstimatedOrders>0&&<p className="muted-note">{s.legacyEstimatedOrders} older food order{s.legacyEstimatedOrders===1?" uses":"s use"} the current commission rule because it predates settlement snapshots. New orders are exact.</p>}
    <h4 style={{margin:"28px 0 10px",fontSize:11}}>Revenue by service</h4>
    <div className="directory">{data.byService.map((row)=><article key={row.service}><i>{row.service[0]}</i><span><b>{row.service}</b><small>{row.orders} completed • Vendor {money(row.vendorPayable)} • Partner {money(row.partnerPayout)}</small></span><strong>{money(row.customerRevenue)}</strong><small>Net {money(row.platformNetRevenue)}</small></article>)}</div>
    <h4 style={{margin:"28px 0 10px",fontSize:11}}>Vendor settlements</h4>
    {!data.vendorSettlements.length?<p className="muted-note">No completed vendor settlements yet.</p>:<div className="directory">{data.vendorSettlements.map((row)=><article key={row.vendorId}><i>{row.vendorName[0]||"V"}</i><span><b>{row.vendorName}</b><small>{row.orders} completed • Sales {money(row.grossFoodSales)} • Commission {money(row.commission)}</small></span><strong>{money(row.payable)}</strong></article>)}</div>}
  </WorkspacePage>;
}

function AdminSupport(){
  const [tickets,setTickets]=useState<AdminSupportTicket[]|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const load=useCallback(async()=>{try{const result=await adminApi<{tickets:AdminSupportTicket[]}>("/support-tickets");setTickets(result.tickets);setError("");}catch(e){setError(e instanceof Error?e.message:"Could not load support tickets");}},[]);
  useEffect(()=>{const initial=setTimeout(()=>void load(),0);return()=>clearTimeout(initial);},[load]);
  const setStatus=async(id:string,status:AdminSupportTicket["status"])=>{setBusy(true);setError("");try{await adminApi(`/support-tickets/${id}/status`,{method:"PATCH",body:JSON.stringify({status})});await load();}catch(e){setError(e instanceof Error?e.message:"Could not update ticket");}finally{setBusy(false);}};
  return <WorkspacePage eyebrow="CUSTOMER CARE" title="Support tickets" copy="Real customer tickets created from the app, linked to the order when available.">
    {error&&<p className="auth-error">{error}</p>}
    {tickets===null?<Empty title="Loading support…" copy="Fetching live customer care tickets."/>:!tickets.length?<Empty title="No tickets yet" copy="Customer support requests will appear here after they are submitted from the app."/>:
    <div className="directory">{tickets.map((ticket)=><article key={ticket.id} className="vendor-row">
      <div className="vendor-row-head">
        <i>{ticket.ticketNumber.replace("SUP-","").slice(-2)||"S"}</i>
        <span>
          <b>{ticket.ticketNumber} • {ticket.category}</b>
          <small>{ticket.customerName}{ticket.customerContact?` • ${ticket.customerContact}`:""}{ticket.orderNumber?` • ${ticket.orderNumber}`:" • No order linked"}{ticket.orderStatus?` • ${label(ticket.orderStatus)}`:""}</small>
          {ticket.message&&<small>{ticket.message}</small>}
        </span>
        <Status value={ticket.status}/>
      </div>
      <div className="vendor-row-actions">
        {(["OPEN","IN_PROGRESS","RESOLVED","CLOSED"] as AdminSupportTicket["status"][]).map((status)=><button key={status} className="secondary" disabled={busy||ticket.status===status} onClick={()=>void setStatus(ticket.id,status)}>{label(status)}</button>)}
      </div>
    </article>)}</div>}
  </WorkspacePage>;
}

function AdminDiscounts(){
  return <WorkspacePage eyebrow="MONEY & PROMOTIONS" title="Discounts & Pricing" copy="Set platform pricing and create offers for all restaurants, selected restaurants, or selected food items.">
    <PricingSettingsPanel/>
    <div style={{height:28}}/>
    <ServicePricingPanel/>
    <div style={{height:28}}/>
    <CouponsPanel/>
  </WorkspacePage>;
}

function AdminBanners(){
  return <WorkspacePage eyebrow="CUSTOMER HOME" title="Carousel banners" copy="Images shown in the customer app home carousel for each service tab (Food, Grocery, Mart, and more).">
    <BannersPanel/>
  </WorkspacePage>;
}

function BannerS3UploadField({label:fieldLabel,value,service,onChange}:{label:string;value:string;service:BannerServiceKey;onChange:(value:string)=>void}){
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const pick=async(e:React.ChangeEvent<HTMLInputElement>)=>{
    const file=e.target.files?.[0];
    e.target.value="";
    if(!file)return;
    setBusy(true);setError("");
    try{onChange(await adminUploadBanner(file,service));}
    catch(err){setError(err instanceof Error?err.message:"Could not upload this image.");}
    finally{setBusy(false);}
  };
  return <label>{fieldLabel}<div className="image-upload-field">
    {value?<img src={value} alt="" className="image-upload-preview"/>:<div className="image-upload-preview image-upload-empty">No image</div>}
    <div className="image-upload-controls">
      <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={(e)=>void pick(e)} disabled={busy}/>
      {value&&<button type="button" className="secondary" onClick={()=>onChange("")}>Remove</button>}
    </div>
  </div>{busy&&<small className="muted-note">Uploading to S3…</small>}{error&&<p className="auth-error">{error}</p>}</label>;
}

function BannersPanel(){
  const [serviceFilter,setServiceFilter]=useState<BannerServiceKey|"ALL">("FOOD");
  const [banners,setBanners]=useState<AdminBanner[]|null>(null);
  const [showCreate,setShowCreate]=useState(false);
  const [editingId,setEditingId]=useState<string|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const load=useCallback(async()=>{
    try{
      const q=serviceFilter==="ALL"?"":`?service=${serviceFilter}`;
      const r=await adminApi<{banners:AdminBanner[]}>(`/banners${q}`);
      setBanners(r.banners);
      setError("");
    }catch(e){setError(e instanceof Error?e.message:"Could not load banners");}
  },[serviceFilter]);
  useEffect(()=>{const initial=setTimeout(()=>void load(),0);return()=>clearTimeout(initial);},[load]);

  const toggleActive=async(b:AdminBanner)=>{setBusy(true);try{await adminApi(`/banners/${b.id}`,{method:"PATCH",body:JSON.stringify({active:!b.active})});await load();}catch(e){setError(e instanceof Error?e.message:"Could not update banner");}finally{setBusy(false);}};
  const remove=async(b:AdminBanner)=>{if(!confirm(`Delete banner "${b.title||"Untitled"}"?`))return;setBusy(true);try{await adminApi(`/banners/${b.id}`,{method:"DELETE"});await load();}catch(e){setError(e instanceof Error?e.message:"Could not delete banner");}finally{setBusy(false);}};
  const move=async(b:AdminBanner,delta:number)=>{setBusy(true);try{await adminApi(`/banners/${b.id}`,{method:"PATCH",body:JSON.stringify({sortOrder:b.sortOrder+delta})});await load();}catch(e){setError(e instanceof Error?e.message:"Could not reorder banners");}finally{setBusy(false);}};

  return <div>
    <h4 style={{margin:"0 0 4px",fontSize:11}}>Home screen banners</h4>
    <p className="muted-note">Per-service carousel on the customer home tab. Images upload to S3; only the URL is stored. Lowest order shows first.</p>
    <label style={{display:"block",marginBottom:12}}>Service category
      <select value={serviceFilter} onChange={(e)=>{setServiceFilter(e.target.value as BannerServiceKey|"ALL");setShowCreate(false);setEditingId(null);}}>
        <option value="ALL">All services</option>
        {BANNER_SERVICE_OPTIONS.map((o)=><option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
    {error&&<p className="auth-error">{error}</p>}
    <PrimaryActionButton label={showCreate?"Cancel":"+ Add Banner"} onClick={()=>{setShowCreate(!showCreate);setEditingId(null);}}/>
    {showCreate&&<BannerForm defaultService={serviceFilter==="ALL"?"FOOD":serviceFilter} onDone={()=>{setShowCreate(false);void load();}}/>}
    {banners===null?<Empty title="Loading…" copy="Fetching banners."/>:!banners.length?<Empty title="No banners yet" copy="Add one above for this service — it will appear on that home tab in the customer app."/>:
    <div className="directory">{banners.map((b,i)=>editingId===b.id?
      <BannerForm key={b.id} banner={b} onDone={()=>{setEditingId(null);void load();}}/>
      :<article key={b.id}>
      {b.imageUrl?<img src={b.imageUrl} alt="" className="vendor-thumb"/>:<i>{(b.title||"B")[0]}</i>}
      <span><b>{b.title||"Untitled banner"}</b><small>{bannerServiceLabel(b.service)} • {b.dealLabel||b.subtitle||"No subtitle"} • {b.linkType==="PRODUCTS"?`Product offer (${(b.productIds??[]).length} items${b.maxCustomers?`, ${b.claimsCount??0}/${b.maxCustomers} claimed`:""})`:b.linkType==="NONE"?"No link":b.linkType==="RESTAURANT"?"Links to a restaurant":"Links to a service"} • Order {b.sortOrder}{b.offerOpen===false?" • Offer closed":""}</small></span>
      <span className={`status status-${b.active&&b.offerOpen!==false?"active":"suspended"}`}>● {b.active?(b.offerOpen===false?"Closed":"Active"):"Inactive"}</span>
      <button className="secondary" disabled={busy||i===0} onClick={()=>void move(b,-1)} aria-label="Move up">↑</button>
      <button className="secondary" disabled={busy||i===banners.length-1} onClick={()=>void move(b,1)} aria-label="Move down">↓</button>
      <button className="secondary" disabled={busy} onClick={()=>{setEditingId(b.id);setShowCreate(false);}}>Edit</button>
      <button className="secondary" disabled={busy} onClick={()=>void toggleActive(b)}>{b.active?"Deactivate":"Activate"}</button>
      <button className="secondary danger-text" disabled={busy} onClick={()=>void remove(b)}>Delete</button>
    </article>)}</div>}
  </div>;
}

function BannerForm({banner,defaultService,onDone}:{banner?:AdminBanner;defaultService?:BannerServiceKey;onDone:()=>void}){
  const initialService=(banner?.service??defaultService??"FOOD") as BannerServiceKey;
  const [form,setForm]=useState({
    service:initialService,
    imageUrl:banner?.imageUrl??"",
    title:banner?.title??"",
    subtitle:banner?.subtitle??"",
    linkType:banner?.linkType??("PRODUCTS" as AdminBanner["linkType"]),
    linkTargetId:banner?.linkTargetId??"",
    productIds:(banner?.productIds??[]) as string[],
    dealPreset:bannerDealPresetValue(banner),
    dealType:(banner?.dealType??"PERCENT_OFF") as BannerDealType,
    dealValue:String(banner?.dealValue??10),
    buyQty:String(banner?.buyQty??1),
    getQty:String(banner?.getQty??1),
    giftTiers:(banner?.giftTiers?.length?banner.giftTiers:[{minimumOrder:399,bottleSizeMl:250 as const,gifts:[]},{minimumOrder:799,bottleSizeMl:500 as const,gifts:[]},{minimumOrder:999,bottleSizeMl:1000 as const,gifts:[]}]) as AdminFoodGiftTier[],
    maxCustomers:String(banner?.maxCustomers??20),
    endsAt:banner?.endsAt?banner.endsAt.slice(0,16):"",
    sortOrder:String(banner?.sortOrder??0),
  });
  const [catalog,setCatalog]=useState<AdminProductOption[]|null>(null);
  const [foodItems,setFoodItems]=useState<AdminFoodItemOption[]|null>(null);
  const [productEditor,setProductEditor]=useState<AdminProductOption|null|false>(false);
  const [productDraft,setProductDraft]=useState({name:"",price:"",mrp:"",stock:"0",unit:"",imageUrl:""});
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");

  useEffect(()=>{
    const needsFoodMenu=form.service==="FOOD"&&(form.linkType==="PRODUCTS"||form.dealType==="FOOD_GIFT_TIERS");
    if(!needsFoodMenu&&!(form.linkType==="PRODUCTS"&&BANNER_OFFER_SERVICES.includes(form.service))){
      setCatalog([]);
      setFoodItems([]);
      return;
    }
    let cancelled=false;
    if(form.service==="FOOD"){
      setCatalog([]);
      void adminApi<{items:AdminFoodItemOption[]}>("/food-items")
        .then((r)=>{if(!cancelled)setFoodItems(r.items);})
        .catch(()=>{if(!cancelled)setFoodItems([]);});
    }else{
      setFoodItems([]);
      const serviceName=bannerServiceToProductService(form.service);
      void adminApi<{products:AdminProductOption[]}>(`/products?service=${encodeURIComponent(serviceName)}`)
        .then((r)=>{if(!cancelled)setCatalog(r.products);})
        .catch(()=>{if(!cancelled)setCatalog([]);});
    }
    return()=>{cancelled=true;};
  },[form.service,form.linkType]);

  const saveCatalogProduct=async(e:React.FormEvent)=>{
    e.preventDefault();
    const price=Number(productDraft.price),mrp=productDraft.mrp?Number(productDraft.mrp):null,stock=Number(productDraft.stock);
    if(!Number.isFinite(price)||price<=0){setError("Enter a valid combo price.");return;}
    if(mrp!==null&&(!Number.isFinite(mrp)||mrp<price)){setError("MRP must be at least the combo price.");return;}
    if(!Number.isFinite(stock)||stock<0){setError("Stock cannot be negative.");return;}
    setBusy(true);setError("");
    try{
      const payload={name:productDraft.name.trim(),price,mrp,stock,unit:productDraft.unit.trim(),imageUrl:productDraft.imageUrl||null};
      if(productEditor){
        const r=await adminApi<{product:AdminProductOption}>(`/products/${productEditor.id}`,{method:"PATCH",body:JSON.stringify(payload)});
        setCatalog((items)=>(items??[]).map((p)=>p.id===productEditor.id?r.product:p));
      }else{
        const r=await adminApi<{product:AdminProductOption}>("/products",{method:"POST",body:JSON.stringify({...payload,service:bannerServiceToProductService(form.service)})});
        setCatalog((items)=>[...(items??[]),r.product].sort((a,b)=>a.name.localeCompare(b.name)));
        setForm((current)=>({...current,productIds:current.productIds.includes(r.product.id)?current.productIds:[...current.productIds,r.product.id]}));
      }
      setProductEditor(false);setProductDraft({name:"",price:"",mrp:"",stock:"0",unit:"",imageUrl:""});
    }catch(e){setError(e instanceof Error?e.message:"Could not save this product");}finally{setBusy(false);}
  };

  const removeCatalogProduct=async(product:AdminProductOption)=>{
    if(!confirm(`Delete ${product.name} from the catalog? This removes it for shopping and promotions.`))return;
    setBusy(true);setError("");
    try{
      await adminApi(`/products/${product.id}`,{method:"DELETE"});
      setCatalog((items)=>(items??[]).filter((p)=>p.id!==product.id));
      setForm((current)=>({...current,productIds:current.productIds.filter((id)=>id!==product.id)}));
    }catch(e){setError(e instanceof Error?e.message:"Could not delete this product");}finally{setBusy(false);}
  };

  const toggleProduct=(id:string)=>setForm((current)=>({
    ...current,
    productIds:current.productIds.includes(id)?current.productIds.filter((x)=>x!==id):[...current.productIds,id],
  }));

  const applyDealPreset=(presetValue:string)=>{
    const preset=BANNER_DEAL_PRESETS.find((p)=>p.value===presetValue)??BANNER_DEAL_PRESETS[0];
    setForm((current)=>({
      ...current,
      dealPreset:preset.value,
      dealType:preset.dealType,
    dealValue:String(preset.dealValue??(preset.dealType==="PERCENT_OFF"?10:preset.dealType==="FLAT_OFF"?50:0)),
      buyQty:String(preset.buyQty??1),
      getQty:String(preset.getQty??1),
    }));
  };

  const giftRestaurants=[...new Map((foodItems??[]).map((item)=>[item.restaurantId,{id:item.restaurantId,name:item.restaurantName}])).values()].sort((a,b)=>a.name.localeCompare(b.name));
  const giftSelection=(gift:{foodItemId:string;variantKey:string|null})=>`${gift.foodItemId}::${gift.variantKey??""}`;
  const setGiftItem=(tierIndex:number,restaurantId:string,value:string)=>{
    const [foodItemId,variantKeyRaw]=value.split("::");
    const gift={restaurantId,foodItemId,variantKey:variantKeyRaw||null};
    setForm((current)=>({...current,giftTiers:current.giftTiers.map((tier,index)=>index!==tierIndex?tier:{...tier,gifts:[...tier.gifts.filter((row)=>row.restaurantId!==restaurantId),...(foodItemId?[gift]:[])]})}));
  };
  const allGiftItemsMapped=Boolean(foodItems?.length&&form.giftTiers.every((tier)=>giftRestaurants.every((restaurant)=>tier.gifts.some((gift)=>gift.restaurantId===restaurant.id))));

  const canSubmit=Boolean(
    form.imageUrl.startsWith("http") &&
    (form.linkType!=="PRODUCTS" || (BANNER_OFFER_SERVICES.includes(form.service) && form.productIds.length>0)) &&
    (form.linkType!=="RESTAURANT" || form.linkTargetId.trim()) &&
    (form.linkType!=="SERVICE" || form.linkTargetId.trim()) &&
    (form.linkType!=="PRODUCTS" || form.dealType!=="PERCENT_OFF" || (Number(form.dealValue)>0 && Number(form.dealValue)<=100)) &&
    (form.linkType!=="PRODUCTS" || form.dealType!=="FLAT_OFF" || Number(form.dealValue)>0) &&
    (form.linkType!=="PRODUCTS" || form.dealType!=="FIXED_PRICE" || (form.service!=="FOOD" && form.productIds.length===15 && Number(form.dealValue)>0)) &&
    (form.dealType!=="FOOD_GIFT_TIERS" || (form.service==="FOOD"&&form.linkType==="NONE"&&allGiftItemsMapped&&form.giftTiers.every((tier)=>tier.minimumOrder>0))),
  );

  const submit=async(e:React.FormEvent)=>{e.preventDefault();
    if(!form.imageUrl){setError("Upload a banner image first (Choose file → wait for S3 upload).");return;}
    if(!form.imageUrl.startsWith("http")){setError("Upload the image to S3 first (use the file picker above).");return;}
    if(form.linkType==="PRODUCTS"&&!BANNER_OFFER_SERVICES.includes(form.service)){
      setError("Product offers work for Food, Grocery, Vegetables, Mart, or Medicine.");
      return;
    }
    if(form.linkType==="PRODUCTS"&&!form.productIds.length){
      setError(form.service==="FOOD"?"Select at least one food item below.":"Select at least one product below.");
      return;
    }
    if(form.linkType==="PRODUCTS"&&form.dealType==="PERCENT_OFF"&&(!(Number(form.dealValue)>0)||Number(form.dealValue)>100)){
      setError("Enter a percent off between 1 and 100.");
      return;
    }
    if(form.linkType==="PRODUCTS"&&form.dealType==="FLAT_OFF"&&!(Number(form.dealValue)>0)){
      setError("Enter how much ₹ off this offer gives.");
      return;
    }
    if(form.linkType==="PRODUCTS"&&form.dealType==="FIXED_PRICE"&&(form.service==="FOOD"||form.productIds.length!==15||!(Number(form.dealValue)>0))){
      setError("A fixed-price combo needs exactly 15 selected store products and a combo total above ₹0.");
      return;
    }
    if(form.dealType==="FOOD_GIFT_TIERS"&&!allGiftItemsMapped){setError("Map a matching drink menu item for every restaurant and all three sizes before saving this banner.");return;}
    setBusy(true);setError("");
    const body={
      service:form.service,
      imageUrl:form.imageUrl,
      title:form.title,
      subtitle:form.subtitle,
      linkType:form.linkType,
      linkTargetId:form.linkType==="NONE"||form.linkType==="PRODUCTS"?null:form.linkTargetId.trim()||null,
      productIds:form.linkType==="PRODUCTS"?form.productIds:[],
      dealType:form.dealType==="FOOD_GIFT_TIERS"?"FOOD_GIFT_TIERS":form.linkType==="PRODUCTS"?form.dealType:"NONE",
      dealValue:form.linkType==="PRODUCTS"?Number(form.dealValue)||0:0,
      buyQty:form.linkType==="PRODUCTS"?Math.max(1,Math.floor(Number(form.buyQty)||1)):1,
      getQty:form.linkType==="PRODUCTS"?Math.max(1,Math.floor(Number(form.getQty)||1)):1,
      giftTiers:form.dealType==="FOOD_GIFT_TIERS"?form.giftTiers:[],
      maxCustomers:form.linkType==="PRODUCTS"?Math.max(0,Math.floor(Number(form.maxCustomers)||0)):0,
      endsAt:(form.linkType==="PRODUCTS"||form.dealType==="FOOD_GIFT_TIERS")&&form.endsAt?new Date(form.endsAt).toISOString():null,
      sortOrder:Number(form.sortOrder)||0,
    };
    try{
      if(banner)await adminApi(`/banners/${banner.id}`,{method:"PATCH",body:JSON.stringify(body)});
      else await adminApi("/banners",{method:"POST",body:JSON.stringify(body)});
      onDone();
    }catch(e){setError(e instanceof Error?e.message:`Could not ${banner?"update":"create"} this banner`);}finally{setBusy(false);}
  };
  return <form className="auth-form inline-form" onSubmit={(e)=>void submit(e)}>
    <label>Service category
      <select value={form.service} onChange={(e)=>setForm({...form,service:e.target.value as BannerServiceKey,productIds:[],...(e.target.value!=="FOOD"&&form.dealType==="FOOD_GIFT_TIERS"?{dealType:"NONE" as BannerDealType}: {})})}>
        {BANNER_SERVICE_OPTIONS.map((o)=><option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
    <BannerS3UploadField label="Banner image (design with offer text)" value={form.imageUrl} service={form.service} onChange={(imageUrl)=>{setForm({...form,imageUrl});setError("");}}/>
    <label>Title (optional)<input value={form.title} onChange={(e)=>setForm({...form,title:e.target.value})} placeholder="e.g. Weekend Biryani Offer"/></label>
    <label>Subtitle (optional)<input value={form.subtitle} onChange={(e)=>setForm({...form,subtitle:e.target.value})} placeholder="e.g. First 20 customers only"/></label>
    <label>Display order<input type="number" value={form.sortOrder} onChange={(e)=>setForm({...form,sortOrder:e.target.value})} placeholder="0"/></label>
    <label>Tapping this banner opens
      <select value={form.linkType} onChange={(e)=>setForm({...form,linkType:e.target.value as AdminBanner["linkType"],linkTargetId:"",productIds:[],...(e.target.value==="PRODUCTS"&&form.dealType==="FOOD_GIFT_TIERS"?{dealType:"NONE" as BannerDealType}: {})})}>
        <option value="PRODUCTS">Offered products (recommended)</option>
        <option value="NONE">Nothing (display only)</option>
        <option value="RESTAURANT">A restaurant</option>
        <option value="SERVICE">A service tab</option>
      </select>
    </label>
    {form.service==="FOOD"&&<label>Food purchase offer
      <select value={form.dealType==="FOOD_GIFT_TIERS"?"FOOD_GIFT_TIERS":"NONE"} onChange={(e)=>setForm((current)=>e.target.value==="FOOD_GIFT_TIERS"?{...current,linkType:"NONE",linkTargetId:"",productIds:[],dealType:"FOOD_GIFT_TIERS"}:{...current,dealType:current.dealType==="FOOD_GIFT_TIERS"?"NONE":current.dealType})}>
        <option value="NONE">No automatic gift</option>
        <option value="FOOD_GIFT_TIERS">Free drink by order total · all restaurants</option>
      </select>
    </label>}
    {form.dealType==="FOOD_GIFT_TIERS"&&<fieldset className="target-picker">
      <legend>Free drink tiers · every restaurant</legend>
      <p>Gift one drink from the selected restaurant menu. Order thresholds use the food item subtotal before discounts. The restaurant provides the gift; the customer pays ₹0 for it.</p>
      {foodItems===null?<small>Loading food menus…</small>:!giftRestaurants.length?<p className="auth-error">Add an available food menu item for each restaurant before setting this offer.</p>:
        form.giftTiers.map((tier,tierIndex)=><section key={tier.bottleSizeMl} className="panel" style={{margin:"10px 0",padding:12}}>
          <div style={{display:"flex",gap:12,alignItems:"end",flexWrap:"wrap"}}>
            <strong style={{minWidth:75}}>{tier.bottleSizeMl===1000?"1 L":`${tier.bottleSizeMl} ml`}</strong>
            <label>Minimum food subtotal (₹)<input type="number" min="1" step="1" value={tier.minimumOrder} onChange={(e)=>setForm((current)=>({...current,giftTiers:current.giftTiers.map((row,index)=>index===tierIndex?{...row,minimumOrder:Number(e.target.value)}:row)}))}/></label>
            <small>{tier.gifts.length}/{giftRestaurants.length} restaurants mapped</small>
          </div>
          <div className="item-picker-options" style={{maxHeight:250,marginTop:10}}>{giftRestaurants.map((restaurant)=>{
            const selected=tier.gifts.find((gift)=>gift.restaurantId===restaurant.id);
            const selectedValue=selected?giftSelection(selected):"";
            const options=(foodItems??[]).filter((item)=>item.restaurantId===restaurant.id).flatMap((item)=>[
              {value:`${item.id}::`,label:`${item.name} · ₹${item.price}`},
              ...(item.variants??[]).map((variant)=>({value:`${item.id}::${variant.key}`,label:`${item.name} — ${variant.name} · ₹${variant.price}`})),
            ]);
            return <label key={restaurant.id}>{restaurant.name}<select value={selectedValue} onChange={(e)=>setGiftItem(tierIndex,restaurant.id,e.target.value)}><option value="">Choose {tier.bottleSizeMl===1000?"1 L":`${tier.bottleSizeMl} ml`} menu item</option>{options.map((option)=><option key={option.value} value={option.value}>{option.label}</option>)}</select></label>;
          })}</div>
        </section>)}
      <label>Offer ends at (optional)<input type="datetime-local" value={form.endsAt} onChange={(e)=>setForm({...form,endsAt:e.target.value})}/></label>
    </fieldset>}
    {form.linkType==="RESTAURANT"&&<label>Restaurant ID<input value={form.linkTargetId} onChange={(e)=>setForm({...form,linkTargetId:e.target.value})} placeholder="Paste the restaurant's ID from the Vendors page"/></label>}
    {form.linkType==="SERVICE"&&<label>Service
      <select value={form.linkTargetId} onChange={(e)=>setForm({...form,linkTargetId:e.target.value})}>
        <option value="">Choose a service</option>
        <option value="FOOD">Food</option>
        <option value="GROCERY">Grocery</option>
        <option value="VEGETABLES">Vegetables</option>
        <option value="MART">Mart</option>
        <option value="MEDICINE">Medicine</option>
        <option value="BIKE_TAXI">Bike Taxi</option>
        <option value="PARCEL">Parcel</option>
      </select>
    </label>}
    {form.linkType==="PRODUCTS"&&<>
      <label>Offer on selected items
        <select value={form.dealPreset} onChange={(e)=>applyDealPreset(e.target.value)}>
          {BANNER_DEAL_PRESETS.map((p)=><option key={p.value} value={p.value}>{p.label}</option>)}
        </select>
      </label>
      {form.dealType==="PERCENT_OFF"&&<label>Percent off (%)
        <input type="number" min="1" max="100" value={form.dealValue} onChange={(e)=>setForm({...form,dealValue:e.target.value})} placeholder="10"/>
      </label>}
      {form.dealType==="FLAT_OFF"&&<label>Amount off (₹)
        <input type="number" min="1" value={form.dealValue} onChange={(e)=>setForm({...form,dealValue:e.target.value})} placeholder="50"/>
      </label>}
      {form.dealType==="FIXED_PRICE"&&<>
        <label>Fixed total for all 15 selected items (₹)
          <input type="number" min="1" step="1" value={form.dealValue} onChange={(e)=>setForm({...form,dealValue:e.target.value})} placeholder="300"/>
        </label>
        <p className="muted-note">Customers must add one of each of the 15 selected store products. The checkout applies this fixed total to the combo.</p>
      </>}
      {form.dealType==="BUY_X_GET_Y"&&form.dealPreset==="CUSTOM_BXGY"&&<>
        <label>Buy quantity<input type="number" min="1" max="20" value={form.buyQty} onChange={(e)=>setForm({...form,buyQty:e.target.value})}/></label>
        <label>Get free quantity<input type="number" min="1" max="20" value={form.getQty} onChange={(e)=>setForm({...form,getQty:e.target.value})}/></label>
      </>}
      <p className="muted-note">This deal applies only to the food items / products you select below.</p>
      <label>Limit to first N customers <small className="muted-note">(0 = unlimited)</small>
        <input type="number" min="0" max="10000" value={form.maxCustomers} onChange={(e)=>setForm({...form,maxCustomers:e.target.value})} placeholder="20"/>
      </label>
      <label>Offer ends at (optional)
        <input type="datetime-local" value={form.endsAt} onChange={(e)=>setForm({...form,endsAt:e.target.value})}/>
      </label>
      {banner&&banner.maxCustomers?(<p className="muted-note">Claimed so far: {banner.claimsCount??0} / {banner.maxCustomers}{banner.remainingCustomers!=null?` · ${banner.remainingCustomers} left`:""}</p>):null}
      {!BANNER_OFFER_SERVICES.includes(form.service)
        ?<p className="auth-error">Switch service to Food, Grocery, Vegetables, Mart, or Medicine to attach items.</p>
        :form.service==="FOOD"
          ?<fieldset className="target-picker">
            <legend>Offered food items ({form.productIds.length} selected)</legend>
            <p>Customers who tap the banner see these menu items. After the first-N limit is reached, the banner leaves the carousel.</p>
            <button type="button" className="secondary" onClick={()=>setForm((current)=>({...current,productIds:[]}))}>Clear all selections</button>
            {foodItems===null?<small>Loading menu items…</small>:!foodItems.length?<small>No food items yet — add menu items under Vendors first.</small>:
              <details className="item-picker-dropdown">
                <summary>Choose food items · {form.productIds.length} selected</summary>
                <div className="item-picker-options">{foodItems.map((p)=><label key={p.id} className="checkbox-label">
                  <input type="checkbox" checked={form.productIds.includes(p.id)} onChange={()=>toggleProduct(p.id)}/>
                  {p.name} <small>{p.restaurantName} · ₹{p.price}{p.veg?" · Veg":""}</small>
                </label>)}</div>
              </details>}
          </fieldset>
          :<fieldset className="target-picker">
            <legend>Offered products ({form.productIds.length} selected)</legend>
            <p>Manage this service’s products and select which ones the banner offers. Combo price is the selling price; MRP is the reference price.</p>
            <div style={{display:"flex",gap:8,marginBottom:10}}>
              <button type="button" className="secondary" onClick={()=>setForm((current)=>({...current,productIds:[]}))}>Clear all selections</button>
              <button type="button" className="primary" onClick={()=>{setProductEditor(null);setProductDraft({name:"",price:"",mrp:"",stock:"0",unit:"",imageUrl:""});}}>+ Add product</button>
            </div>
            {productEditor!==false&&<form className="auth-form inline-form" onSubmit={(e)=>void saveCatalogProduct(e)}>
              <b>{productEditor?`Edit ${productEditor.name}`:"Add catalog product"}</b>
              <ImageUploadField label="Product image" value={productDraft.imageUrl} onChange={(imageUrl)=>setProductDraft((d)=>({...d,imageUrl}))}/>
              <label>Product name<input required minLength={2} value={productDraft.name} onChange={(e)=>setProductDraft((d)=>({...d,name:e.target.value}))}/></label>
              <label>Combo price / selling price (₹)<input required type="number" min="0.01" step="0.01" value={productDraft.price} onChange={(e)=>setProductDraft((d)=>({...d,price:e.target.value}))}/></label>
              <label>MRP (₹, optional)<input type="number" min="0" step="0.01" value={productDraft.mrp} onChange={(e)=>setProductDraft((d)=>({...d,mrp:e.target.value}))}/></label>
              <label>Quantity / pack size<input value={productDraft.unit} onChange={(e)=>setProductDraft((d)=>({...d,unit:e.target.value}))} placeholder="e.g. 500 g, 2 pieces"/></label>
              <label>Stock<input type="number" min="0" step="1" value={productDraft.stock} onChange={(e)=>setProductDraft((d)=>({...d,stock:e.target.value}))}/></label>
              <div style={{display:"flex",gap:8}}><button className="primary" disabled={busy}>{busy?"Saving…":productEditor?"Save product":"Create product"}</button><button type="button" className="secondary" onClick={()=>setProductEditor(false)}>Cancel</button></div>
            </form>}
            {catalog===null?<small>Loading catalog…</small>:!catalog.length?<small>No products for this service yet.</small>:
              <details className="item-picker-dropdown">
                <summary>Choose products · {form.productIds.length} selected</summary>
                <div className="item-picker-options">{catalog.map((p)=><div key={p.id} className="checkbox-label item-picker-row">
                  <input type="checkbox" checked={form.productIds.includes(p.id)} onChange={()=>toggleProduct(p.id)}/>
                  <span style={{flex:1}}>{p.name} <small>{p.unit?`${p.unit} · `:""}Combo ₹{p.price}{p.mrp!=null?` · MRP ₹${p.mrp}`:""} · stock {p.stock}</small></span>
                  <button type="button" className="secondary" onClick={()=>{setProductEditor(p);setProductDraft({name:p.name,price:String(p.price),mrp:p.mrp!=null?String(p.mrp):"",stock:String(p.stock),unit:p.unit??"",imageUrl:p.imageUrl??""});}}>Edit</button>
                  <button type="button" className="danger" disabled={busy} onClick={()=>void removeCatalogProduct(p)}>Delete</button>
                </div>)}</div>
              </details>}
          </fieldset>}
    </>}
    {error&&<p className="auth-error">{error}</p>}
    {!canSubmit&&!error&&<p className="muted-note">{!form.imageUrl.startsWith("http")?"Upload a banner image first.":form.linkType==="PRODUCTS"&&!form.productIds.length?(form.service==="FOOD"?"Select at least one food item below.":"Select at least one product below."):"Fill the required fields above."}</p>}
    <div style={{display:"flex",gap:8}}>
      <button className="primary" disabled={busy||!canSubmit}>{busy?"Saving…":banner?"Save changes":"Add banner"}</button>
      {banner&&<button type="button" className="secondary" disabled={busy} onClick={onDone}>Cancel</button>}
    </div>
  </form>;
}

function PricingSettingsPanel(){
  const [pricing,setPricing]=useState<AdminPricingSettings|null>(null);
  const [form,setForm]=useState<AdminPricingSettings|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [saved,setSaved]=useState(false);
  const load=useCallback(async()=>{try{const r=await adminApi<{pricing:AdminPricingSettings}>("/pricing-settings");setPricing(r.pricing);setForm(r.pricing);setError("");}catch(e){setError(e instanceof Error?e.message:"Could not load pricing settings");}},[]);
  useEffect(()=>{const initial=setTimeout(()=>void load(),0);return()=>clearTimeout(initial);},[load]);

  const save=async(e:React.FormEvent)=>{
    e.preventDefault();
    if(!form)return;
    setBusy(true);setError("");setSaved(false);
    try{
      const r=await adminApi<{pricing:AdminPricingSettings}>("/pricing-settings",{method:"PATCH",body:JSON.stringify(form)});
      setPricing(r.pricing);setForm(r.pricing);setSaved(true);setTimeout(()=>setSaved(false),2500);
    }catch(e){setError(e instanceof Error?e.message:"Could not save pricing settings");}finally{setBusy(false);}
  };

  if(!form)return <div className="inline-form"><p className="muted-note">{error||"Loading pricing settings…"}</p></div>;

  return <form className="auth-form inline-form" onSubmit={(e)=>void save(e)}>
    <h4 style={{margin:"0 0 4px",fontSize:11}}>Platform fees & tax</h4>
    <div className="permission-grid" style={{gridTemplateColumns:"repeat(auto-fill,minmax(180px,1fr))"}}>
      <label>Delivery fee (₹)<input type="number" min={0} step="1" value={form.deliveryFee} onChange={(e)=>setForm({...form,deliveryFee:Number(e.target.value)})}/></label>
      <label>Platform fee (₹)<input type="number" min={0} step="1" value={form.platformFee} onChange={(e)=>setForm({...form,platformFee:Number(e.target.value)})}/></label>
      <label>Tax rate (%)<input type="number" min={0} max={100} step="0.1" value={form.taxRatePercent} onChange={(e)=>setForm({...form,taxRatePercent:Number(e.target.value)})}/></label>
      <label>Restaurant discount threshold (₹)<input type="number" min={0} step="1" value={form.restaurantDiscountThreshold} onChange={(e)=>setForm({...form,restaurantDiscountThreshold:Number(e.target.value)})}/></label>
      <label>Restaurant discount amount (₹)<input type="number" min={0} step="1" value={form.restaurantDiscountAmount} onChange={(e)=>setForm({...form,restaurantDiscountAmount:Number(e.target.value)})}/></label>
      <label>Vendor commission (%)<input type="number" min={0} max={100} step="0.1" value={form.vendorCommissionPercent} onChange={(e)=>setForm({...form,vendorCommissionPercent:Number(e.target.value)})}/></label>
      <label>Partner payout per food delivery (₹)<input type="number" min={0} step="1" value={form.deliveryPartnerPayout} onChange={(e)=>setForm({...form,deliveryPartnerPayout:Number(e.target.value)})}/></label>
    </div>
    <p className="muted-note">Orders above the threshold automatically get the discount amount taken off — this is separate from coupon codes below.</p>
    {error&&<p className="auth-error">{error}</p>}
    {saved&&<p className="muted-note" style={{color:"#247340"}}>Saved — every new order uses these values immediately.</p>}
    <button className="primary" disabled={busy || JSON.stringify(form)===JSON.stringify(pricing)}>{busy?"Saving…":"Save pricing"}</button>
  </form>;
}

function ServicePricingPanel(){
  const [rows,setRows]=useState<AdminServicePricing[]|null>(null);
  const [busy,setBusy]=useState<string|null>(null);
  const [error,setError]=useState("");
  const load=useCallback(async()=>{try{const r=await adminApi<{pricing:AdminServicePricing[]}>("/service-pricing");setRows(r.pricing.filter((row)=>row.service==="Bike Taxi"||row.service==="Parcel"));setError("");}catch(e){setError(e instanceof Error?e.message:"Could not load service pricing");}},[]);
  useEffect(()=>{const initial=setTimeout(()=>void load(),0);return()=>clearTimeout(initial);},[load]);
  const update=(service:AdminServicePricing["service"],field:keyof Omit<AdminServicePricing,"service">,value:number|boolean)=>setRows((current)=>current?.map((row)=>row.service===service?{...row,[field]:value}:row)??null);
  const save=async(row:AdminServicePricing)=>{setBusy(row.service);setError("");try{await adminApi(`/service-pricing/${encodeURIComponent(row.service)}`,{method:"PATCH",body:JSON.stringify(row)});await load();}catch(e){setError(e instanceof Error?e.message:"Could not save service pricing");}finally{setBusy(null);}};
  if(!rows)return <div className="inline-form"><p className="muted-note">{error||"Loading ride and parcel pricing…"}</p></div>;
  return <div className="auth-form inline-form">
    <h4 style={{margin:"0 0 4px",fontSize:11}}>Bike taxi & parcel pricing</h4>
    {error&&<p className="auth-error">{error}</p>}
    <div className="directory">{rows.map((row)=><article key={row.service}>
      <i>{row.service[0]}</i>
      <span><b>{row.service}</b><small>Fare = base + per km + platform fee. Partner payout is calculated from fare.</small></span>
      <label>Base ₹<input type="number" min={0} step="1" value={row.baseFare} onChange={(e)=>update(row.service,"baseFare",Number(e.target.value))}/></label>
      <label>Per km ₹<input type="number" min={0} step="1" value={row.perKm} onChange={(e)=>update(row.service,"perKm",Number(e.target.value))}/></label>
      <label>Fee ₹<input type="number" min={0} step="1" value={row.platformFee} onChange={(e)=>update(row.service,"platformFee",Number(e.target.value))}/></label>
      <label>Payout %<input type="number" min={0} max={100} step="0.1" value={row.partnerPayoutPercent} onChange={(e)=>update(row.service,"partnerPayoutPercent",Number(e.target.value))}/></label>
      {row.service==="Bike Taxi"&&<>
        <label className="checkbox-label"><input type="checkbox" checked={row.firstRidePromoEnabled!==false} onChange={(e)=>update(row.service,"firstRidePromoEnabled",e.target.checked)}/>First ride promo enabled</label>
        <label>First ride customer total (₹)<input type="number" min={0} step="1" value={row.firstRidePromoTotal??9} onChange={(e)=>update(row.service,"firstRidePromoTotal",Number(e.target.value))}/></label>
        <label>Maximum eligible distance (km)<input type="number" min={0} step="0.1" value={row.firstRidePromoMaxKm??3} onChange={(e)=>update(row.service,"firstRidePromoMaxKm",Number(e.target.value))}/></label>
      </>}
      <button className="secondary" disabled={busy===row.service} onClick={()=>void save(row)}>{busy===row.service?"Saving…":"Save"}</button>
    </article>)}</div>
  </div>;
}

function CouponsPanel(){
  const [coupons,setCoupons]=useState<AdminCoupon[]|null>(null);
  const [showCreate,setShowCreate]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const load=useCallback(async()=>{try{const r=await adminApi<{coupons:AdminCoupon[]}>("/coupons");setCoupons(r.coupons);setError("");}catch(e){setError(e instanceof Error?e.message:"Could not load coupons");}},[]);
  useEffect(()=>{const initial=setTimeout(()=>void load(),0);return()=>clearTimeout(initial);},[load]);

  const toggleActive=async(c:AdminCoupon)=>{setBusy(true);try{await adminApi(`/coupons/${c.id}`,{method:"PATCH",body:JSON.stringify({active:!c.active})});await load();}catch(e){setError(e instanceof Error?e.message:"Could not update coupon");}finally{setBusy(false);}};
  const remove=async(c:AdminCoupon)=>{if(!confirm(`Delete coupon ${c.code}?`))return;setBusy(true);try{await adminApi(`/coupons/${c.id}`,{method:"DELETE"});await load();}catch(e){setError(e instanceof Error?e.message:"Could not delete coupon");}finally{setBusy(false);}};

  const describe=(c:AdminCoupon)=>c.type==="FREE_DELIVERY"?"Free delivery":c.type==="PERCENT"?`${c.value}% off${c.maxDiscount?` up to ₹${c.maxDiscount}`:""}`:`₹${c.value} off`;

  return <div>
    <h4 style={{margin:"0 0 10px",fontSize:11}}>Coupon codes</h4>
    {error&&<p className="auth-error">{error}</p>}
    <PrimaryActionButton label={showCreate?"Cancel":"+ Create Coupon"} onClick={()=>setShowCreate(!showCreate)}/>
    {showCreate&&<CreateCouponForm onCreated={()=>{setShowCreate(false);void load();}}/>}
    {coupons===null?<Empty title="Loading…" copy="Fetching coupons."/>:!coupons.length?<Empty title="No coupons yet" copy="Create one above to offer customers a discount code."/>:
    <div className="directory">{coupons.map((c)=><article key={c.id}>
      <i>%</i>
      <span><b>{c.code}</b><small>{describe(c)}{c.minOrder>0?` • min order ₹${c.minOrder}`:""}{c.title&&c.title!==c.code?` • ${c.title}`:""} • {c.targetFoodItemIds.length?`${c.targetFoodItemIds.length} selected food item${c.targetFoodItemIds.length===1?"":"s"}`:c.targetRestaurantIds.length?`${c.targetRestaurantIds.length} selected restaurant${c.targetRestaurantIds.length===1?"":"s"}`:"All restaurants"}{c.showOnHome?" • Shown on app home":""}</small></span>
      <span className={`status status-${c.active?"active":"suspended"}`}>● {c.active?"Active":"Inactive"}</span>
      <button className="secondary" disabled={busy} onClick={()=>void toggleActive(c)}>{c.active?"Deactivate":"Activate"}</button>
      <button className="secondary danger-text" disabled={busy} onClick={()=>void remove(c)}>Delete</button>
    </article>)}</div>}
  </div>;
}

function CreateCouponForm({onCreated}:{onCreated:()=>void}){
  const [form,setForm]=useState({code:"",title:"",description:"",type:"PERCENT" as AdminCoupon["type"],value:"10",minOrder:"0",maxDiscount:"",targetRestaurantIds:[] as string[],targetFoodItemIds:[] as string[],showOnHome:true});
  const [restaurants,setRestaurants]=useState<AdminRestaurant[]|null>(null);
  const [menus,setMenus]=useState<Record<string,AdminMenuItem[]>>({});
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  useEffect(()=>{let cancelled=false;adminApi<{restaurants:AdminRestaurant[]}>("/restaurants").then((r)=>{if(!cancelled)setRestaurants(r.restaurants);}).catch((e)=>{if(!cancelled)setError(e instanceof Error?e.message:"Could not load restaurants");});return()=>{cancelled=true;};},[]);
  const toggleRestaurant=async(id:string)=>{
    if(form.targetRestaurantIds.includes(id)){
      const removedFoodIds=new Set((menus[id]||[]).map((item)=>item.id));
      setForm((current)=>({...current,targetRestaurantIds:current.targetRestaurantIds.filter((x)=>x!==id),targetFoodItemIds:current.targetFoodItemIds.filter((x)=>!removedFoodIds.has(x))}));
      return;
    }
    setForm((current)=>({...current,targetRestaurantIds:[...current.targetRestaurantIds,id]}));
    if(!menus[id]){
      try{const result=await adminApi<{items:AdminMenuItem[]}>(`/restaurants/${id}/menu`);setMenus((current)=>({...current,[id]:result.items}));}
      catch(e){setError(e instanceof Error?e.message:"Could not load this restaurant's food items");}
    }
  };
  const toggleFood=(id:string)=>setForm((current)=>({...current,targetFoodItemIds:current.targetFoodItemIds.includes(id)?current.targetFoodItemIds.filter((x)=>x!==id):[...current.targetFoodItemIds,id]}));
  const submit=async(e:React.FormEvent)=>{e.preventDefault();setBusy(true);setError("");
    try{
      await adminApi("/coupons",{method:"POST",body:JSON.stringify({
        code:form.code,
        title:form.title||form.code,
        description:form.description,
        type:form.type,
        value:form.type==="FREE_DELIVERY"?0:Number(form.value),
        minOrder:Number(form.minOrder)||0,
        maxDiscount:form.maxDiscount?Number(form.maxDiscount):null,
        targetRestaurantIds:form.targetRestaurantIds,
        targetFoodItemIds:form.targetFoodItemIds,
        showOnHome:form.showOnHome,
      })});
      onCreated();
    }catch(e){setError(e instanceof Error?e.message:"Could not create this coupon");}finally{setBusy(false);}
  };
  return <form className="auth-form inline-form" onSubmit={(e)=>void submit(e)}>
    <label>Code<input required value={form.code} onChange={(e)=>setForm({...form,code:e.target.value.toUpperCase()})}/></label>
    <label>Title (optional)<input value={form.title} onChange={(e)=>setForm({...form,title:e.target.value})}/></label>
    <label>Description (optional)<input value={form.description} onChange={(e)=>setForm({...form,description:e.target.value})} placeholder="Short message shown to customers"/></label>
    <label>Type
      <select value={form.type} onChange={(e)=>setForm({...form,type:e.target.value as AdminCoupon["type"]})}>
        <option value="PERCENT">Percentage off</option>
        <option value="FLAT">Flat amount off</option>
        <option value="FREE_DELIVERY">Free delivery</option>
      </select>
    </label>
    {form.type!=="FREE_DELIVERY"&&<label>{form.type==="PERCENT"?"Percent off":"Amount off (₹)"}<input required type="number" min="1" value={form.value} onChange={(e)=>setForm({...form,value:e.target.value})}/></label>}
    <label>Minimum order (₹)<input type="number" min="0" value={form.minOrder} onChange={(e)=>setForm({...form,minOrder:e.target.value})}/></label>
    {form.type==="PERCENT"&&<label>Max discount cap (₹, optional)<input type="number" min="0" value={form.maxDiscount} onChange={(e)=>setForm({...form,maxDiscount:e.target.value})}/></label>}
    <fieldset className="target-picker">
      <legend>Apply offer to restaurants</legend>
      <p>Leave every restaurant unchecked to make this a platform-wide offer.</p>
      {restaurants===null?<small>Loading restaurants…</small>:restaurants.map((restaurant)=><label key={restaurant.id} className="checkbox-label">
        <input type="checkbox" checked={form.targetRestaurantIds.includes(restaurant.id)} onChange={()=>void toggleRestaurant(restaurant.id)}/>
        {restaurant.name} <small>({restaurant.area})</small>
      </label>)}
    </fieldset>
    {form.targetRestaurantIds.length>0&&<fieldset className="target-picker">
      <legend>Optional: only selected food items</legend>
      <p>Leave all food items unchecked to apply the offer to the entire selected restaurant.</p>
      {form.targetRestaurantIds.map((restaurantId)=>{
        const restaurant=restaurants?.find((item)=>item.id===restaurantId);
        const items=menus[restaurantId];
        return <div key={restaurantId} className="food-target-group"><b>{restaurant?.name||"Restaurant"}</b>{items===undefined?<small>Loading food items…</small>:items.length===0?<small>No food items available.</small>:items.map((item)=><label key={item.id} className="checkbox-label small"><input type="checkbox" checked={form.targetFoodItemIds.includes(item.id)} onChange={()=>toggleFood(item.id)}/>{item.name} • ₹{item.price}</label>)}</div>;
      })}
    </fieldset>}
    <label className="checkbox-label"><input type="checkbox" checked={form.showOnHome} onChange={(e)=>setForm({...form,showOnHome:e.target.checked})}/>Show this offer below the customer app home search bar</label>
    {error&&<p className="auth-error">{error}</p>}
    <button className="primary" disabled={busy}>{busy?"Creating…":"Create coupon"}</button>
  </form>;
}

function WorkspacePage({eyebrow,title,copy,children}:{eyebrow:string;title:string;copy:string;children:React.ReactNode}){return <section className="workspace-page"><div className="page-head"><small>{eyebrow}</small><h1>{title}</h1><p>{copy}</p></div>{children}</section>}
function StatsPage({title,stats}:{title:string;stats:string[][]}){return <WorkspacePage eyebrow="LIVE SUMMARY" title={title} copy="Calculated from current platform activity."><div className="stat-list">{stats.map((x)=><article key={x[0]}><span>{x[0]}</span><strong>{x[1]}</strong></article>)}</div></WorkspacePage>}
function Directory({title,rows}:{title:string;rows:string[][]}){return <WorkspacePage eyebrow="DIRECTORY" title={title} copy="Operational records available to this admin role."><div className="directory">{rows.map((x)=><article key={x[0]}><i>{x[0][0]}</i><span><b>{x[0]}</b><small>{x[1]}</small></span><Status value={x[2].toUpperCase().replaceAll(" ","_")}/></article>)}</div></WorkspacePage>}

// This app is the Admin / Telecaller console. Customer, vendor and delivery
// partner accounts are turned away with guidance to the right mobile app.
function roleGuidance(role:string):string{
  if(role==="CUSTOMER")return "This account is a customer account. Use the Goocart customer app to browse and order.";
  if(role==="DELIVERY_PARTNER")return "This account is a delivery partner account. Use the Goocart Partner app to manage deliveries.";
  if(role==="VENDOR_OWNER"||role==="VENDOR_MANAGER"||role==="VENDOR_STAFF")return "This account is a vendor account. Use the Goocart Vendor app to manage your restaurant.";
  return "This account isn't set up for the Goocart Admin console.";
}

export default function Home(){
  const {state,busy,toast,error,act,retry,setOrdersPage}=useGoocart();
  if(error?.code==="AUTH_REQUIRED")return <AuthGate onAuthenticated={()=>void retry()}/>;
  if(error)return <main className="fatal"><Brand/><h1>Goocart couldn’t start</h1><p>{error.message}</p><button onClick={()=>void retry()}>Try again</button></main>;
  if(!state)return <main className="loading"><Brand/><div className="loader"/><p>Starting Goocart...</p></main>;

  const role=state.actor.role;
  const isAdmin=role.includes("ADMIN");
  const isTelecaller=role==="TELECALLER";
  let content:React.ReactNode;
  if(isAdmin){
    content=<Admin state={state} act={act} busy={busy} setOrdersPage={setOrdersPage} reload={()=>void retry(true)}/>;
  }else if(isTelecaller){
    if(state.actor.mustChangePassword){
      content=<ForcePasswordChange onDone={()=>void retry()}/>;
    }else{
      content=<TelecallerPortal state={state} act={act} busy={busy} setOrdersPage={setOrdersPage}/>;
    }
  }else{
    content=<main className="fatal"><Brand/><h1>This is the Admin console</h1><p>{roleGuidance(role)}</p><button onClick={()=>void logout()}>Sign out</button></main>;
  }
  return <div>{busy&&<div className="syncing">Syncing…</div>}{toast&&<div className="toast">{toast}</div>}{content}</div>;
}
