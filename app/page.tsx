"use client";
/* The legacy operational console contains two effects that reconcile derived page/form state. */
/* eslint-disable react-hooks/set-state-in-effect */

import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { FranchiseConsole } from "./tenant-admin";
import { Fresh365Console } from "./fresh365";
import { CouponsStudio } from "./coupons-studio";
import { PromotionalNotifications } from "./promotional-notifications";
import { ReviewsConsole } from "./reviews";
import { AdminShell } from "../features/shell/admin-shell";
import { EmptyState, MetricGrid, PageHeader, StatusBadge } from "../features/admin-components";
import { adminScopedPath, adminScopeHeaders, requestJson } from "../features/api-client";

type Service = "Food" | "Grocery" | "Vegetables" | "Mart" | "Medicine" | "Meat" | "Bike Taxi" | "Parcel";
type Product = { id:string; service:Service; vendor:string; name:string; description:string; image_url:string|null; price:number; mrp:number|null; unit:string|null; category:string; prescription_required?:boolean; stock:number; rating:number; eta:string };
type Order = { id:string; reference:string; service:Service; vendor:string; vendor_id:string; customer:string; customer_id:string; partner:string|null; partner_id:string|null; status:string; total:number; details:Record<string,unknown>; created_at:string; updated_at:string };
type Offer = { id:string;vendor_id:string;vendor:string;title:string;code:string;discount_percent:number;min_order:number;active:number;created_at:string;updated_at:string };
type PlatformUser = { id:string;email:string;name:string;role:string;status:string;permissions?:string[];mustChangePassword?:boolean;created_at?:string };
type PageMeta = { page:number; limit:number; total:number; hasMore:boolean };
type Snapshot = { actor:PlatformUser; products:Product[]; orders:Order[]; offers:Offer[]; services:{service:Service;enabled:number}[]; pricing:{service:Service;base_fare:number;per_km:number;platform_fee:number}[]; settings:Record<string,string>; users:PlatformUser[]; auditLogs:Record<string,unknown>[]; pagination?:{orders:PageMeta;products:PageMeta} };
type ApiResult = { success:boolean; data?:Snapshot; error?:{code?:string;message:string}; message?:string|null };
type ErrorState = { code:string; message:string };
type SnapshotQuery = { ordersPage?:number; productsPage?:number };

async function readApiJson<T>(response:Response):Promise<T>{
  const contentType=response.headers.get("content-type")||"";
  const raw=await response.text();
  if(!contentType.toLowerCase().includes("application/json")){
    if(response.status>=500)throw new Error("The Goocart backend is temporarily unavailable. Please retry in a moment.");
    throw new Error(`The server returned an unexpected response (${response.status}).`);
  }
  try{return JSON.parse(raw) as T;}catch{throw new Error("The server returned invalid JSON. Please retry.");}
}

const adminNav:string[] = ["Dashboard","Live Orders","Live Operations","Orders","Rides","Parcels","Vendors","Delivery Partners","Telecallers","Customers","Catalog","Combo Offers","Banners","Coupons","Promotional Notifications","Ratings & Reviews","Fresh365","Discounts & Pricing","Automation","Finance","Support","Reports","Settings"];
const telecallerNav:string[] = ["Orders","Live Orders"];
const allServices:Service[] = ["Food","Grocery","Vegetables","Mart","Medicine","Meat","Bike Taxi","Parcel"];
const pagePermission:Record<string,string|undefined> = {
  Dashboard:"dashboard", "Live Orders":"orders", "Live Operations":"live_operations", Orders:"orders", Rides:"orders", Parcels:"orders",
  Vendors:"vendors", "Delivery Partners":"delivery_partners", Telecallers:"admin_users", Customers:"customers", Catalog:"catalog", "Combo Offers":"catalog",
  Banners:"banners", Coupons:"coupons", "Promotional Notifications":"banners", "Ratings & Reviews":"reviews", Fresh365:"fresh365", "Discounts & Pricing":"discounts", Finance:"finance", Support:"support", Reports:"reports", Settings:"settings",
  Franchises:"franchises", "Franchise Applications":"franchises", "Subscription Plans":"franchises", "Platform Configuration":"franchises", "Franchise Branches":"franchises", "Tenant Settings":"settings",
};
function pagesForActor(actor:PlatformUser, candidate:string[]):string[]{
  if (actor.role === "SUPER_ADMIN" || actor.role === "ADMIN") return candidate;
  const permissions = new Set(actor.permissions ?? []);
  return candidate.filter((page) => {
    const required = pagePermission[page];
    return required ? permissions.has(required) : false;
  });
}
type CatalogCategoryRow={id:string;service?:Service;key:string;label:string;imageUrl?:unknown;image?:unknown;image_url?:unknown;icon?:unknown;photo?:unknown;images?:unknown;sortOrder:number;source?:"restaurant-cuisine"|"product"};
function catalogServiceName(category:CatalogCategoryRow):Service{return (category.label?.trim()||category.key) as Service;}
const API_IMAGE_ORIGIN="https://api.goocartindia.com";
function findImageValue(value:unknown,depth=0):string{if(depth>5||value==null)return "";if(typeof value==="string")return value.trim();if(Array.isArray(value)){for(const item of value){const result=findImageValue(item,depth+1);if(result)return result;}return "";}if(typeof value!=="object")return "";const record=value as Record<string,unknown>;for(const key of ["url","src","secure_url","secureUrl","publicUrl","imageUrl","image_url","image","icon","photo","images","thumbnail","path"]){const result=findImageValue(record[key],depth+1);if(result)return result;}return "";}
function imageSource(value:unknown){const source=findImageValue(value);if(!source)return "";if(/^data:image\//i.test(source)||/^blob:/i.test(source))return source;if(/^https?:\/\//i.test(source))return source;if(source.startsWith("//"))return `https:${source}`;if(/^[a-z][a-z\d+.-]*:/i.test(source))return "";const clean=source.replace(/^\.\/?/,"").replace(/^\/+/,"");const legacy=clean.match(/^(?:api\/v1\/)?(?:content|commerce)\/assets\/(.+)$/i);if(legacy)return `${API_IMAGE_ORIGIN}/api/v1/commerce/assets/${encodeURIComponent(legacy[1])}`;if(/^[^/]+\.(?:avif|gif|jpe?g|png|webp)$/i.test(clean))return `${API_IMAGE_ORIGIN}/api/v1/commerce/assets/${encodeURIComponent(clean)}`;return new URL(clean,`${API_IMAGE_ORIGIN}/`).toString();}
function DatabaseImage({value,alt="",className,fallback=""}:{value:unknown;alt?:string;className?:string;fallback?:string}){const [failed,setFailed]=useState(false);const src=imageSource(value);if(!src||failed)return fallback?<i>{fallback}</i>:<div className={`${className??""} image-upload-empty`}>No image</div>;return <Image src={src} alt={alt} width={640} height={480} unoptimized className={className} onError={()=>setFailed(true)}/>;}
const money = (value:number) => `₹${Math.round(value).toLocaleString("en-IN")}`;
const label = (value:string) => value.replaceAll("_"," ").toLowerCase().replace(/\b\w/g,(x)=>x.toUpperCase());
const terminalStatuses=["DELIVERED","COMPLETED","CANCELLED_BY_ADMIN","CANCELLED_BY_CUSTOMER","AUTO_CANCELLED","EXPIRED","VENDOR_REJECTED","CANCELLED"];
type CatalogProduct = { id:string; service:Service; vendorName:string; name:string; description:string; imageUrl:string|null; price:number; basePrice?:number; mrp:number|null; unit:string|null; variants?:{key:string;name:string;unit?:string;price:number}[]; category:string; prescriptionRequired:boolean; stock:number; rating:number; ratingCount?:number; reviewCount?:number; eta:string; tenantId?:string|null; branchId?:string|null };

function detail(order:Order,key:string,fallback="—"){const value=order.details[key];return typeof value==="string"||typeof value==="number"?String(value):fallback;}
function orderSummary(order:Order){const items=Array.isArray(order.details.items)?order.details.items as {name?:string;qty?:number}[]:[];if(items.length)return items.map((x)=>`${x.qty||1}× ${x.name||"Item"}`).join(", ");return order.service==="Parcel"?detail(order,"packageType","Parcel"): `${detail(order,"distance","4.2")} km trip`;}

function Brand(){ return <div className="brand"><Image src="/goocart-logo.png" alt="Goocart" width={960} height={161} priority style={{height:26,width:"auto"}}/></div>; }
function Status({value}:{value:string}){ return <StatusBadge value={value}>{label(value)}</StatusBadge>; }
function Empty({title,copy}:{title:string;copy:string}){ return <EmptyState title={title} description={copy}/>; }

function EyeIcon(){return <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8Z"/><circle cx="12" cy="12" r="3"/></svg>;}
function EyeOffIcon(){return <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17.94 17.94A10.94 10.94 0 0 1 12 20c-7 0-11-8-11-8a20.3 20.3 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a20.28 20.28 0 0 1-2.16 3.19M14.12 14.12a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>;}

function PasswordField({label:fieldLabel,value,onChange,minLength=8}:{label:string;value:string;onChange:(value:string)=>void;minLength?:number}){
  const [visible,setVisible]=useState(false);
  return <label>{fieldLabel}<div className="password-field">
    <input required minLength={minLength} type={visible?"text":"password"} value={value} onChange={(e)=>onChange(e.target.value)}/>
    <button type="button" className="password-toggle" onClick={()=>setVisible(!visible)} aria-label={visible?"Hide password":"Show password"}>{visible?<EyeOffIcon/>:<EyeIcon/>}</button>
  </div></label>;
}

async function uploadCatalogImage(file:File):Promise<string>{const body=new FormData();body.append("file",file);body.append("scope","admin");const response=await fetch("/api/v1/admin/uploads/catalog-image",{method:"POST",body});const payload=await response.json() as {success:boolean;data?:{imageUrl:string};error?:{message?:string}};if(!response.ok||!payload.success||!payload.data?.imageUrl)throw new Error(payload.error?.message||"Image upload failed.");return payload.data.imageUrl;}

function ImageUploadField({label:fieldLabel,value,onChange}:{label:string;value:string;onChange:(value:string)=>void}){
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [preview,setPreview]=useState("");
  const pick=async(e:React.ChangeEvent<HTMLInputElement>)=>{
    const file=e.target.files?.[0];
    e.target.value="";
    if(!file)return;
    setBusy(true);setError("");
    const localPreview=URL.createObjectURL(file);setPreview(localPreview);
    try{if(!/^image\/(jpeg|png|webp)$/i.test(file.type))throw new Error("Use a JPEG, PNG, or WebP image.");if(file.size>5*1024*1024)throw new Error("Image must be 5 MB or smaller.");const uploaded=await uploadCatalogImage(file);onChange(uploaded);setPreview("");URL.revokeObjectURL(localPreview);}
    catch(err){setError(err instanceof Error?err.message:"Could not upload this image. Check S3 storage configuration and try again.");}
    finally{setBusy(false);}
  };
  return <label>{fieldLabel}<div className="image-upload-field">
    {value||preview?<DatabaseImage value={value||preview} className="image-upload-preview" fallback="No image"/>:<div className="image-upload-preview image-upload-empty">No image</div>}
    <div className="image-upload-controls">
      <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e)=>void pick(e)} disabled={busy}/>
      {(value||preview)&&<button type="button" className="secondary" onClick={()=>{onChange("");setPreview("");}}>Remove</button>}
    </div>
  </div>{busy&&<small className="muted-note">Uploading image… keep this form open until upload completes.</small>}{error&&<p className="auth-error">{error}</p>}</label>;
}

function CoordinateFields({latitude,longitude,onChange,copy="Use the map pin or capture this device's current location."}:{latitude:string;longitude:string;onChange:(latitude:string,longitude:string)=>void;copy?:string}){
  const [busy,setBusy]=useState(false);const [error,setError]=useState("");
  const locate=()=>{if(!navigator.geolocation){setError("This browser does not support location access.");return;}setBusy(true);setError("");navigator.geolocation.getCurrentPosition((position)=>{onChange(position.coords.latitude.toFixed(6),position.coords.longitude.toFixed(6));setBusy(false);},(reason)=>{setError(reason.message||"Allow location access in your browser settings and try again.");setBusy(false);},{enableHighAccuracy:true,timeout:15000,maximumAge:0});};
  return <div className="coordinate-fields"><p>{copy}</p><div><label>Latitude<input type="number" step="any" value={latitude} onChange={(e)=>onChange(e.target.value,longitude)} placeholder="17.119959"/></label><label>Longitude<input type="number" step="any" value={longitude} onChange={(e)=>onChange(latitude,e.target.value)} placeholder="81.288792"/></label><button type="button" className="secondary" disabled={busy} onClick={locate}>{busy?"Reading location…":"Use device location"}</button></div>{error&&<small className="auth-error">{error}</small>}</div>;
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
  useEffect(()=>{pagesRef.current=pages;},[pages]);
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
      const json=await readApiJson<ApiResult>(res);
      if(!json.success||!json.data){
        const code=json.error?.code||"UNKNOWN";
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
  useEffect(()=>{const initial=setTimeout(()=>void load(),0);const timer=setInterval(()=>{if(canPoll.current)void load(true);},10_000);return()=>{clearTimeout(initial);clearInterval(timer);};},[load]);
  const act=useCallback(async(body:Record<string,unknown>)=>{try{setBusy(true);const res=await fetch("/api/goocart",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body)});const json=await readApiJson<ApiResult>(res);if(!json.success||!json.data)throw new Error(json.error?.message||"Action failed");setState(json.data);setToast(json.message||"Updated");setTimeout(()=>setToast(""),2800);return true;}catch(e){setToast(e instanceof Error?e.message:"Action failed");setTimeout(()=>setToast(""),3500);return false;}finally{setBusy(false);}},[]);
  return {state,busy,toast,error,act,retry:load,pages,setOrdersPage,setProductsPage};
}

async function logout(){await fetch("/api/auth/logout",{method:"POST"});window.location.reload();}

function AuthGate({onAuthenticated}:{onAuthenticated:()=>void}){
  const [isSignup,setIsSignup]=useState(false);
  const [name,setName]=useState(""); const [email,setEmail]=useState(""); const [password,setPassword]=useState("");
  const [role,setRole]=useState("SUPER_ADMIN");
  const [busy,setBusy]=useState(false); const [error,setError]=useState("");
  const roles=[
    ["SUPER_ADMIN","Super Admin","Full platform control"],["FRANCHISE_ADMIN","Franchise Admin","Manage your franchise"],["BRANCH_ADMIN","Branch Admin","Run an assigned branch"],
    ["OPERATIONS_ADMIN","Operations","Orders and dispatch"],["FINANCE_ADMIN","Finance","Pricing and settlements"],["MARKETING_ADMIN","Marketing","Offers and campaigns"],
  ] as const;
  const selectedRole=roles.find((item)=>item[0]===role)??roles[0];

  const submitPassword=async(e:React.FormEvent)=>{e.preventDefault();setBusy(true);setError("");
    try{const res=await fetch(isSignup?"/api/auth/signup":"/api/auth/login",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(isSignup?{email,password,name}:{email,password,app:"admin",role})});const json=await readApiJson<ApiResult>(res);if(!json.success)throw new Error(json.error?.message||"Something went wrong");onAuthenticated();}
    catch(e){setError(e instanceof Error?e.message:"Something went wrong");}finally{setBusy(false);}};

  return <main className="auth-gate">
    <section className="auth-showcase"><Brand/><div><small>GOOCART OPERATIONS CLOUD</small><h1>Run every service from one command centre.</h1><p>Franchises, branches, vendors, delivery and customer operations — connected in real time.</p></div><div className="auth-showcase-stats"><span><b>8</b><small>Services</small></span><span><b>24/7</b><small>Live visibility</small></span><span><b>Secure</b><small>Role access</small></span></div></section>
    <section className="auth-card"><div className="auth-card-head"><span className="auth-kicker">{isSignup?"ACCOUNT SETUP":"WELCOME BACK"}</span><span className="auth-status"><i/> Secure sign in</span></div><h2>{isSignup?"Create your admin account":"Sign in to Goocart Admin"}</h2>
    <p className="auth-subtitle">{isSignup?"Create an account to request access to the operations console.":"Your workspace opens according to the role and permissions assigned to your account."}</p>
    {!isSignup&&<div className="auth-role-picker"><div className="auth-role-heading"><b>Choose your workspace</b><small>{selectedRole[2]}</small></div><div className="auth-role-grid">{roles.map((item)=><button type="button" key={item[0]} className={role===item[0]?"selected":""} onClick={()=>{setRole(item[0]);setError("");}}><span>{item[1][0]}</span><b>{item[1]}</b><small>{item[2]}</small></button>)}</div></div>}
    <form className="auth-form" onSubmit={(e)=>void submitPassword(e)}>
      {isSignup&&<label>Full name<input required minLength={2} value={name} onChange={(e)=>setName(e.target.value)} placeholder="Your name" autoComplete="name"/></label>}
      <label>{isSignup ? "Work email" : "Work email or username"}<input required type={isSignup ? "email" : "text"} value={email} onChange={(e)=>setEmail(e.target.value)} placeholder={isSignup ? "you@company.com" : "you@company.com or username"} autoComplete={isSignup ? "email" : "username"}/></label>
      <PasswordField label="Password" value={password} onChange={setPassword}/>
      {error&&<p className="auth-error">{error}</p>}
      <button className="primary auth-submit" disabled={busy}>{busy?"Checking access…":isSignup?"Create account":`Continue as ${selectedRole[1]}`}</button>
    </form>
    <div className="auth-card-foot"><span>{isSignup?"Already have an account?":"Need an account?"}</span><button className="auth-switch" onClick={()=>{setIsSignup(!isSignup);setError("");}}>{isSignup?"Sign in":"Request access"}</button></div></section>
  </main>;
}

function Kpis({items}:{items:[string,string,string][]}){return <MetricGrid items={items}/>}
const nextAdminOrderAction=(order:Order):{to:string;label:string}|null=>{
  const store:{[key:string]:{to:string;label:string}}={
    PLACED:{to:"VENDOR_ACCEPTED",label:"Accept order"},
    VENDOR_ACCEPTED:{to:"PREPARING",label:"Start preparing"},
    PREPARING:{to:"READY_FOR_PICKUP",label:"Mark ready"},
    DELIVERY_PARTNER_ASSIGNED:{to:"GOING_TO_VENDOR",label:"Partner en route"},
    GOING_TO_VENDOR:{to:"ARRIVED_AT_VENDOR",label:"Partner arrived"},
    ARRIVED_AT_VENDOR:{to:"PICKED_UP",label:"Confirm pickup"},
    PICKED_UP:{to:"ON_THE_WAY",label:"On the way"},
    ON_THE_WAY:{to:"ARRIVED",label:"Arrived"},
    ARRIVED:{to:"DELIVERED",label:"Mark delivered"},
  };
  if(order.service==="Bike Taxi"){
    return ({PARTNER_ASSIGNED:{to:"ARRIVING",label:"Partner arriving"},ARRIVING:{to:"IN_PROGRESS",label:"Start ride"},IN_PROGRESS:{to:"COMPLETED",label:"Complete ride"}} as Record<string,{to:string;label:string}>)[order.status]??null;
  }
  if(order.service==="Parcel"){
    return ({PARTNER_ASSIGNED:{to:"PICKED_UP",label:"Confirm pickup"},PICKED_UP:{to:"IN_TRANSIT",label:"Start transit"},IN_TRANSIT:{to:"DELIVERED",label:"Mark delivered"},DELIVERY_FAILED:{to:"RETURNING",label:"Start return"},RETURNING:{to:"RETURNED",label:"Mark returned"}} as Record<string,{to:string;label:string}>)[order.status]??null;
  }
  return store[order.status]??null;
};
function OrdersTable({orders,act,busy}:{orders:Order[];act:(x:Record<string,unknown>)=>Promise<boolean>;busy:boolean}){return <div className="ops-table"><div className="ops-row ops-head"><span>REFERENCE</span><span>DETAILS</span><span>STATUS</span><span>VALUE</span><span>ACTION</span></div>{orders.map((o)=><div className="ops-row" key={o.id}><b>{o.reference}</b><span>{o.vendor}<small>{o.service} • {orderSummary(o)}</small>{o.status==="ARRIVED_AT_VENDOR"&&typeof o.details.pickupOtp==="string"&&<small><b>Pickup OTP: {o.details.pickupOtp}</b></small>}</span><Status value={o.status}/><strong>{money(o.total)}</strong><OrderAction order={o} act={act} busy={busy}/></div>)}{!orders.length&&<Empty title="No matching work" copy="New activity will appear here automatically."/>}</div>}
function AdminAssignInline({order}:{order:Order}){
  const [partners,setPartners]=useState<PhonePartner[]>([]); const [selected,setSelected]=useState(""); const [busy,setBusy]=useState(false); const [error,setError]=useState("");
  useEffect(()=>{let cancelled=false;const load=()=>{adminApi<{partners:PhonePartner[]}>('/partners').then((r)=>{if(!cancelled)setPartners(r.partners);}).catch((e)=>{if(!cancelled)setError(e instanceof Error?e.message:'Could not load riders');});};load();const timer=setInterval(load,10000);return()=>{cancelled=true;clearInterval(timer);}},[]);
  const eligible=partners.filter((p)=>partnerCanAccept(p,order.service==='Parcel'?'PARCEL':order.service==='Bike Taxi'?'RIDE':'FOOD'));
  const assign=async()=>{if(!selected)return;setBusy(true);setError('');try{const path=order.service==='Food'?`/orders/${order.id}/assign-partner`:`/service-orders/${order.id}/assign-partner`;await adminApi(path,{method:'POST',body:JSON.stringify({partnerId:selected})});window.location.reload();}catch(e){setError(e instanceof Error?e.message:'Could not assign rider');}finally{setBusy(false);}};
  return <div style={{display:'grid',gap:5}}><select aria-label={`Assign rider for ${order.reference}`} value={selected} disabled={busy||!eligible.length} onChange={(e)=>setSelected(e.target.value)}><option value="">{eligible.length?'Select online rider…':'No eligible riders'}</option>{eligible.map((p)=><option key={p.id} value={p.id}>{p.name}{p.phone?` · ${p.phone}`:''}</option>)}</select><button className="primary" disabled={busy||!selected} onClick={()=>void assign()}>{busy?'Assigning…':'Assign rider'}</button>{error&&<small className="auth-error">{error}</small>}</div>;
}
function OrderAction({order,act,busy}:{order:Order;act:(x:Record<string,unknown>)=>Promise<boolean>;busy:boolean}){if(terminalStatuses.includes(order.status))return null;const next=nextAdminOrderAction(order);return <div className="row-actions">{order.status==="READY_FOR_PICKUP"&&!order.partner_id&&<AdminAssignInline order={order}/>} {next&&order.status!=="READY_FOR_PICKUP"&&<button className="primary" disabled={busy} onClick={()=>void act({action:"order.transition",id:order.id,to:next.to})}>{busy?"Updating…":next.label}</button>}{order.status==="PLACED"&&<button className="secondary danger-text" disabled={busy} onClick={()=>void act({action:"order.transition",id:order.id,to:"VENDOR_REJECTED"})}>Reject</button>}<button className="danger" disabled={busy} onClick={()=>void act({action:"order.transition",id:order.id,to:"CANCELLED_BY_ADMIN"})}>Cancel</button></div>}

function ServiceOrdersTable({orders,act,busy,reload}:{orders:Order[];act:(x:Record<string,unknown>)=>Promise<boolean>;busy:boolean;reload:()=>void}){
  const [partners,setPartners]=useState<PhonePartner[]>([]);
  const [selected,setSelected]=useState<Record<string,string>>({});
  const [assigning,setAssigning]=useState<string|null>(null);
  const [error,setError]=useState("");
  useEffect(()=>{let cancelled=false;const load=()=>{adminApi<{partners:PhonePartner[]}>("/partners").then((result)=>{if(!cancelled)setPartners(result.partners);}).catch((e)=>{if(!cancelled)setError(e instanceof Error?e.message:"Could not load delivery partners");});};load();const timer=setInterval(load,10000);return()=>{cancelled=true;clearInterval(timer);};},[]);
  const availableFor=(service:string)=>partners.filter((partner)=>partnerCanAccept(partner,service.toLowerCase().includes("parcel")?"PARCEL":service.toLowerCase().includes("taxi")||service.toLowerCase().includes("ride")?"RIDE":"FOOD"));
  const assign=async(order:Order)=>{
    const partnerId=selected[order.id];if(!partnerId)return;
    setAssigning(order.id);setError("");
    try{
      await adminApi(`/service-orders/${order.id}/assign-partner`,{method:"POST",body:JSON.stringify({partnerId})});
      setSelected((current)=>({...current,[order.id]:""}));
      reload();
    }catch(e){setError(e instanceof Error?e.message:"Could not assign rider");}
    finally{setAssigning(null);}
  };
  const reassign=async(order:Order)=>{
    const partnerId=selected[order.id];if(!partnerId)return;
    setAssigning(order.id);setError("");
    try{
      await adminApi(`/service-orders/${order.id}/reassign-partner`,{method:"POST",body:JSON.stringify({partnerId})});
      setSelected((current)=>({...current,[order.id]:""}));
      reload();
    }catch(e){setError(e instanceof Error?e.message:"Could not reassign rider");}
    finally{setAssigning(null);}
  };
  return <>
    {error&&<p className="auth-error">{error}</p>}
    <div className="ops-table">
      <div className="ops-row ops-head"><span>REFERENCE</span><span>DETAILS</span><span>STATUS</span><span>VALUE</span><span>RIDER / ACTION</span></div>
      {orders.map((order)=>{const eligible=availableFor(order.service);return <div className="ops-row" key={order.id}>
        <b>{order.reference}</b><span>{order.customer}<small>{order.service} • {orderSummary(order)}</small></span><Status value={order.status}/><strong>{money(order.total)}</strong>
        <div className="row-actions" style={{display:"grid",gap:6}}>
          {order.partner_id?<><span>{order.partner||"Rider assigned"}</span><select aria-label={`Choose replacement rider for ${order.reference}`} disabled={!eligible.length||assigning===order.id} value={selected[order.id]??""} onChange={(event)=>setSelected((current)=>({...current,[order.id]:event.target.value}))}><option value="">{eligible.length?"Choose replacement…":"No eligible riders"}</option>{eligible.filter((p)=>p.id!==order.partner_id).map((partner)=><option key={partner.id} value={partner.id}>{partner.name}{partner.phone?` · ${partner.phone}`:""}</option>)}</select><button className="secondary" disabled={!selected[order.id]||assigning===order.id} onClick={()=>void reassign(order)}>{assigning===order.id?"Reassigning…":"Reassign"}</button></>:order.status==="READY_FOR_PICKUP"?<>
            <select aria-label={`Choose rider for ${order.reference}`} disabled={!eligible.length||assigning===order.id} value={selected[order.id]??""} onChange={(event)=>setSelected((current)=>({...current,[order.id]:event.target.value}))}>
              <option value="">{eligible.length?"Select online rider…":"No available riders"}</option>
              {eligible.map((partner)=><option key={partner.id} value={partner.id}>{partner.name}{partner.phone?` · ${partner.phone}`:""}</option>)}
            </select>
            <button className="primary" disabled={!selected[order.id]||assigning===order.id} onClick={()=>void assign(order)}>{assigning===order.id?"Assigning…":"Assign rider"}</button>
          </>:<span>Waiting for pickup</span>}
          {(typeof order.details.verificationCode==="string"||typeof order.details.pickupVerificationCode==="string")&&(order.status==="PARTNER_ASSIGNED"||order.status==="ARRIVING"||order.status==="IN_TRANSIT")&&<small className="muted-note"><b>Pickup / customer OTP:</b> {String(order.details.pickupVerificationCode??order.details.verificationCode)}</small>}
          {nextAdminOrderAction(order)&&<button className="primary" disabled={busy} onClick={()=>void act({action:"order.transition",id:order.id,to:nextAdminOrderAction(order)!.to})}>{nextAdminOrderAction(order)!.label}</button>}
          {!terminalStatuses.includes(order.status)&&<button className="danger" disabled={busy} onClick={()=>void act({action:"order.transition",id:order.id,to:"CANCELLED_BY_ADMIN"})}>Cancel</button>}
        </div>
      </div>;})}
      {!orders.length&&<Empty title="No matching work" copy="New store, ride, and parcel requests will appear here."/>}
    </div>
    {orders.some((order)=>order.status==="READY_FOR_PICKUP"&&!order.partner_id&&!availableFor(order.service).length)&&<p className="muted-note">Requests stay unassigned until a partner is online and has capacity for that service.</p>}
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
function Admin({state,act,busy,setOrdersPage,reload}:{state:Snapshot;act:(x:Record<string,unknown>)=>Promise<boolean>;busy:boolean;setOrdersPage:(page:number)=>void;reload:()=>void}){const [page,setPage]=useState("Dashboard");const orders=state.orders;const ordersMeta=state.pagination?.orders;const gmv=orders.reduce((s,x)=>s+x.total,0);const active=orders.filter((x)=>!terminalStatuses.includes(x.status));const rides=orders.filter((x)=>x.service==="Bike Taxi");const parcels=orders.filter((x)=>x.service==="Parcel");const orderCount=ordersMeta?.total??orders.length;const role=state.actor.role;const tenantNav=role==="SUPER_ADMIN"?["Franchises","Franchise Applications","Subscription Plans","Platform Configuration"]:role==="FRANCHISE_ADMIN"?["Franchise Branches","Tenant Settings"]:role==="BRANCH_ADMIN"?["Franchise Branches"]:[];const scopedNav=role==="SUPER_ADMIN"?adminNav:role==="FRANCHISE_ADMIN"?adminNav.filter((x)=>!["Telecallers","Settings"].includes(x)):role==="BRANCH_ADMIN"?["Dashboard","Live Orders","Live Operations","Orders","Rides","Parcels","Vendors","Delivery Partners","Customers","Catalog","Combo Offers","Support","Reports"]:adminNav;const nav=pagesForActor(state.actor,[...scopedNav,...tenantNav]);useEffect(()=>{if(!nav.includes(page))setPage(nav[0]??"Dashboard");},[nav,page]);if(!nav.length)return <main className="fatal"><Brand/><h1>No Admin access</h1><p>Your account has no page permissions. Ask a Super Admin to assign a role or permission.</p><button onClick={()=>void logout()}>Sign out</button></main>;return <AdminShell page={page} setPage={setPage} actor={state.actor} nav={nav} onLogout={()=>void logout()}>{page==="Dashboard"&&<><div className="overview"><span><small>Command center</small><h2>Operations at a glance.</h2></span><b>LIVE DATA</b></div><Kpis items={[[money(gmv),"Page GMV","This page"],[String(orderCount),"Total orders & jobs","All pages"],[String(active.length),"Active on page","Now"],[String(state.services.filter((x)=>x.enabled).length),"Enabled services",`of ${state.services.length}`]]}/>
<section className="panel"><div><span><h2>Live operations</h2><small>Customer, vendor and partner activity</small></span></div><OrdersTable orders={active.slice(0,7)} act={act} busy={busy}/></section></>}{page==="Fresh365"&&<Fresh365Console role={role}/>} {page==="Live Orders"&&<AdminLiveOrders/>}{page==="Orders"&&<AdminOrdersPage orders={orders} ordersMeta={ordersMeta} act={act} busy={busy} setOrdersPage={setOrdersPage}/>}
{page==="Live Operations"&&<WorkspacePage eyebrow="REALTIME OPERATIONS" title="Live Operations" copy="Monitor status and intervene when necessary."><OrdersTable orders={active} act={act} busy={busy}/><Pager meta={ordersMeta} onPage={setOrdersPage} busy={busy}/></WorkspacePage>}{page==="Rides"&&<WorkspacePage eyebrow="RIDE ENGINE" title="Bike taxi" copy="Ride requests, driver assignments and completions."><ServiceOrdersTable orders={rides} act={act} busy={busy} reload={reload}/><Pager meta={ordersMeta} onPage={setOrdersPage} busy={busy}/></WorkspacePage>}{page==="Parcels"&&<WorkspacePage eyebrow="PARCEL ENGINE" title="Parcel operations" copy="Pickup, transit and delivery verification."><ServiceOrdersTable orders={parcels} act={act} busy={busy} reload={reload}/><Pager meta={ordersMeta} onPage={setOrdersPage} busy={busy}/></WorkspacePage>}{page==="Catalog"&&<AdminCatalog act={act} busy={busy}/>} {page==="Combo Offers"&&<AdminComboOffers/>} {page==="Banners"&&<AdminBanners/>} {page==="Coupons"&&<AdminCouponsPage/>} {page==="Promotional Notifications"&&<PromotionalNotifications/>} {page==="Ratings & Reviews"&&<ReviewsConsole/>} {page==="Discounts & Pricing"&&<AdminDiscounts/>} {page==="Automation"&&<AdminAutomation/>} {page==="Settings"&&<AdminSettings state={state} act={act}/>} {page==="Finance"&&<AdminFinance/>} {page==="Vendors"&&<AdminVendors/>} {page==="Delivery Partners"&&<AdminPartners/>} {page==="Telecallers"&&<AdminTelecallers/>} {page==="Customers"&&<AdminCustomers/>} {page==="Support"&&<AdminSupport/>} {page==="Reports"&&<StatsPage title="Performance reports" stats={allServices.map((x)=>{const rows=orders.filter((o)=>o.service===x);return [x,`${rows.length} orders • ${money(rows.reduce((s,o)=>s+o.total,0))}`];})}/>} {tenantNav.includes(page)&&<FranchiseConsole mode={page} role={role}/>}</AdminShell>}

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
  return <AdminShell page={page} setPage={setPage} actor={state.actor} nav={telecallerNav} eyebrow="TELECALLER DESK" onLogout={()=>void logout()}>
    {page==="Orders"&&<AdminOrdersPage orders={state.orders} ordersMeta={state.pagination?.orders} act={act} busy={busy} setOrdersPage={setOrdersPage}/>}
    {page==="Live Orders"&&<AdminLiveOrders/>}
  </AdminShell>;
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
type FoodCatalogItem = { id:string; restaurantId:string; restaurantName:string; categoryKey:string; name:string; description:string; imageUrl:string|null; price:number; discountPercent:number; veg:boolean; available:boolean };
function AdminCatalog({act,busy}:{act:(x:Record<string,unknown>)=>Promise<boolean>;busy:boolean}){
  const [catalogCategories,setCatalogCategories]=useState<CatalogCategoryRow[]|null>(null);
  const [categoryArtwork,setCategoryArtwork]=useState<Record<string,unknown>>({});
  const [subcategories,setSubcategories]=useState<CatalogCategoryRow[]>([]);
  const [subcategoryService,setSubcategoryService]=useState<Service|null>(null);
  const [service,setService]=useState<Service|null>(null);const [subcategory,setSubcategory]=useState<string|null>(null);
  const foodRequest=useRef(0);
  const [products,setProducts]=useState<CatalogProduct[]|null>(null);const [foodItems,setFoodItems]=useState<FoodCatalogItem[]|null>(null);const [loading,setLoading]=useState(false);const [loadingCategories,setLoadingCategories]=useState(false);
  const [error,setError]=useState("");const [showCreate,setShowCreate]=useState(false);const [editing,setEditing]=useState<CatalogProduct|null>(null);const [ratingFilter,setRatingFilter]=useState("ALL");const [ratingSort,setRatingSort]=useState("DEFAULT");
  const [showAddCategory,setShowAddCategory]=useState(false);const [editingCategory,setEditingCategory]=useState<CatalogCategoryRow|null>(null);
  const [showAddSubcategory,setShowAddSubcategory]=useState(false);const [editingSubcategory,setEditingSubcategory]=useState<CatalogCategoryRow|null>(null);
  const loadCategories=useCallback(async()=>{try{const result=await adminApi<{categories:CatalogCategoryRow[]}>("/catalog-categories");setCatalogCategories(result.categories);setError("");}catch(e){setCatalogCategories([]);setError(e instanceof Error?e.message:"Could not load catalog categories.");}},[]);
  const loadProducts=useCallback(async(svc:Service,cat:string|null)=>{setLoading(true);setError("");try{const params=new URLSearchParams({service:svc});if(cat!==null)params.set("category",cat);const result=await adminApi<{products:CatalogProduct[]}>(`/products?${params}`);setProducts(result.products);}catch(e){setProducts([]);setError(e instanceof Error?e.message:"Could not load products.");}finally{setLoading(false);}},[]);
  const loadFoodItems=useCallback(async(cat:string|null)=>{const request=++foodRequest.current;setLoading(true);setError("");try{const params=new URLSearchParams();if(cat!==null)params.set("category",cat);const result=await adminApi<{items:FoodCatalogItem[]}>(`/food-catalog-items${params.size?`?${params}`:""}`);if(request===foodRequest.current)setFoodItems(result.items);}catch(e){if(request===foodRequest.current){setFoodItems([]);setError(e instanceof Error?e.message:"Could not load menu items for this category key.");}}finally{if(request===foodRequest.current)setLoading(false);}},[]);
  useEffect(()=>{const timer=setTimeout(()=>void loadCategories(),0);return()=>clearTimeout(timer);},[loadCategories]);
  useEffect(()=>{if(!service){const timer=setTimeout(()=>{setSubcategories([]);setSubcategoryService(null);setLoadingCategories(false);},0);return()=>clearTimeout(timer); }let cancelled=false;const start=setTimeout(()=>{setLoadingCategories(true);setSubcategoryService(null);},0);void loadCatalogSubcategories(service).then((categories)=>{if(!cancelled){setSubcategories(categories);setSubcategoryService(service);}}).catch((e)=>{if(!cancelled){setSubcategories([]);setSubcategoryService(service);setError(e instanceof Error?e.message:"Could not load subcategories.");}}).finally(()=>{if(!cancelled)setLoadingCategories(false);});return()=>{cancelled=true;clearTimeout(start);};},[service]);
  const productServices=topCatalogServices(catalogCategories??[]);
  const productService=Boolean(service&&service.toLowerCase()!=="food"&&productServices.some((item)=>item.toLowerCase()===service.toLowerCase()));const hasSubs=subcategories.length>0;const categoriesReady=Boolean(service&&subcategoryService===service);const productsReady=Boolean(service&&productService&&categoriesReady);
  useEffect(()=>{if(!service||!productsReady){const timer=setTimeout(()=>setProducts(null),0);return()=>clearTimeout(timer);}const timer=setTimeout(()=>void loadProducts(service,subcategory),0);return()=>clearTimeout(timer);},[service,subcategory,productsReady,loadProducts]);
  useEffect(()=>{if(service!=="Food"||!categoriesReady){foodRequest.current+=1;const timer=setTimeout(()=>setFoodItems(null),0);return()=>clearTimeout(timer);}const timer=setTimeout(()=>void loadFoodItems(subcategory),0);return()=>{clearTimeout(timer);foodRequest.current+=1;};},[service,subcategory,categoriesReady,loadFoodItems]);
  const selectService=useCallback((next:Service|null)=>{setService(next);setSubcategory(null);setShowCreate(false);setEditing(null);setProducts(null);setFoodItems(null);setShowAddSubcategory(false);setEditingSubcategory(null);setError("");},[]);
  useEffect(()=>{if(service||!catalogCategories?.length)return;const firstProductService=productServices[0];const firstCategory=catalogCategories[0];const next=firstProductService??(firstCategory?catalogServiceName(firstCategory):null);if(!next)return;const timer=setTimeout(()=>selectService(next),0);return()=>clearTimeout(timer);},[catalogCategories,productServices,service,selectService]);
  useEffect(()=>{if(!catalogCategories?.length)return;let cancelled=false;void Promise.all(catalogCategories.map(async(category)=>{try{const rows=await loadCatalogSubcategories(catalogServiceName(category));const artwork=rows.find((row)=>imageSource(row));return [category.key,artwork?imageSource(artwork):""] as const;}catch{return [category.key,""] as const;}})).then((entries)=>{if(!cancelled)setCategoryArtwork(Object.fromEntries(entries.filter(([,image])=>Boolean(image))));});return()=>{cancelled=true;};},[catalogCategories]);
  const refresh=()=>{if(service==="Food")void loadFoodItems(subcategory);else if(service&&productsReady)void loadProducts(service,subcategory);};
  const saveTopCategory=async()=>{await loadCategories();setShowAddCategory(false);setEditingCategory(null);};
  const deleteTopCategory=async(category:CatalogCategoryRow)=>{if(!confirm(`Delete category “${category.label}”? Remove or move its products and subcategories first.`))return;try{await adminApi(`/catalog-categories/${category.id}`,{method:"DELETE"});if(service&&category.label===service)selectService(null);await loadCategories();}catch(e){setError(e instanceof Error?e.message:"Could not delete category.");}};
  const deleteSubcategory=async(category:CatalogCategoryRow)=>{if(!confirm(`Delete menu category key “${category.key}”? Dishes using this key will become uncategorized.`))return;try{await adminApi(`/product-categories/${category.id}`,{method:"DELETE"});setSubcategories(await loadCatalogSubcategories(category.service??service??"Grocery"));if(subcategory===category.key)setSubcategory(service==="Food"?null:"");refresh();}catch(e){setError(e instanceof Error?e.message:"Could not delete subcategory.");}};
  const remove=async(id:string)=>{if(!confirm("Delete this product?"))return;try{await adminApi(`/products/${id}`,{method:"DELETE"});refresh();}catch(e){setError(e instanceof Error?e.message:"Could not delete this product");}};
  const adjustStock=async(id:string,amount:number)=>{const ok=await act({action:"stock.adjust",id,amount});if(ok)refresh();};
  const subcategoryLabel=subcategory===""?"Uncategorized":subcategories.find((item)=>item.key===subcategory)?.label??subcategory??"";
  const visibleProducts=(products??[]).filter((product)=>ratingFilter==="ALL"||(ratingFilter==="UNRATED"&&!product.ratingCount)||(ratingFilter==="LOW"&&product.ratingCount&&product.rating<3)||(ratingFilter==="HIGH"&&product.ratingCount&&product.rating>=4)).sort((a,b)=>ratingSort==="RATING_DESC"?b.rating-a.rating:ratingSort==="RATING_ASC"?a.rating-b.rating:0);
  const openProductReviews=(product:CatalogProduct)=>{const url=new URL(window.location.href);url.searchParams.set("page","Ratings & Reviews");url.searchParams.set("subjectId",product.id);window.history.pushState({},"",url);window.dispatchEvent(new PopStateEvent("popstate"));};
  const topCategories=catalogCategories??[];
  return <WorkspacePage eyebrow="CATALOG & INVENTORY" title="Product catalog" copy="Categories, subcategories, products, photos and stock are loaded from the Goocart API.">
    {error&&<p className="auth-error">{error}</p>}
    <section className="catalog-level"><div className="catalog-level-head"><span><h2>Categories</h2><small>Live categories managed in the backend</small></span><button className="primary" onClick={()=>{setShowAddCategory(!showAddCategory);setEditingCategory(null);}}>＋ Add category</button></div>
      {showAddCategory&&<CatalogCategoryForm kind="catalog" onSaved={saveTopCategory} onCancel={()=>setShowAddCategory(false)}/>}
      <div className="catalog-category-grid">{catalogCategories===null?<p className="muted-note">Loading categories…</p>:topCategories.map((category)=><div className="catalog-category-card" key={category.id}>
        <button type="button" className={service?.toLowerCase()===catalogServiceName(category).toLowerCase()?"catalog-chip active":"catalog-chip"} onClick={()=>selectService(catalogServiceName(category))}><DatabaseImage value={{...category,imageUrl:category.imageUrl||categoryArtwork[category.key]}} fallback={category.label[0]}/>{category.label}</button>
        <button className="secondary" onClick={()=>{setEditingCategory(category);setShowAddCategory(false);}}>Edit</button><button className="secondary danger-text" onClick={()=>void deleteTopCategory(category)}>Delete</button>
      </div>)}</div>
      {catalogCategories!==null&&!catalogCategories.length&&<div className="catalog-empty-state"><b>No categories are saved in the backend yet.</b><small>Add a category to create a database-backed catalog shelf.</small></div>}
      {editingCategory&&<CatalogCategoryForm kind="catalog" category={editingCategory} onSaved={saveTopCategory} onCancel={()=>setEditingCategory(null)}/>}
    </section>
    {service&&(productService||service==="Food")&&<section className="catalog-level"><div className="catalog-level-head"><span><h2>{service==="Food"?"Menu category keys":"Subcategories"}</h2><small>{service==="Food"?"Dish category keys, for example mains and starters":`Live ${service} subcategories`}</small></span><button className="secondary" onClick={()=>{setShowAddSubcategory(!showAddSubcategory);setEditingSubcategory(null);}}>＋ {service==="Food"?"Add category key":"Add subcategory"}</button></div>
      {showAddSubcategory&&<CatalogCategoryForm kind="product" service={service} onSaved={async()=>{setSubcategories(await loadCatalogSubcategories(service));setShowAddSubcategory(false);}} onCancel={()=>setShowAddSubcategory(false)}/>}
      {loadingCategories?<p className="muted-note">Loading {service==="Food"?"menu category keys":"subcategories"}…</p>:<div className="catalog-subcategory-list">{subcategories.map((category)=><div className="catalog-subcategory-item" key={category.id}><button type="button" className={subcategory===category.key?"catalog-chip active":"catalog-chip"} onClick={()=>setSubcategory(category.key)}><DatabaseImage value={category} fallback={category.label[0]}/>{service==="Food"?category.key:category.label}</button><button className="secondary" onClick={()=>setEditingSubcategory(category)}>Edit</button><button className="secondary danger-text" onClick={()=>void deleteSubcategory(category)}>Delete</button>{category.source==="product"&&<small className="muted-note">From products · saved when edited</small>}</div>)}{service==="Food"&&<button className={subcategory===null?"catalog-chip active":"catalog-chip"} onClick={()=>setSubcategory(null)}>All dishes</button>}{!subcategories.length&&<small className="muted-note">No {service} category keys are saved yet. Add keys such as mains or starters, or set a key on a dish under Vendors → Menu.</small>}{productService&&<button className={subcategory===""?"catalog-chip active":"catalog-chip"} onClick={()=>setSubcategory("")}>Uncategorized</button>}</div>}
      {editingSubcategory&&<CatalogCategoryForm kind="product" service={service} category={editingSubcategory} onSaved={async()=>{setSubcategories(await loadCatalogSubcategories(service));setEditingSubcategory(null);}} onCancel={()=>setEditingSubcategory(null)}/>}
    </section>}
    {service==="Food"&&<><p className="muted-note">Each menu category key filters dishes by the key saved on the menu item. Edit dish details under Vendors → Menu.</p><section className="catalog-level"><div className="catalog-level-head"><h2>Menu items</h2><small>{subcategory===null?"All category keys":`Category key: ${subcategory}`}</small></div>{loading||foodItems===null?<Empty title="Loading…" copy="Fetching menu items for this category key."/>:!foodItems.length?<Empty title="No menu items here" copy={subcategory===null?"No menu items were found.":`No menu items use the “${subcategory}” category key.`}/>:<div className="inventory-list">{foodItems.map((item)=><article key={item.id}><DatabaseImage value={item} className="vendor-thumb" fallback={item.name[0]}/><span><small>{item.restaurantName} · {item.categoryKey||"Uncategorized"}{item.veg?" · Vegetarian":""}</small><h3>{item.name}</h3><p>{money(item.price)}{item.discountPercent?` · ${item.discountPercent}% off`:""}</p></span><b>{item.available?"Available":"Unavailable"}</b></article>)}</div>}</section></>}
    {service&&productService&&productsReady&&<>
      <section className="catalog-level"><div className="catalog-level-head"><span><h2>Products</h2><small>{service}{subcategory===null?" · all products":` · ${subcategoryLabel||"Uncategorized"}`}</small></span><div className="row-actions"><label>Rating<select value={ratingFilter} onChange={(e)=>setRatingFilter(e.target.value)}><option value="ALL">All ratings</option><option value="UNRATED">No ratings yet</option><option value="LOW">Low rated (&lt; 3)</option><option value="HIGH">Top rated (4+)</option></select></label><label>Sort<select value={ratingSort} onChange={(e)=>setRatingSort(e.target.value)}><option value="DEFAULT">Default</option><option value="RATING_DESC">Highest rated</option><option value="RATING_ASC">Lowest rated</option></select></label></div></div></section>
      <div className="row-actions" style={{marginBottom:12,gap:8,display:"flex",flexWrap:"wrap"}}><PrimaryActionButton label={showCreate?"Cancel":"+ Add Product"} onClick={()=>{setShowCreate(!showCreate);setEditing(null);}}/></div>
      {showCreate&&<CreateProductForm defaults={{service,category:hasSubs?(subcategory??""):""}} services={productServices} categories={subcategories} onCreated={()=>{setShowCreate(false);refresh();}} onCancel={()=>setShowCreate(false)}/>}
      {editing&&<EditProductForm product={editing} categories={subcategories} onSaved={()=>{setEditing(null);refresh();}} onCancel={()=>setEditing(null)}/>}
      {loading||products===null?<Empty title="Loading…" copy="Fetching products for this shelf."/>:!visibleProducts.length?<Empty title="No products here" copy={products.length?"No products match the rating filter.":"Add a product for this category, or choose another subcategory."}/>:<div className="inventory-list">{visibleProducts.map((p)=><article key={p.id}>
        <DatabaseImage value={p} className="vendor-thumb" fallback={p.name[0]}/><span><small>{p.service} • {p.vendorName||"Goocart"}{p.prescriptionRequired?" • Rx Only":""}{p.category?` • ${p.category}`:""}</small><h3>{p.name}</h3><p>{money(p.price)}{p.mrp?<s> {money(p.mrp)}</s>:null}{p.unit?` • ${p.unit}`:""} • {p.ratingCount?`★ ${p.rating.toFixed(1)} (${p.ratingCount} approved reviews)`:`No ratings yet`}</p></span><b className={p.ratingCount&&p.rating<3?"low-stock":""}>{p.ratingCount&&p.rating<3?"Low rating · ":""}{p.stock} stock</b><div className="qty"><button disabled={busy||loading} onClick={()=>void adjustStock(p.id,-1)}>−</button><button disabled={busy||loading} onClick={()=>void adjustStock(p.id,5)}>+5</button></div><div className="row-actions"><button className="secondary" onClick={()=>openProductReviews(p)}>View reviews</button><button className="secondary" onClick={()=>{setEditing(p);setShowCreate(false);}}>Edit</button><button className="secondary danger-text" onClick={()=>void remove(p.id)}>Delete</button></div>
      </article>)}</div>}
    </>}
    {!service&&<Empty title="Choose a category" copy="Select a live catalog category above. Manage Food menus from the Vendors section."/>}
  </WorkspacePage>;
}

function topCatalogServices(categories:CatalogCategoryRow[]):Service[]{return categories.map(catalogServiceName).filter((service,index,all)=>service.toLowerCase()!=="food"&&all.findIndex((value)=>value.toLowerCase()===service.toLowerCase())===index);}

function CatalogCategoryForm({kind,service,category,onSaved,onCancel}:{kind:"catalog"|"product";service?:Service;category?:CatalogCategoryRow;onSaved:()=>void|Promise<void>;onCancel:()=>void}){
  const [name,setName]=useState(category?.label??"");const [key,setKey]=useState(category?.key??"");const [imageUrl,setImageUrl]=useState(category?imageSource(category):"");const [busy,setBusy]=useState(false);const [error,setError]=useState("");
  const submit=async(e:React.FormEvent)=>{e.preventDefault();setBusy(true);setError("");try{const path=kind==="catalog"?"/catalog-categories":"/product-categories";const body={label:service==="Food"?key:name,key:key||name.toLowerCase().trim().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,""),imageUrl:imageUrl||null,sortOrder:category?.sortOrder??0,...(kind==="product"?{service}: {})};await adminApi(category?`${path}/${category.id}`:path,{method:category?"PATCH":"POST",body:JSON.stringify(body)});await onSaved();}catch(e){setError(e instanceof Error?e.message:"Could not save category.");}finally{setBusy(false);}};
  return <form className="auth-form inline-form catalog-category-form" onSubmit={(e)=>void submit(e)}><h3>{category?"Edit":"Add"} {kind==="catalog"?"catalog category":service==="Food"?"menu category key":"sub-category"}</h3><ImageUploadField label="Category image (optional)" value={imageUrl} onChange={setImageUrl}/>{service!=="Food"&&<label>Display name<input required minLength={2} value={name} onChange={(e)=>{setName(e.target.value);if(!category||key===slugKey(name))setKey(slugKey(e.target.value));}}/></label>}<label>{service==="Food"?"Menu category key":"Category key"}<input required value={key} placeholder={service==="Food"?"e.g. mains, starters":""} onChange={(e)=>{const nextKey=e.target.value.toLowerCase();setKey(nextKey);if(service==="Food")setName(nextKey);}}/></label>{error&&<p className="auth-error">{error}</p>}<div className="row-actions"><button className="primary" disabled={busy}>{busy?"Saving…":category?"Save category":"Create category"}</button><button type="button" className="secondary" onClick={onCancel}>Cancel</button></div></form>;
}
function slugKey(value:string){return value.toLowerCase().trim().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");}

function quantityGrams(value:string){const match=value.toLowerCase().match(/(\d+(?:\.\d+)?)\s*(kg|kgs|g|gm|gms|gram|grams)\b/);if(!match)return null;return Number(match[1])*(match[2].startsWith("kg")?1000:1);}
function ProductOptionsEditor({value,onChange,basePrice,baseUnit}:{value:{key:string;name:string;unit:string;price:string}[];onChange:(value:{key:string;name:string;unit:string;price:string}[])=>void;basePrice:number;baseUnit:string}){
  const derive=(unit:string)=>{const base=quantityGrams(baseUnit),quantity=quantityGrams(unit);return base&&quantity&&basePrice>0?(basePrice*quantity/base).toFixed(2):"";};
  return <fieldset className="target-picker"><legend>Pack size prices</legend><p>Base price: ₹{basePrice || "—"} per {baseUnit || "unit"}. Each pack has its own customer price; matching weights are calculated proportionally. For example, ₹60/kg becomes ₹30 for 500g. Banner combos use the price of each selected pack.</p>{value.map((variant,index)=><div key={variant.key} className="row-actions" style={{display:"flex",gap:8,alignItems:"end"}}><label>Option name<input required value={variant.name} placeholder="Half kilo" onChange={(e)=>onChange(value.map((row,i)=>i===index?{...row,name:e.target.value}:row))}/></label><label>Quantity<input value={variant.unit} placeholder="500 g" onChange={(e)=>onChange(value.map((row,i)=>i===index?{...row,unit:e.target.value,price:row.price||derive(e.target.value)}:row))}/></label><label>Price (₹)<input required type="number" min="0" step="0.01" value={variant.price} onChange={(e)=>onChange(value.map((row,i)=>i===index?{...row,price:e.target.value}:row))}/></label><button type="button" className="secondary danger-text" onClick={()=>onChange(value.filter((_,i)=>i!==index))}>Remove</button></div>)}<button type="button" className="secondary" onClick={()=>onChange([...value,{key:`option-${Date.now()}`,name:"",unit:"",price:""}])}>＋ Add quantity option</button></fieldset>;
}

function CreateProductForm({defaults,services,categories,onCreated,onCancel}:{defaults?:{service:Service;category:string};services:Service[];categories:CatalogCategoryRow[];onCreated:()=>void;onCancel?:()=>void}){
  const [form,setForm]=useState({
    service:defaults?.service??"Grocery",
    name:"",description:"",imageUrl:"",price:"",stock:"0",mrp:"",unit:"",
    variants:[] as {key:string;name:string;unit:string;price:string}[],
    category:defaults?.category??"",
    prescriptionRequired:false,
  });
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const tenantScope=useTenantBranchChoice();
  const [subs,setSubs]=useState<CatalogCategoryRow[]>(categories);const [subcategoryError,setSubcategoryError]=useState("");
  useEffect(()=>{let cancelled=false;void adminApi<{categories:CatalogCategoryRow[]}>(`/product-categories?service=${encodeURIComponent(form.service)}`).then((result)=>{if(!cancelled){setSubs(result.categories);setSubcategoryError("");}}).catch((error)=>{if(!cancelled){setSubs([]);setSubcategoryError(error instanceof Error?error.message:"Could not load subcategories from the backend.");}});return()=>{cancelled=true;};},[form.service]);
  const submit=async(e:React.FormEvent)=>{e.preventDefault();setBusy(true);setError("");
    try{
      if(!tenantScope.ready)throw new Error(tenantScope.error||"Choose an active franchise branch before creating this product.");
      await adminApi("/products",{method:"POST",body:JSON.stringify({service:form.service,name:form.name,description:form.description,imageUrl:form.imageUrl,basePrice:Number(form.price),stock:Number(form.stock),mrp:form.mrp?Number(form.mrp):null,unit:form.unit||undefined,variants:form.variants.map((v)=>({...v,price:Number(v.price)})),category:form.category||undefined,prescriptionRequired:form.prescriptionRequired,...tenantScope.body})});
      onCreated();
    }catch(e){setError(e instanceof Error?e.message:"Could not create this product");}finally{setBusy(false);}
  };
  return <form className="auth-form inline-form" onSubmit={(e)=>void submit(e)}>
    <label>Category
      <select value={form.service} onChange={(e)=>{const next=e.target.value as Service;setForm({...form,service:next,category:""});}}>
        {services.map((s)=><option key={s} value={s}>{s}</option>)}
      </select>
    </label>
    {subcategoryError&&<p className="auth-error">Subcategories unavailable: {subcategoryError}</p>}
    {subs.length>0&&<label>Subcategory
      <select value={form.category} onChange={(e)=>setForm({...form,category:e.target.value})}>
        <option value="">Uncategorized</option>
        {subs.map((item)=><option key={item.id} value={item.key}>{item.label}</option>)}
      </select>
    </label>}
    {tenantScope.field}
    <ImageUploadField label="Product photo" value={form.imageUrl} onChange={(imageUrl)=>setForm({...form,imageUrl})}/>
    <label>Product name<input required value={form.name} onChange={(e)=>setForm({...form,name:e.target.value})}/></label>
    <label>Description (optional)<input value={form.description} onChange={(e)=>setForm({...form,description:e.target.value})}/></label>
    <label>{form.service==="Vegetables"?"Base price (₹)":"Price (₹)"}<input required type="number" min="1" step="0.01" value={form.price} onChange={(e)=>setForm({...form,price:e.target.value})}/></label>
    <label>MRP (₹, optional)<input type="number" min="0" value={form.mrp} onChange={(e)=>setForm({...form,mrp:e.target.value})}/></label>
    <label>Unit / pack size (optional)<input value={form.unit} onChange={(e)=>setForm({...form,unit:e.target.value})}/></label>
    {form.service==="Vegetables"&&<ProductOptionsEditor basePrice={Number(form.price)} baseUnit={form.unit} value={form.variants} onChange={(variants)=>setForm({...form,variants})}/>}
    <label>Stock<input type="number" min="0" value={form.stock} onChange={(e)=>setForm({...form,stock:e.target.value})}/></label>
    {form.service==="Medicine"&&<label className="checkbox-label"><input type="checkbox" checked={form.prescriptionRequired} onChange={(e)=>setForm({...form,prescriptionRequired:e.target.checked})}/>Prescription required (Rx)</label>}
    {error&&<p className="auth-error">{error}</p>}
    <div className="row-actions" style={{display:"flex",gap:8}}>
      <button className="primary" disabled={busy}>{busy?"Creating…":"Create product"}</button>
      {onCancel&&<button type="button" className="secondary" onClick={onCancel}>Cancel</button>}
    </div>
  </form>;
}

function EditProductForm({product,categories,onSaved,onCancel}:{product:CatalogProduct;categories:CatalogCategoryRow[];onSaved:()=>void;onCancel:()=>void}){
  const [form,setForm]=useState({
    name:product.name,
    description:product.description??"",
    imageUrl:product.imageUrl??"",
    price:String(product.price),
    stock:String(product.stock),
    mrp:product.mrp!=null?String(product.mrp):"",
    unit:product.unit??"",
    variants:(product.variants??[]).map((v)=>({key:v.key,name:v.name,unit:v.unit??"",price:String(v.price)})),
    category:product.category??"",
    prescriptionRequired:Boolean(product.prescriptionRequired),
  });
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const tenantScope=useTenantBranchChoice(product.tenantId??"",product.branchId??"");
  const subs=categories;
  const save=async(e:React.FormEvent)=>{e.preventDefault();setBusy(true);setError("");
    try{
      if(!tenantScope.ready)throw new Error(tenantScope.error||"Choose an active franchise branch before saving this product.");
      await adminApi(`/products/${product.id}`,{method:"PATCH",body:JSON.stringify({
        name:form.name,
        description:form.description,
        imageUrl:form.imageUrl||null,
        basePrice:Number(form.price),
        stock:Number(form.stock),
        mrp:form.mrp?Number(form.mrp):null,
        unit:form.unit,
        variants:form.variants.map((v)=>({...v,price:Number(v.price)})),
        category:form.category,
        prescriptionRequired:form.prescriptionRequired,
        ...tenantScope.body,
      })});
      onSaved();
    }catch(e){setError(e instanceof Error?e.message:"Could not update this product");}finally{setBusy(false);}
  };
  return <form className="auth-form inline-form" onSubmit={(e)=>void save(e)}>
    <p><b>Edit · {product.service}</b></p>
    {subs.length>0&&<label>Subcategory
      <select value={form.category} onChange={(e)=>setForm({...form,category:e.target.value})}>
        <option value="">Uncategorized</option>
        {subs.map((item)=><option key={item.id} value={item.key}>{item.label}</option>)}
      </select>
    </label>}
    {tenantScope.field}
    <ImageUploadField label="Product photo" value={form.imageUrl} onChange={(imageUrl)=>setForm({...form,imageUrl})}/>
    <label>Product name<input required value={form.name} onChange={(e)=>setForm({...form,name:e.target.value})}/></label>
    <label>Description (optional)<input value={form.description} onChange={(e)=>setForm({...form,description:e.target.value})}/></label>
    <label>{product.service==="Vegetables"?"Base price (₹)":"Price (₹)"}<input required type="number" min="1" step="0.01" value={form.price} onChange={(e)=>setForm({...form,price:e.target.value})}/></label>
    <label>MRP (₹, optional)<input type="number" min="0" value={form.mrp} onChange={(e)=>setForm({...form,mrp:e.target.value})}/></label>
    <label>Unit / pack size (optional)<input value={form.unit} onChange={(e)=>setForm({...form,unit:e.target.value})}/></label>
    {product.service==="Vegetables"&&<ProductOptionsEditor basePrice={Number(form.price)} baseUnit={form.unit} value={form.variants} onChange={(variants)=>setForm({...form,variants})}/>}
    <label>Stock<input type="number" min="0" value={form.stock} onChange={(e)=>setForm({...form,stock:e.target.value})}/></label>
    {product.service==="Medicine"&&<label className="checkbox-label"><input type="checkbox" checked={form.prescriptionRequired} onChange={(e)=>setForm({...form,prescriptionRequired:e.target.checked})}/>Prescription required (Rx)</label>}
    {error&&<p className="auth-error">{error}</p>}
    <div className="row-actions" style={{display:"flex",gap:8}}>
      <button className="primary" disabled={busy}>{busy?"Saving…":"Save changes"}</button>
      <button type="button" className="secondary" onClick={onCancel}>Cancel</button>
    </div>
  </form>;
}
function AdminSettings({state,act}:{state:Snapshot;act:(x:Record<string,unknown>)=>Promise<boolean>}){
  const [location,setLocation]=useState<{name:string;address:string;latitude:number;longitude:number}|null>(null);
  const [address,setAddress]=useState("");const [latitude,setLatitude]=useState("");const [longitude,setLongitude]=useState("");
  const [busy,setBusy]=useState(false);const [error,setError]=useState("");const [saved,setSaved]=useState("");const [geoBusy,setGeoBusy]=useState(false);
  const load=useCallback(async()=>{try{const result=await adminApi<{location:{name:string;address:string;latitude:number;longitude:number}|null}>("/store-location");setLocation(result.location);setAddress(result.location?.address??"");setLatitude(result.location?String(result.location.latitude):"");setLongitude(result.location?String(result.location.longitude):"");setError("");}catch(e){setError(e instanceof Error?e.message:"Could not load store location.");}},[]);
  useEffect(()=>{const timer=setTimeout(()=>void load(),0);return()=>clearTimeout(timer);},[load]);
  const useDeviceLocation=()=>{if(!navigator.geolocation){setError("This browser does not support device location.");return;}setGeoBusy(true);setError("");navigator.geolocation.getCurrentPosition((position)=>{setLatitude(position.coords.latitude.toFixed(6));setLongitude(position.coords.longitude.toFixed(6));setGeoBusy(false);},(e)=>{setError(e.message||"Could not read device location. Check browser location permission.");setGeoBusy(false);},{enableHighAccuracy:true,timeout:15000,maximumAge:0});};
  const saveLocation=async(e:React.FormEvent)=>{e.preventDefault();setBusy(true);setError("");setSaved("");try{const result=await adminApi<{location:{name:string;address:string;latitude:number;longitude:number}}>("/store-location",{method:"PATCH",body:JSON.stringify({address,latitude:Number(latitude),longitude:Number(longitude)})});setLocation(result.location);setAddress(result.location.address);setLatitude(String(result.location.latitude));setLongitude(String(result.location.longitude));setSaved("Store pickup point saved. New customer orders will use this pin.");}catch(e){setError(e instanceof Error?e.message:"Could not save the store location.");}finally{setBusy(false);}};
  return <WorkspacePage eyebrow="SERVICE AREA" title="Store settings" copy="Manage live service availability and the Goocart store pickup point.">
    <section className="store-location-card"><header><b>Goocart store pickup point</b><small>Customers and delivery partners use this saved location as the store origin.</small></header><form onSubmit={(e)=>void saveLocation(e)}>
      <label>Store address<input value={address} required maxLength={200} onChange={(e)=>setAddress(e.target.value)} placeholder="Office / store address"/></label>
      <label>Latitude<input type="number" step="any" required value={latitude} onChange={(e)=>setLatitude(e.target.value)} placeholder="e.g. 17.119959"/></label>
      <label>Longitude<input type="number" step="any" required value={longitude} onChange={(e)=>setLongitude(e.target.value)} placeholder="e.g. 81.288792"/></label>
      <button type="button" className="secondary" disabled={geoBusy} onClick={useDeviceLocation}>{geoBusy?"Reading location…":"Use this device location"}</button>
      <button className="primary" disabled={busy||!latitude||!longitude}>{busy?"Saving…":"Save store location"}</button>
    </form>{error&&<p className="auth-error">{error}</p>}{saved&&<p className="success-note">{saved}</p>}{location&&<small className="muted-note">Saved pin: {location.latitude.toFixed(6)}, {location.longitude.toFixed(6)}</small>}{!location&&!error&&<small className="muted-note">No store pin saved yet. Enter coordinates or use the device location, then save.</small>}</section>
    <div className="setting-list">{state.services.map((s)=><article key={s.service}><i>{s.service[0]}</i><span><b>{s.service}</b><small>{s.enabled?"Available to customers":"Temporarily unavailable"}</small></span><button className={s.enabled?"toggle on":"toggle"} onClick={()=>void act({action:"service.toggle",service:s.service,enabled:!s.enabled})}><i/></button></article>)}</div>
  </WorkspacePage>;
}

type AdminAutomationSettings = {
  featureFlags:Record<string,boolean>;
  dispatch:{ offerTimeoutSeconds:number; initialRadiusKm:number; maxRadiusKm:number; radiusStepKm:number; maxOfferAttempts:number; averageCitySpeedKmph:number; targetArrivalBufferMinutes:number; maxConcurrentFoodOrders:number; weights:Record<string,number> };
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
        <label>Food orders per partner<input type="number" min="1" max="20" value={form.dispatch.maxConcurrentFoodOrders} onChange={(e)=>setDispatch("maxConcurrentFoodOrders",Number(e.target.value))}/></label>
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

type AdminRestaurant = { id:string; name:string; imageUrl:string|null; area:string; address:string; businessType:string|null; gst?:string|null; pan?:string|null; bankDetails?:{accountNumber?:string; ifsc?:string; accountHolderName?:string}|null; cuisines?:string[]; deliveryTimeMin?:number|null; deliveryTimeMax?:number|null; priceForOne?:number|null; priceForTwo?:number|null; vegOnly?:boolean; openingTime?:string|null; closingTime?:string|null; serviceRadiusKm?:number; latitude:number; longitude:number; isOpen:boolean; status:string; rating:number; ratingCount:number; commissionPercent:number|null; effectiveCommissionPercent:number; settlementFrequency:"PER_ORDER"|"DAILY"|"WEEKLY"; totalOrders:number; totalOrderValue:number; commissionPayout:number; manualOrderAcceptance:boolean; autoAcceptanceMode:"MANUAL"|"AUTOMATIC"|"SMART_AUTOMATIC"; temporaryBusyMode:boolean; maxSimultaneousOrders:number; averagePreparationMinutes:number; maximumQueue:number; owner:{id:string;name:string;email:string;phone:string|null;username:string|null}|null; offers:{id:string;title:string;description:string|null}[] };
type AdminVendorUser = { id:string; name:string; email:string; username?:string|null; role:string; status:string };
type AdminVendorTeamMember = { id:string; name:string; email:string; phone:string|null; role:string; status:string; staffTitle:string|null; isPrimaryOwner:boolean; permissions:string[] };
async function adminApi<T>(path:string,init?:RequestInit):Promise<T>{return requestJson<T>(`/api/v1/admin${adminScopedPath(path)}`,{...init,headers:adminScopeHeaders(init?.headers)});}

async function loadCatalogSubcategories(service:Service):Promise<CatalogCategoryRow[]>{
  const saved=await adminApi<{categories:CatalogCategoryRow[]}>(`/product-categories?service=${encodeURIComponent(service)}`);
  if(service!=="Food")return saved.categories;
  const response=await fetch("/api/v1/customer/services/food/categories",{cache:"no-store"});
  const payload=await response.json() as {success:boolean;data?:{categories:{key:string;label:string;imageUrl?:unknown}[]};error?:{message?:string}};
  if(!response.ok||!payload.success||!payload.data)throw new Error(payload.error?.message||"Could not load restaurant cuisines.");
  const categories=new Map<string,CatalogCategoryRow>(payload.data.categories.map((category,index)=>[category.key,{id:`restaurant-cuisine-${category.key}`,service:"Food",key:category.key,label:category.label,imageUrl:category.imageUrl??null,sortOrder:index,source:"restaurant-cuisine"}]));
  for(const category of saved.categories){const cuisine=categories.get(category.key);categories.set(category.key,{...cuisine,...category,imageUrl:category.imageUrl||cuisine?.imageUrl||null,source:undefined});}
  return [...categories.values()].sort((a,b)=>a.sortOrder-b.sortOrder||a.label.localeCompare(b.label));
}

type TenantBranchChoice={_id:string;name:string;status:string};
type TenantChoice={tenantId:string;name:string};
function useTenantBranchChoice(initialTenantId="",initialBranchId=""){
  const [tenants,setTenants]=useState<TenantChoice[]>([]);const [branches,setBranches]=useState<TenantBranchChoice[]>([]);const [tenantId,setTenantId]=useState("");const [branchId,setBranchId]=useState("");const [loaded,setLoaded]=useState(false);const [error,setError]=useState("");
  useEffect(()=>{let cancelled=false;void fetch("/api/v1/tenants",{headers:{"content-type":"application/json"}}).then(async(res)=>{const payload=await res.json() as {success:boolean;data?:{tenants:TenantChoice[]};error?:{message?:string}};if(!res.ok||!payload.success)throw new Error(payload.error?.message||"Could not load franchise branches.");if(cancelled)return;const rows=payload.data?.tenants??[];setTenants(rows);const selected=initialTenantId&&rows.some((x)=>x.tenantId===initialTenantId)?initialTenantId:rows.length===1?rows[0].tenantId:"";setTenantId(selected);if(selected&&initialBranchId)setBranchId(initialBranchId);setLoaded(true);}).catch((e)=>{if(!cancelled){setError(e instanceof Error?e.message:"Could not load franchise branches.");setLoaded(true);}});return()=>{cancelled=true;};},[initialTenantId,initialBranchId]);
  useEffect(()=>{let cancelled=false;const reset=setTimeout(()=>{setError("");if(!tenantId){setBranches([]);setBranchId("");}else setBranchId("");},0);if(!tenantId)return()=>{cancelled=true;clearTimeout(reset);};void fetch(`/api/v1/tenants/${encodeURIComponent(tenantId)}`,{headers:{"content-type":"application/json"}}).then(async(res)=>{const payload=await res.json() as {success:boolean;data?:{branches:TenantBranchChoice[]};error?:{message?:string}};if(!res.ok||!payload.success)throw new Error(payload.error?.message||"Could not load active branches.");if(!cancelled)setBranches((payload.data?.branches??[]).filter((x)=>x.status==="ACTIVE"));}).catch((e)=>{if(!cancelled)setError(e instanceof Error?e.message:"Could not load active branches.");});return()=>{cancelled=true;clearTimeout(reset);};},[tenantId]);
  const body=tenants.length&&tenantId&&branchId?{tenantId,branchId}:{};
  const field=loaded&&tenants.length>0?<div className="tenant-scope-fields"><label>Franchise<select required value={tenantId} onChange={(e)=>{setTenantId(e.target.value);setBranchId("");}}><option value="">Choose a franchise</option>{tenants.map((x)=><option key={x.tenantId} value={x.tenantId}>{x.name}</option>)}</select></label>{tenantId&&<label>Branch<select required value={branchId} onChange={(e)=>setBranchId(e.target.value)}><option value="">Choose an active branch</option>{branches.map((x)=><option key={x._id} value={x._id}>{x.name}</option>)}</select></label>}<small>{error||"Select the franchise and active branch that owns this record."}</small></div>:null;
  return {body,field,ready:loaded&&!error&&(!tenants.length||Boolean(tenantId&&branchId)),error};
}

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
  const [query,setQuery]=useState("");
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
    {restaurants&&<Kpis items={[[String(restaurants.length),"Vendor locations","Registered"],[String(vendors.length),"Vendor accounts","Owners and staff"],[String(restaurants.filter((r)=>r.isOpen).length),"Open now","Accepting orders"],[money(restaurants.reduce((sum,r)=>sum+r.totalOrderValue,0)),"Order value","Across listed vendors"]]}/>}
    <FlowSteps steps={[
      ["1","Create vendor","Add restaurant details, a photo and the owner login credentials."],
      ["2","Set automation","Choose manual, auto, or smart auto-accept with kitchen capacity."],
      ["3","Add menu & offers","Create live dishes with photos and prices, and percentage offers."],
      ["4","Manage team","Add managers or staff and give only the permissions they need."],
    ]}/>
    <PrimaryActionButton label={showCreate?"Cancel":"+ Create Vendor"} onClick={()=>setShowCreate(!showCreate)}/>
    {showCreate&&<CreateVendorForm onCreated={(record)=>{setShowCreate(false);setCreated(record);void load();}}/>}
    {created&&<AccountCreatedNotice title="Vendor created — credentials" onDismiss={()=>setCreated(null)} action={{label:"+ Add menu",onClick:()=>setMenuFor(created.menuRestaurant)}} details={[["Business",created.name],["Vendor ID",created.vendorId],["Address",[created.address,created.area].filter(Boolean).join(", ")],["Business type",created.businessType],["Owner",created.ownerName],["Login",created.username?`@${created.username} • ${created.email}`:created.email],["Phone",created.phone],["Temporary password",created.password]]}/>}
    {restaurants!==null&&restaurants.length>0&&<label className="directory-search">Search vendors<input type="search" value={query} onChange={(e)=>setQuery(e.target.value)} placeholder="Name, address, owner or email"/></label>}
    {restaurants===null?<Empty title="Loading…" copy="Fetching restaurants and vendor accounts."/>:!restaurants.length?<Empty title="No restaurants yet" copy="Create one above, or seed the catalog to see restaurants here."/>:
    <div className="directory">{restaurants.filter((r)=>`${r.name} ${r.id} ${r.address} ${r.area} ${r.owner?.name??""} ${r.owner?.email??""}`.toLowerCase().includes(query.trim().toLowerCase())).map((r)=><article key={r.id} className="vendor-row">
      <div className="vendor-row-head">
        <DatabaseImage value={r} className="vendor-thumb" fallback={r.name[0]}/>
        <span><b>{r.name}</b><small>Vendor ID {r.id}{r.businessType?` • ${r.businessType}`:""} • {r.address}{r.area?` • ${r.area}`:""} • {r.isOpen?"Open":"Closed"} • {r.status} • {label(r.autoAcceptanceMode)}{r.temporaryBusyMode?" • Busy mode":""}{r.owner?` • Owner: ${r.owner.name} (${r.owner.email}${r.owner.phone?` • ${r.owner.phone}`:""})`:" • Unassigned"}</small></span>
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
  const tenantScope=useTenantBranchChoice();
  const [form,setForm]=useState({name:"",imageUrl:"",area:"",address:"",latitude:"",longitude:"",businessType:"",commissionPercent:"",settlementFrequency:"WEEKLY" as "PER_ORDER"|"DAILY"|"WEEKLY",ownerName:"",ownerUsername:"",ownerEmail:"",ownerPhone:"",initialPassword:"",manualOrderAcceptance:true});
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const submit=async(e:React.FormEvent)=>{e.preventDefault();setBusy(true);setError("");
    try{
      if(Boolean(form.latitude)!==Boolean(form.longitude))throw new Error("Enter both latitude and longitude, or leave both blank to geocode the address.");
      if(!tenantScope.ready)throw new Error(tenantScope.error||"Choose an active franchise branch before creating this vendor.");
      const res=await adminApi<{restaurant:Pick<AdminRestaurant,"id"|"name">}>("/restaurants",{method:"POST",body:JSON.stringify({name:form.name,imageUrl:form.imageUrl||null,area:form.area,address:form.address,...(form.latitude&&form.longitude?{latitude:Number(form.latitude),longitude:Number(form.longitude)}:{}),businessType:form.businessType||null,commissionPercent:form.commissionPercent===""?null:Number(form.commissionPercent),settlementFrequency:form.settlementFrequency,ownerName:form.ownerName,ownerUsername:form.ownerUsername||undefined,ownerEmail:form.ownerEmail,ownerPhone:form.ownerPhone||undefined,initialPassword:form.initialPassword,manualOrderAcceptance:form.manualOrderAcceptance,...(tenantScope.body??{})})});
      const record={name:form.name,vendorId:res.restaurant.id,address:form.address,area:form.area,businessType:form.businessType,ownerName:form.ownerName,username:form.ownerUsername,email:form.ownerEmail,phone:form.ownerPhone,password:form.initialPassword,menuRestaurant:res.restaurant};
      onCreated(record);
    }catch(e){setError(e instanceof Error?e.message:"Could not create vendor");}finally{setBusy(false);}
  };
  return <form className="auth-form inline-form" onSubmit={(e)=>void submit(e)}>
    {tenantScope.field}
    <ImageUploadField label="Shop / restaurant photo" value={form.imageUrl} onChange={(imageUrl)=>setForm({...form,imageUrl})}/>
    <label>Business (shop / restaurant) name<input required value={form.name} onChange={(e)=>setForm({...form,name:e.target.value})}/></label>
    <label>Address<input required value={form.address} onChange={(e)=>setForm({...form,address:e.target.value})}/></label>
    <label>Area<input required value={form.area} onChange={(e)=>setForm({...form,area:e.target.value})}/></label>
    <CoordinateFields latitude={form.latitude} longitude={form.longitude} onChange={(latitude,longitude)=>setForm({...form,latitude,longitude})} copy="Set the vendor's pickup pin. If left blank, the backend geocodes the address and area."/>
    <label>Business type<input value={form.businessType} onChange={(e)=>setForm({...form,businessType:e.target.value})}/></label>
    <label>Commission rate (%)<input type="number" min="0" max="100" step="0.1" placeholder="Platform default" value={form.commissionPercent} onChange={(e)=>setForm({...form,commissionPercent:e.target.value})}/></label>
    <label>Settlement frequency<select value={form.settlementFrequency} onChange={(e)=>setForm({...form,settlementFrequency:e.target.value as typeof form.settlementFrequency})}><option value="PER_ORDER">Per order</option><option value="DAILY">Daily</option><option value="WEEKLY">Weekly</option></select></label>
    <label>Owner full name<input required value={form.ownerName} onChange={(e)=>setForm({...form,ownerName:e.target.value})}/></label>
    <label>Owner username (optional)<input value={form.ownerUsername} onChange={(e)=>setForm({...form,ownerUsername:e.target.value.toLowerCase()})}/></label>
    <label>Owner email<input required type="email" value={form.ownerEmail} onChange={(e)=>setForm({...form,ownerEmail:e.target.value})}/></label>
    <label>Owner phone<input value={form.ownerPhone} onChange={(e)=>setForm({...form,ownerPhone:e.target.value})}/></label>
    <PasswordField label="Temporary password" value={form.initialPassword} onChange={(value)=>setForm({...form,initialPassword:value})}/>
    <label className="checkbox-label"><input type="checkbox" checked={form.manualOrderAcceptance} onChange={(e)=>setForm({...form,manualOrderAcceptance:e.target.checked})}/>Require vendor order acceptance</label>
    <p className="muted-note">The vendor ID and map location are generated automatically from the address. A welcome email with the username, email and temporary password is sent to the owner on creation.</p>
    {error&&<p className="auth-error">{error}</p>}
    <button className="primary" disabled={busy}>{busy?"Creating…":"Create vendor"}</button>
  </form>;
}

function EditVendorForm({restaurant,onSaved}:{restaurant:AdminRestaurant;onSaved:()=>void}){
  const bank=restaurant.bankDetails??{};
  const [form,setForm]=useState({name:restaurant.name,imageUrl:restaurant.imageUrl||"",area:restaurant.area,address:restaurant.address||"",latitude:String(restaurant.latitude??""),longitude:String(restaurant.longitude??""),businessType:restaurant.businessType??"",gst:restaurant.gst??"",pan:restaurant.pan??"",bankAccountNumber:bank.accountNumber??"",bankIfsc:bank.ifsc??"",bankAccountHolderName:bank.accountHolderName??"",cuisines:(restaurant.cuisines??[]).join(", "),deliveryTimeMin:restaurant.deliveryTimeMin==null?"":String(restaurant.deliveryTimeMin),deliveryTimeMax:restaurant.deliveryTimeMax==null?"":String(restaurant.deliveryTimeMax),priceForOne:restaurant.priceForOne==null?"":String(restaurant.priceForOne),priceForTwo:restaurant.priceForTwo==null?"":String(restaurant.priceForTwo),vegOnly:Boolean(restaurant.vegOnly),openingTime:restaurant.openingTime??"",closingTime:restaurant.closingTime??"",serviceRadiusKm:String(restaurant.serviceRadiusKm??8),isOpen:restaurant.isOpen,commissionPercent:restaurant.commissionPercent===null?"":String(restaurant.commissionPercent),settlementFrequency:restaurant.settlementFrequency||"WEEKLY"});
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const save=async(e:React.FormEvent)=>{e.preventDefault();setBusy(true);setError("");
    try{
      const coordinatesChanged=form.latitude!==String(restaurant.latitude??"")||form.longitude!==String(restaurant.longitude??"");
      if(coordinatesChanged&&(!form.latitude||!form.longitude))throw new Error("Enter both coordinates to move this vendor pin.");
      const deliveryMin=form.deliveryTimeMin===""?null:Number(form.deliveryTimeMin);
      const deliveryMax=form.deliveryTimeMax===""?null:Number(form.deliveryTimeMax);
      if(deliveryMin!==null&&deliveryMax!==null&&deliveryMin>deliveryMax)throw new Error("Minimum delivery time cannot exceed maximum delivery time.");
      await adminApi(`/restaurants/${restaurant.id}`,{method:"PATCH",body:JSON.stringify({name:form.name,imageUrl:form.imageUrl||null,area:form.area,address:form.address,businessType:form.businessType||null,gst:form.gst||null,pan:form.pan||null,bankDetails:(form.bankAccountNumber||form.bankIfsc||form.bankAccountHolderName)?{accountNumber:form.bankAccountNumber,ifsc:form.bankIfsc,accountHolderName:form.bankAccountHolderName}:null,cuisines:form.cuisines.split(",").map((value)=>value.trim()).filter(Boolean),deliveryTimeMin:deliveryMin,deliveryTimeMax:deliveryMax,priceForOne:form.priceForOne===""?null:Number(form.priceForOne),priceForTwo:form.priceForTwo===""?null:Number(form.priceForTwo),vegOnly:form.vegOnly,openingTime:form.openingTime||null,closingTime:form.closingTime||null,serviceRadiusKm:Number(form.serviceRadiusKm),isOpen:form.isOpen,...(coordinatesChanged?{latitude:Number(form.latitude),longitude:Number(form.longitude)}:{}),commissionPercent:form.commissionPercent===""?null:Number(form.commissionPercent),settlementFrequency:form.settlementFrequency})});
      onSaved();
    }catch(e){setError(e instanceof Error?e.message:"Could not save this vendor");}finally{setBusy(false);}
  };
  return <form className="auth-form inline-form" onSubmit={(e)=>void save(e)}>
    <ImageUploadField label="Shop / restaurant photo" value={form.imageUrl} onChange={(imageUrl)=>setForm({...form,imageUrl})}/>
    <label>Business name<input required value={form.name} onChange={(e)=>setForm({...form,name:e.target.value})}/></label>
    <label>Address<input required value={form.address} onChange={(e)=>setForm({...form,address:e.target.value})}/></label>
    <label>Area<input required value={form.area} onChange={(e)=>setForm({...form,area:e.target.value})}/></label>
    <CoordinateFields latitude={form.latitude} longitude={form.longitude} onChange={(latitude,longitude)=>setForm({...form,latitude,longitude})} copy="The current vendor pin is shown below. Change both coordinates to place the shop manually; otherwise address edits are geocoded."/>
    <label>Business type<input value={form.businessType} onChange={(e)=>setForm({...form,businessType:e.target.value})}/></label>
    <label>Cuisines / categories<input value={form.cuisines} onChange={(e)=>setForm({...form,cuisines:e.target.value})} placeholder="Comma separated"/></label>
    <label>GST number<input value={form.gst} onChange={(e)=>setForm({...form,gst:e.target.value})}/></label>
    <label>PAN number<input value={form.pan} onChange={(e)=>setForm({...form,pan:e.target.value})}/></label>
    <label>Bank account number<input inputMode="numeric" value={form.bankAccountNumber} onChange={(e)=>setForm({...form,bankAccountNumber:e.target.value})}/></label>
    <label>Bank IFSC<input value={form.bankIfsc} onChange={(e)=>setForm({...form,bankIfsc:e.target.value.toUpperCase()})}/></label>
    <label>Bank account holder<input value={form.bankAccountHolderName} onChange={(e)=>setForm({...form,bankAccountHolderName:e.target.value})}/></label>
    <label>Opening time<input type="time" value={form.openingTime} onChange={(e)=>setForm({...form,openingTime:e.target.value})}/></label>
    <label>Closing time<input type="time" value={form.closingTime} onChange={(e)=>setForm({...form,closingTime:e.target.value})}/></label>
    <label>Delivery time minimum (minutes)<input type="number" min="0" max="1440" value={form.deliveryTimeMin} onChange={(e)=>setForm({...form,deliveryTimeMin:e.target.value})}/></label>
    <label>Delivery time maximum (minutes)<input type="number" min="0" max="1440" value={form.deliveryTimeMax} onChange={(e)=>setForm({...form,deliveryTimeMax:e.target.value})}/></label>
    <label>Service radius (km)<input type="number" min="0.1" max="500" step="0.1" required value={form.serviceRadiusKm} onChange={(e)=>setForm({...form,serviceRadiusKm:e.target.value})}/></label>
    <label>Price for one (₹)<input type="number" min="0" value={form.priceForOne} onChange={(e)=>setForm({...form,priceForOne:e.target.value})}/></label>
    <label>Price for two (₹)<input type="number" min="0" value={form.priceForTwo} onChange={(e)=>setForm({...form,priceForTwo:e.target.value})}/></label>
    <label className="checkbox-label"><input type="checkbox" checked={form.vegOnly} onChange={(e)=>setForm({...form,vegOnly:e.target.checked})}/>Vegetarian only</label>
    <label className="checkbox-label"><input type="checkbox" checked={form.isOpen} onChange={(e)=>setForm({...form,isOpen:e.target.checked})}/>Vendor is open to customers</label>
    <label>Commission rate (%)<input type="number" min="0" max="100" step="0.1" placeholder="Platform default" value={form.commissionPercent} onChange={(e)=>setForm({...form,commissionPercent:e.target.value})}/></label>
    <label>Settlement frequency<select value={form.settlementFrequency} onChange={(e)=>setForm({...form,settlementFrequency:e.target.value as typeof form.settlementFrequency})}><option value="PER_ORDER">Per order</option><option value="DAILY">Daily</option><option value="WEEKLY">Weekly</option></select></label>
    <p className="muted-note">Current pin: {restaurant.latitude?.toFixed(6)}, {restaurant.longitude?.toFixed(6)}. Address/area edits re-geocode the pin unless you change the coordinates.</p>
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
  const load=useCallback(async()=>{try{const r=await adminApi<{coupons:AdminCoupon[]}>("/coupons");setCoupons(r.coupons.filter((c)=>(c.targetRestaurantIds??[]).includes(restaurantId)));setError("");}catch(e){setError(e instanceof Error?e.message:"Could not load offers");}},[restaurantId]);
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
      <DatabaseImage value={item} className="menu-card-image" fallback="No photo"/>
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
  const [query,setQuery]=useState("");
  const load=useCallback(async()=>{try{const r=await adminApi<{customers:AdminCustomerRow[]}>("/customers");setCustomers(r.customers);setError("");}catch(e){setError(e instanceof Error?e.message:"Could not load customers");}},[]);
  useEffect(()=>{const initial=setTimeout(()=>void load(),0);return()=>clearTimeout(initial);},[load]);
  const setStatus=async(id:string,status:string)=>{setBusy(true);try{await adminApi(`/customers/${id}/status`,{method:"PATCH",body:JSON.stringify({status})});await load();}catch(e){setError(e instanceof Error?e.message:"Could not update this customer");}finally{setBusy(false);}};
  const filtered=customers?.filter((c)=>`${c.name} ${c.email} ${c.phone??""} ${c.id}`.toLowerCase().includes(query.trim().toLowerCase()))??[];

  return <WorkspacePage eyebrow="CUSTOMER ACCOUNTS" title="Customers" copy="Every registered customer, their order history and account status.">
    {error&&<p className="auth-error">{error}</p>}
    {customers&&<Kpis items={[[String(customers.length),"Total customers","All accounts"],[String(customers.filter((c)=>c.status==="ACTIVE").length),"Active accounts","Can place orders"],[String(customers.reduce((sum,c)=>sum+c.completedOrders,0)),"Completed orders","Across all customers"],[money(customers.reduce((sum,c)=>sum+c.totalSpend,0)),"Lifetime spend","Recorded order value"]]}/>}
    {customers===null?<Empty title="Loading…" copy="Fetching customers."/>:!customers.length?<Empty title="No customers yet" copy="Customers appear here once they sign up in the app."/>:
    <><label className="directory-search">Search customers<input type="search" value={query} onChange={(e)=>setQuery(e.target.value)} placeholder="Name, customer ID, email or phone"/></label>
    {!filtered.length?<Empty title="No matching customers" copy="Try a different name, email, phone number or customer ID."/>:<div className="directory customer-directory">{filtered.map((c)=><article key={c.id}>
      <i>{c.name[0]||"?"}</i>
      <span><b>{c.name}</b><small>{c.email}{c.phone?` • ${c.phone}`:""}</small><small>Joined {new Date(c.joinedAt).toLocaleDateString()} · Last order {c.lastOrderAt?new Date(c.lastOrderAt).toLocaleDateString():"No orders yet"}</small><small>{c.orders} total orders · {c.completedOrders} completed · {c.cancelledOrders} cancelled · {money(c.totalSpend)} lifetime spend</small></span>
      <span className={`status status-${c.status.toLowerCase()}`}>● {label(c.status)}</span>
      {c.status==="ACTIVE"?<button className="secondary" disabled={busy} onClick={()=>void setStatus(c.id,"SUSPENDED")}>Suspend</button>:<button className="secondary" disabled={busy} onClick={()=>void setStatus(c.id,"ACTIVE")}>Activate</button>}
    </article>)}</div>}</>}
  </WorkspacePage>;
}

type PartnerCapacity = { maxFoodOrders:number; foodOrdersRemaining:number; canAcceptFood:boolean; canAcceptParcel:boolean; canAcceptRide:boolean };
type PartnerWorkload = { foodOrders:number; parcels:number; rides:number };
function partnerCanAccept(partner:{status:string;partnerApprovalStatus:string;partnerOnline:boolean;partnerBusy:boolean;capacity?:PartnerCapacity|null},service:"FOOD"|"PARCEL"|"RIDE") {
  if(partner.status!=="ACTIVE"||partner.partnerApprovalStatus!=="APPROVED"||!partner.partnerOnline)return false;
  const eligible=service==="FOOD"?partner.capacity?.canAcceptFood:service==="PARCEL"?partner.capacity?.canAcceptParcel:partner.capacity?.canAcceptRide;
  return typeof eligible==="boolean"?eligible:!partner.partnerBusy;
}
type AdminPartnerRow = { id:string; name:string; email:string; phone:string|null; photoUrl:string|null; vehicleType:string|null; vehicleNumber:string|null; licenceNumber:string|null; rcNumber:string|null; aadhaarNumber:string|null; panNumber:string|null; bankDetails:{accountNumber?:string;ifsc?:string;accountHolderName?:string}|null; status:string; partnerApprovalStatus:string; partnerOnline:boolean; partnerBusy:boolean; partnerAllowedServices?:string[]|null; workload?:PartnerWorkload|null; capacity?:PartnerCapacity|null; partnerRating:number; partnerCompletedDeliveries:number; deliveryPayoutPercent?:number; settlementFrequency?:"PER_ORDER"|"DAILY"|"WEEKLY" };
type PartnerEligibilityReport = { total:number; explicit:number; legacy:number; needsReview:number; partners:Array<{partnerId:string;grantMode:"EXPLICIT"|"LEGACY_DEFAULT";missingBranch:boolean;missingVehicle:boolean;unavailableTenantServices:string[]}> };
const partnerServiceOptions:[string,string][]=[["FOOD","Food delivery"],["GROCERY","Grocery delivery"],["VEGETABLES","Vegetables delivery"],["MEAT","Meat delivery"],["BIKE_TAXI","Bike taxi"],["PARCEL","Parcel delivery"]];

function AdminPartners(){
  const [partners,setPartners]=useState<AdminPartnerRow[]|null>(null);
  const [showCreate,setShowCreate]=useState(false);
  const [created,setCreated]=useState<{name:string;partnerId:string;email:string;phone:string;vehicle:string;approval:string;password:string}|null>(null);
  const [editing,setEditing]=useState<string|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [query,setQuery]=useState("");
  const [grantFilter,setGrantFilter]=useState("ALL");
  const [eligibility,setEligibility]=useState<PartnerEligibilityReport|null>(null);
  const load=useCallback(async()=>{try{const [r,report]=await Promise.all([adminApi<{partners:AdminPartnerRow[]}>("/partners"),adminApi<PartnerEligibilityReport>("/partners/eligibility-report")]);setPartners(r.partners);setEligibility(report);setError("");}catch(e){setError(e instanceof Error?e.message:"Could not load delivery partners");}},[]);
  useEffect(()=>{const initial=setTimeout(()=>void load(),0);const t=setInterval(()=>void load(),8000);return()=>{clearTimeout(initial);clearInterval(t);};},[load]);
  const setApproval=async(id:string,approvalStatus:string)=>{setBusy(true);try{await adminApi(`/partners/${id}/approval`,{method:"PATCH",body:JSON.stringify({approvalStatus})});await load();}catch(e){setError(e instanceof Error?e.message:"Could not update approval");}finally{setBusy(false);}};
  const setStatus=async(id:string,status:string)=>{setBusy(true);try{await adminApi(`/partners/${id}/status`,{method:"PATCH",body:JSON.stringify({status})});await load();}catch(e){setError(e instanceof Error?e.message:"Could not update status");}finally{setBusy(false);}};
  const remove=async(p:AdminPartnerRow)=>{if(!confirm(`Delete "${p.name}"? Partners with delivery history are disabled instead of permanently deleted.`))return;setBusy(true);try{const res=await adminApi<{deleted:boolean;disabled?:boolean}>(`/partners/${p.id}`,{method:"DELETE"});await load();if(res.disabled)alert(`"${p.name}" has delivery history, so the account was disabled instead of deleted.`);}catch(e){setError(e instanceof Error?e.message:"Could not delete this partner");}finally{setBusy(false);}};

  return <WorkspacePage eyebrow="DELIVERY FLEET" title="Delivery partners" copy="Approve new partners, and control who can go online and receive deliveries.">
    {error&&<p className="auth-error">{error}</p>}
    {partners&&<Kpis items={[[String(partners.length),"Registered partners","All accounts"],[String(partners.filter((p)=>p.partnerApprovalStatus==="PENDING").length),"Pending review","Approval required"],[String(partners.filter((p)=>p.partnerOnline).length),"Online now","Live availability"],[String(eligibility?.legacy??0),"Legacy service grants","Review scope before dispatch"]]}/>}
    <FlowSteps steps={[
      ["1","Create partner login","Enter identity, KYC documents, bank details and a temporary password."],
      ["2","Verify & approve","Keep pending until documents are checked, or approve immediately."],
      ["3","Keep active","Only active and approved partners can go online."],
      ["4","Partner goes online","The Partner app receives offers only after online + location update."],
    ]}/>
    <PrimaryActionButton label={showCreate?"Cancel":"+ Create Delivery Partner"} onClick={()=>setShowCreate(!showCreate)}/>
    {created&&<AccountCreatedNotice title="Delivery partner created" onDismiss={()=>setCreated(null)} details={[["Partner",created.name],["Partner ID",created.partnerId],["Login",created.email],["Mobile",created.phone],["Vehicle",created.vehicle],["Approval",created.approval],["Temporary password",created.password]]}/>}
    {showCreate&&<CreatePartnerForm onCreated={(record)=>{setShowCreate(false);setCreated(record);void load();}}/>}
    {partners!==null&&partners.length>0&&<div style={{display:"flex",gap:12,alignItems:"end",flexWrap:"wrap"}}><label className="directory-search" style={{flex:1}}>Search partners<input type="search" value={query} onChange={(e)=>setQuery(e.target.value)} placeholder="Name, partner ID, email, phone or vehicle"/></label><label>Service grant review<select value={grantFilter} onChange={(e)=>setGrantFilter(e.target.value)}><option value="ALL">All partners</option><option value="LEGACY_DEFAULT">Legacy grants</option><option value="MISSING_BRANCH">Missing branch</option><option value="MISSING_VEHICLE">Missing vehicle</option><option value="TENANT_SERVICE">Services unavailable in franchise</option></select></label></div>}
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
            <th>Delivery share</th>
            <th>Approval</th>
            <th>Account</th>
            <th>Availability</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {partners.filter((p)=>{const textMatch=`${p.name} ${p.id} ${p.email} ${p.phone??""} ${p.vehicleType??""} ${p.vehicleNumber??""}`.toLowerCase().includes(query.trim().toLowerCase());const report=eligibility?.partners.find((row)=>row.partnerId===p.id);const grantMatch=grantFilter==="ALL"||(grantFilter==="LEGACY_DEFAULT"&&report?.grantMode==="LEGACY_DEFAULT")||(grantFilter==="MISSING_BRANCH"&&report?.missingBranch)||(grantFilter==="MISSING_VEHICLE"&&report?.missingVehicle)||(grantFilter==="TENANT_SERVICE"&&Boolean(report?.unavailableTenantServices.length));return textMatch&&grantMatch;}).map((p)=><Fragment key={p.id}>
            <tr>
              <td>
                <div className="data-table-person">
                  <DatabaseImage value={p} className="vendor-thumb" fallback={p.name[0]||"?"}/>
                  <b>{p.name}</b>
                </div>
              </td>
              <td><code className="data-table-id">{p.id}</code></td>
              <td>{p.email}</td>
              <td><b>{p.phone||"—"}</b></td>
              <td>{[p.vehicleType,p.vehicleNumber].filter(Boolean).join(" ")||"—"}</td>
              <td>★ {(p.partnerRating||0).toFixed(1)}</td>
              <td>{p.partnerCompletedDeliveries}</td>
              <td><b>{p.deliveryPayoutPercent??90}%</b><small className="partner-frequency">{label(p.settlementFrequency??"WEEKLY")} settlement</small></td>
              <td><span className={`status status-${p.partnerApprovalStatus.toLowerCase()}`}>● {label(p.partnerApprovalStatus)}</span></td>
              <td><span className={`status status-${p.status.toLowerCase()}`}>● {label(p.status)}</span></td>
              <td><span className={`status status-${p.partnerOnline?"online":"offline"}`}>● {p.partnerOnline?"Online":"Offline"}</span><small className="partner-frequency">Food {p.workload?.foodOrders??0}/{p.capacity?.maxFoodOrders??3} · Parcel {p.workload?.parcels??0}/1 · Ride {p.workload?.rides??0}/1</small><small className="partner-frequency">Services: {(p.partnerAllowedServices??partnerServiceOptions.map(([key])=>key)).map((key)=>partnerServiceOptions.find(([value])=>value===key)?.[1]??key).join(", ")}</small><small className="partner-frequency">Grant source: {p.partnerAllowedServices?"Explicit":"Legacy default · review recommended"}</small></td>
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
            {editing===p.id&&<tr className="data-table-edit-row"><td colSpan={12}><EditPartnerForm partner={p} onSaved={()=>{setEditing(null);void load();}}/></td></tr>}
          </Fragment>)}
        </tbody>
      </table>
    </div>}
  </WorkspacePage>;
}

function CreatePartnerForm({onCreated}:{onCreated:(record:{name:string;partnerId:string;email:string;phone:string;vehicle:string;approval:string;password:string})=>void}){
  const tenantScope=useTenantBranchChoice();
  const [form,setForm]=useState({name:"",email:"",phone:"",photoUrl:"",vehicleType:"Bike",vehicleNumber:"",licenceNumber:"",aadhaarNumber:"",panNumber:"",bankAccountNumber:"",bankIfsc:"",bankAccountHolderName:"",partnerAllowedServices:partnerServiceOptions.map(([key])=>key),deliveryPayoutPercent:"90",settlementFrequency:"WEEKLY" as "PER_ORDER"|"DAILY"|"WEEKLY",initialPassword:"",approveNow:true});
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const submit=async(e:React.FormEvent)=>{e.preventDefault();setBusy(true);setError("");
    try{
      if(!tenantScope.ready)throw new Error(tenantScope.error||"Choose an active franchise branch before creating this partner.");
      const res=await adminApi<{partner:{id:string}}>("/partners",{method:"POST",body:JSON.stringify({
        name:form.name,email:form.email,phone:form.phone||undefined,photoUrl:form.photoUrl||null,
        vehicleType:form.vehicleType||null,vehicleNumber:form.vehicleNumber||null,licenceNumber:form.licenceNumber||null,
        partnerAllowedServices:form.partnerAllowedServices,
        aadhaarNumber:form.aadhaarNumber,panNumber:form.panNumber||undefined,
        bankDetails:(form.bankAccountNumber||form.bankIfsc||form.bankAccountHolderName)?{accountNumber:form.bankAccountNumber,ifsc:form.bankIfsc,accountHolderName:form.bankAccountHolderName}:null,
        deliveryPayoutPercent:Number(form.deliveryPayoutPercent),settlementFrequency:form.settlementFrequency,
        initialPassword:form.initialPassword,approveNow:form.approveNow,...(tenantScope.body??{}),
      })});
      const record={name:form.name,partnerId:res.partner.id,email:form.email,phone:form.phone,vehicle:[form.vehicleType,form.vehicleNumber].filter(Boolean).join(" • "),approval:form.approveNow?"Approved":"Pending approval",password:form.initialPassword};
      onCreated(record);
    }
    catch(e){setError(e instanceof Error?e.message:"Could not create this delivery partner");}finally{setBusy(false);}
  };
  return <form className="auth-form inline-form" onSubmit={(e)=>void submit(e)}>
    {tenantScope.field}
    <ImageUploadField label="Partner photo" value={form.photoUrl} onChange={(photoUrl)=>setForm({...form,photoUrl})}/>
    <label>Full name<input required value={form.name} onChange={(e)=>setForm({...form,name:e.target.value})}/></label>
    <label>Email<input required type="email" value={form.email} onChange={(e)=>setForm({...form,email:e.target.value})}/></label>
    <label>Mobile number<input required value={form.phone} onChange={(e)=>setForm({...form,phone:e.target.value})}/></label>
    <label>Aadhaar number<input required inputMode="numeric" maxLength={12} value={form.aadhaarNumber} onChange={(e)=>setForm({...form,aadhaarNumber:e.target.value.replace(/\D/g,"")})}/></label>
    <label>PAN (optional)<input value={form.panNumber} onChange={(e)=>setForm({...form,panNumber:e.target.value.toUpperCase()})}/></label>
    <label>Driving licence number (optional)<input value={form.licenceNumber} onChange={(e)=>setForm({...form,licenceNumber:e.target.value})}/></label>
    <label>Vehicle type<input value={form.vehicleType} onChange={(e)=>setForm({...form,vehicleType:e.target.value})}/></label>
    <label>Vehicle number<input value={form.vehicleNumber} onChange={(e)=>setForm({...form,vehicleNumber:e.target.value})}/></label>
    <fieldset className="auth-form" style={{border:"1px solid var(--border)",borderRadius:12,padding:12}}><legend>Authorized services</legend>{partnerServiceOptions.map(([key,label])=><label className="checkbox-label" key={key}><input type="checkbox" checked={form.partnerAllowedServices.includes(key)} onChange={(e)=>setForm({...form,partnerAllowedServices:e.target.checked?[...form.partnerAllowedServices,key]:form.partnerAllowedServices.filter((item)=>item!==key)})}/>{label}</label>)}</fieldset>
    <label>Partner share of delivery fee (%)<input required type="number" min="0" max="100" step="0.1" value={form.deliveryPayoutPercent} onChange={(e)=>setForm({...form,deliveryPayoutPercent:e.target.value})}/></label>
    <label>Settlement frequency<select value={form.settlementFrequency} onChange={(e)=>setForm({...form,settlementFrequency:e.target.value as typeof form.settlementFrequency})}><option value="PER_ORDER">Per order</option><option value="DAILY">Daily</option><option value="WEEKLY">Weekly</option></select></label>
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
    deliveryPayoutPercent:String(partner.deliveryPayoutPercent??90),
    settlementFrequency:partner.settlementFrequency??"WEEKLY" as "PER_ORDER"|"DAILY"|"WEEKLY",
    partnerAllowedServices:partner.partnerAllowedServices??partnerServiceOptions.map(([key])=>key),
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
        deliveryPayoutPercent:Number(form.deliveryPayoutPercent),
        settlementFrequency:form.settlementFrequency,
        partnerAllowedServices:form.partnerAllowedServices,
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
    <fieldset className="auth-form" style={{border:"1px solid var(--border)",borderRadius:12,padding:12}}><legend>Authorized services</legend>{partnerServiceOptions.map(([key,label])=><label className="checkbox-label" key={key}><input type="checkbox" checked={form.partnerAllowedServices.includes(key)} onChange={(e)=>setForm({...form,partnerAllowedServices:e.target.checked?[...form.partnerAllowedServices,key]:form.partnerAllowedServices.filter((item)=>item!==key)})}/>{label}</label>)}</fieldset>
    <label>Partner share of delivery fee (%)<input required type="number" min="0" max="100" step="0.1" value={form.deliveryPayoutPercent} onChange={(e)=>setForm({...form,deliveryPayoutPercent:e.target.value})}/></label>
    <label>Settlement frequency<select value={form.settlementFrequency} onChange={(e)=>setForm({...form,settlementFrequency:e.target.value as typeof form.settlementFrequency})}><option value="PER_ORDER">Per order</option><option value="DAILY">Daily</option><option value="WEEKLY">Weekly</option></select></label>
    <p className="muted-note" style={{margin:"4px 0 -6px"}}>Bank account for delivery payouts</p>
    <label>Account number<input value={form.bankAccountNumber} onChange={(e)=>setForm({...form,bankAccountNumber:e.target.value})}/></label>
    <label>IFSC<input value={form.bankIfsc} onChange={(e)=>setForm({...form,bankIfsc:e.target.value.toUpperCase()})}/></label>
    <label>Account holder name<input value={form.bankAccountHolderName} onChange={(e)=>setForm({...form,bankAccountHolderName:e.target.value})}/></label>
    {error&&<p className="auth-error">{error}</p>}
    <button className="primary" disabled={busy}>{busy?"Saving…":"Save partner"}</button>
  </form>;
}

type AdminLiveOrder = { id:string; orderNumber:string; customerName:string; restaurantName:string; status:string; total:number; paymentStatus:string; deliveryOfferStatus:string; partner:{id:string;name:string|null;latitude:number|null;longitude:number|null;locationUpdatedAt:string|null}|null; createdAt:string; estimatedDeliveryMinutes:number };
type PhoneCustomerHit = { id:string; name:string; phone:string|null; email:string };
type PhoneMenuItem = { id:string; name:string; price:number; available:boolean; veg:boolean };
type PhoneStoreProduct = { id:string; name:string; price:number; stock:number; vendorId?:string|null; vendorName?:string|null; unit?:string|null; imageUrl?:string|null };
type PhonePartner = { id:string; name:string; phone:string|null; partnerOnline:boolean; partnerBusy:boolean; partnerApprovalStatus:string; status:string; workload?:PartnerWorkload|null; capacity?:PartnerCapacity|null };
type PhoneRestaurant = { id:string; name:string; area:string; isOpen:boolean; status:string };
type PhoneServiceFare = { service:string; baseFare:number; perKm:number; platformFee:number };

function AdminOrdersPage({orders,ordersMeta,act,busy,setOrdersPage}:{orders:Order[];ordersMeta?:PageMeta;act:(x:Record<string,unknown>)=>Promise<boolean>;busy:boolean;setOrdersPage:(page:number)=>void}){
  const [showPlace,setShowPlace]=useState(false);
  return <WorkspacePage eyebrow="ORDERS" title="Orders" copy="Monitor every job, or place a phone order for a customer who called the team.">
    <PrimaryActionButton label={showPlace?"Close phone order":"+ Place phone order"} onClick={()=>setShowPlace(!showPlace)}/>
    {showPlace&&<AdminPlaceOrder onPlaced={()=>setShowPlace(false)}/>}
    <OrdersTable orders={orders} act={act} busy={busy}/>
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
  const [orderService,setOrderService]=useState<Service>("Food");
  const [storeProducts,setStoreProducts]=useState<PhoneStoreProduct[]>([]);
  const [storeVendorId,setStoreVendorId]=useState("");
  const [pickup,setPickup]=useState(""); const [drop,setDrop]=useState("");
  const [pickupLatitude,setPickupLatitude]=useState(""); const [pickupLongitude,setPickupLongitude]=useState("");
  const [dropLatitude,setDropLatitude]=useState(""); const [dropLongitude,setDropLongitude]=useState("");
  const [packageType,setPackageType]=useState("Small Package");
  const [cart,setCart]=useState<{foodItemId:string;name:string;price:number;quantity:number}[]>([]);
  const [coupons,setCoupons]=useState<AdminCoupon[]>([]);
  const [couponCode,setCouponCode]=useState("");
  const [serviceFares,setServiceFares]=useState<PhoneServiceFare[]>([]);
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
    if(customerQuery.trim().length<2){const timer=setTimeout(()=>setCustomerHits([]),0);return()=>clearTimeout(timer); }
    const t=setTimeout(()=>void (async()=>{
      try{
        const r=await adminApi<{customers:PhoneCustomerHit[]}>(`/customers?q=${encodeURIComponent(customerQuery.trim())}`);
        setCustomerHits(r.customers.slice(0,8));
      }catch{setCustomerHits([]);}
    })(),280);
    return()=>clearTimeout(t);
  },[customerQuery]);

  useEffect(()=>{if(!restaurantId){const reset=setTimeout(()=>{setMenu([]);setCart([]);},0);return()=>clearTimeout(reset);}
    const t=setTimeout(()=>void (async()=>{
      try{
        const r=await adminApi<{items:PhoneMenuItem[]}>(`/restaurants/${restaurantId}/menu`);
        setMenu(r.items.filter((i)=>i.available));
        setCart([]);
      }catch(e){setError(e instanceof Error?e.message:"Could not load menu");setMenu([]);}
    })(),0);
    return()=>clearTimeout(t);
  },[restaurantId]);

  useEffect(()=>{if(orderService==="Food"||orderService==="Bike Taxi"||orderService==="Parcel"){setStoreProducts([]);setStoreVendorId("");return;}const t=setTimeout(()=>void (async()=>{try{const r=await adminApi<{products:PhoneStoreProduct[]}>(`/products?service=${encodeURIComponent(orderService)}`);setStoreProducts(r.products.filter((p)=>p.stock>0));setCart([]);}catch(e){setError(e instanceof Error?e.message:"Could not load store products");setStoreProducts([]);}})(),0);return()=>clearTimeout(t);},[orderService]);

  useEffect(()=>{const t=setTimeout(()=>void (async()=>{try{const r=await adminApi<{coupons:AdminCoupon[]}>("/coupons");const serviceCoupons=(r.coupons??[]).filter((coupon)=>coupon.active&&(!coupon.service||coupon.service===orderService)&&(!restaurantId||!(coupon.targetRestaurantIds??[]).length||(coupon.targetRestaurantIds??[]).includes(restaurantId)));setCoupons(serviceCoupons);if(!serviceCoupons.some((coupon)=>coupon.code===couponCode))setCouponCode("");}catch{setCoupons([]);setCouponCode("");}})(),0);return()=>clearTimeout(t);},[orderService,restaurantId]);
  useEffect(()=>{void adminApi<{pricing:PhoneServiceFare[]}>("/service-pricing").then((response)=>setServiceFares(response.pricing??[])).catch(()=>setServiceFares([]));},[]);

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

  const partnerService: "FOOD"|"PARCEL"|"RIDE"=orderService==="Bike Taxi"?"RIDE":orderService==="Parcel"?"PARCEL":"FOOD";
  const availablePartners=partners.filter((p)=>partnerCanAccept(p,partnerService));
  const cartTotal=cart.reduce((s,x)=>s+x.price*x.quantity,0);
  const selectedFare=serviceFares.find((fare)=>fare.service===orderService);
  const routeDistanceKm=(()=>{const pLat=Number(pickupLatitude),pLng=Number(pickupLongitude),dLat=Number(dropLatitude),dLng=Number(dropLongitude);if(!Number.isFinite(pLat)||!Number.isFinite(pLng)||!Number.isFinite(dLat)||!Number.isFinite(dLng))return null;const rad=(value:number)=>value*Math.PI/180;const a=Math.sin(rad(dLat-pLat)/2)**2+Math.cos(rad(pLat))*Math.cos(rad(dLat))*Math.sin(rad(dLng-pLng)/2)**2;return 6371*2*Math.atan2(Math.sqrt(a),Math.sqrt(Math.max(0,1-a)));})();
  const routeEstimate=selectedFare&&routeDistanceKm!==null?Math.round(selectedFare.baseFare+selectedFare.perKm*routeDistanceKm+selectedFare.platformFee):null;

  const submit=async(e:React.FormEvent)=>{
    e.preventDefault();setBusy(true);setError("");setSuccess("");
    try{
      if(orderService==="Food"&&(!restaurantId||!cart.length))throw new Error("Choose a restaurant and add at least one menu item.");
      if(orderService!=="Food"&&orderService!=="Bike Taxi"&&orderService!=="Parcel"&&!cart.length)throw new Error("Add at least one store product.");
      if((orderService==="Bike Taxi"||orderService==="Parcel")&&(!pickup||!drop||!pickupLatitude||!pickupLongitude||!dropLatitude||!dropLongitude))throw new Error("Enter pickup and drop addresses with valid coordinates.");
      if(!customerId&&(!customerName.trim()||!customerPhone.trim()))throw new Error("Search an existing customer or enter name and phone.");
      if(!house.trim()&&!street.trim()&&!area.trim())throw new Error("Enter the delivery address.");

      const payload={
        ...(orderService!=="Food"?{service:orderService,branchId:new URLSearchParams(window.location.search).get("branchId")||undefined}:{}),
        customerId:customerId||undefined,
        customerName:customerName.trim(),
        customerPhone:customerPhone.trim(),
        ...(orderService==="Food"?{restaurantId,items:cart.map((x)=>({foodItemId:x.foodItemId,quantity:x.quantity}))}:{items:cart.map((x)=>({productId:x.foodItemId,quantity:x.quantity}))}),
        ...(orderService==="Bike Taxi"||orderService==="Parcel"?{pickup,drop,pickupLatitude:Number(pickupLatitude),pickupLongitude:Number(pickupLongitude),dropLatitude:Number(dropLatitude),dropLongitude:Number(dropLongitude),packageType}:{}),
        paymentMethod,
        couponCode:couponCode||undefined,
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
      const result=await adminApi<{order:{orderNumber?:string;reference?:string;id:string};assignment?:{mode:string;partnerName?:string|null};addressApproximate?:boolean;customer:{created:boolean}}>(orderService==="Food"?"/orders/place":"/service-orders/place",{method:"POST",body:JSON.stringify(payload)});
      const assignNote=result.assignment?.mode==="ASSIGNED"?` Assigned to ${result.assignment.partnerName}.`:result.assignment?" Searching for a nearby rider.":" Sent to the service queue.";
      setSuccess(`Order ${result.order.orderNumber||result.order.reference} placed.${result.customer.created?" New customer account created.":""}${assignNote}${result.addressApproximate?" Map pin is approximate — refine lat/lng if needed.":""}`);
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
      <div className="catalog-level-head"><h2>3. Service and items</h2><small>Choose the order type first</small></div>
      <div className="phone-service-grid" role="group" aria-label="Order service">
        {allServices.map((service)=><button key={service} type="button" className={orderService===service?"phone-service-card active":"phone-service-card"} onClick={()=>{setOrderService(service);setCart([]);setRestaurantId("");setCouponCode("");}}><b>{service==="Bike Taxi"?"🏍️":service==="Parcel"?"📦":service==="Food"?"🍔":"🛒"}</b><span>{service}</span><small>{service==="Bike Taxi"?"Book a ride":service==="Parcel"?"Send a package":"Order items"}</small></button>)}
      </div>
      {orderService!=="Food"&&(orderService==="Bike Taxi"||orderService==="Parcel")&&<div className="service-route-card"><div className="catalog-level-head"><h3>{orderService==="Bike Taxi"?"Ride details":"Parcel details"}</h3><small>{orderService==="Bike Taxi"?"Pickup → drop → fare → rider":"Pickup → drop → package → rider"}</small></div><div className="service-route-grid"><label>Pickup address<input required value={pickup} onChange={(e)=>setPickup(e.target.value)} placeholder="Where should the partner collect?"/></label><label>Drop address<input required value={drop} onChange={(e)=>setDrop(e.target.value)} placeholder="Where should the partner deliver?"/></label><label>Pickup latitude<input required value={pickupLatitude} onChange={(e)=>setPickupLatitude(e.target.value)} placeholder="GPS latitude"/></label><label>Pickup longitude<input required value={pickupLongitude} onChange={(e)=>setPickupLongitude(e.target.value)} placeholder="GPS longitude"/></label><label>Drop latitude<input required value={dropLatitude} onChange={(e)=>setDropLatitude(e.target.value)} placeholder="GPS latitude"/></label><label>Drop longitude<input required value={dropLongitude} onChange={(e)=>setDropLongitude(e.target.value)} placeholder="GPS longitude"/></label>{orderService==="Parcel"&&<label>Package size<select value={packageType} onChange={(e)=>setPackageType(e.target.value)}><option>Small Package</option><option>Medium Package</option><option>Large Package</option></select></label>}</div>{routeEstimate!==null&&<p className="success-note">Estimated fare: {money(routeEstimate)} · {routeDistanceKm?.toFixed(1)} km. Final fare is calculated by the backend.</p>}</div>}
      {orderService!=="Food"&&orderService!=="Bike Taxi"&&orderService!=="Parcel"&&<><label>Store<select value={storeVendorId} onChange={(e)=>{setStoreVendorId(e.target.value);setCart([]);}}><option value="">Select store</option>{[...new Map(storeProducts.map((p)=>[p.vendorId||"",p.vendorName||"Goocart Store"])).entries()].filter(([id])=>id).map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>{storeVendorId&&<div className="catalog-chips">{storeProducts.filter((p)=>p.vendorId===storeVendorId).map((item)=><button key={item.id} type="button" className="catalog-chip" onClick={()=>setCart((prev)=>{const existing=prev.find((x)=>x.foodItemId===item.id);return existing?prev.map((x)=>x.foodItemId===item.id?{...x,quantity:x.quantity+1}:x):[...prev,{foodItemId:item.id,name:item.name,price:item.price,quantity:1}];})}>{item.name} · {money(item.price)}</button>)}</div>}</>}
      {orderService==="Food"&&<>
      <label>Restaurant / vendor
        <select required value={restaurantId} onChange={(e)=>setRestaurantId(e.target.value)}>
          <option value="">Select…</option>
          {restaurants.map((r)=><option key={r.id} value={r.id}>{r.name}{r.area?` · ${r.area}`:""}{r.isOpen?"":" (closed)"}</option>)}
        </select>
      </label>
      {menu.length>0&&<div className="catalog-chips">{menu.slice(0,40).map((item)=><button key={item.id} type="button" className="catalog-chip" onClick={()=>addItem(item)}>{item.name} · {money(item.price)}</button>)}</div>}
      </>}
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
      {cart.length>0&&<div className="phone-order-offers">
        <div className="catalog-level-head"><h3>Offers & coupons</h3><small>Only active offers for {orderService} are shown. The backend rechecks eligibility when placing the order.</small></div>
        <select value={couponCode} onChange={(e)=>setCouponCode(e.target.value)}>
          <option value="">No offer</option>
          {coupons.map((coupon)=><option key={coupon.id} value={coupon.code}>{coupon.code} · {coupon.title || (coupon.type === "PERCENT" ? `${coupon.value}% off` : `₹${coupon.value} off`)}{coupon.minOrder ? ` · min ₹${coupon.minOrder}` : ""}</option>)}
        </select>
        {couponCode&&(()=>{const coupon=coupons.find((item)=>item.code===couponCode);if(!coupon)return null;const raw=coupon.type==="PERCENT"?Math.round(cartTotal*coupon.value/100):coupon.type==="FLAT"?Math.min(cartTotal,coupon.value):0;const discount=coupon.maxDiscount?Math.min(raw,coupon.maxDiscount):raw;return <p className="success-note">{coupon.title || coupon.code}: estimated saving {money(discount)}. Final discount is verified by the server.</p>;})()}
        {!coupons.length&&<p className="muted-note">No active offers are configured for this service or vendor.</p>}
      </div>}
    </div>

    <div className="catalog-level">
      <div className="catalog-level-head"><h2>4. Fulfillment</h2><small>{orderService==="Food"?"Vendor kitchen or direct rider":"Dispatch to a delivery partner"}</small></div>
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

function AdminLiveOrders(){
  const [orders,setOrders]=useState<AdminLiveOrder[]|null>(null);
  const [error,setError]=useState("");
  const [expanded,setExpanded]=useState<string|null>(null);
  const [showPlace,setShowPlace]=useState(false);
  const requestSequence=useRef(0);
  const load=useCallback(async()=>{
    const sequence=++requestSequence.current;
    try {
      // Include the visible working branch explicitly. This protects the
      // operational screen when a browser has a stale scope cache or when a
      // reverse proxy drops custom headers.
      const urlBranch = typeof window === "undefined" ? "" : new URL(window.location.href).searchParams.get("branchId") || "";
      const path = urlBranch ? `/orders/live?branchId=${encodeURIComponent(urlBranch)}` : "/orders/live";
      const r=await adminApi<{orders:AdminLiveOrder[]}>(path);
      if(sequence===requestSequence.current){setOrders(Array.isArray(r.orders) ? r.orders : []); setError("");}
    } catch(e) { if(sequence===requestSequence.current)setError(e instanceof Error?e.message:"Could not load live orders"); }
  },[]);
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
        {expanded===o.id&&<AdminOrderDetail orderId={o.id} onChanged={()=>void load()}/>}
      </div>)}
    </div>}
  </WorkspacePage>;
}

type AdminOrderEvent = { event:string; actorType:string; at:string; metadata:unknown };
type AdminOrderDetailOrder = { id:string; status:string; pickupOtp?:string|null; deliveryPartner?:{id:string;name:string}|null; deliveryAddress?:{latitude?:number;longitude?:number;house?:string;street?:string;area?:string;city?:string}|null };
function AdminOrderDetail({orderId,onChanged}:{orderId:string;onChanged?:()=>void}){
  const [detail,setDetail]=useState<{order:AdminOrderDetailOrder;events:AdminOrderEvent[];tracking:{latitude:number;longitude:number;updatedAt:string;partnerPhone:string|null}|null}|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [partners,setPartners]=useState<PhonePartner[]>([]);
  const [partnersLoaded,setPartnersLoaded]=useState(false);
  const [assignId,setAssignId]=useState("");
  const detailRequestSequence=useRef(0);
  const reload=useCallback(async()=>{const sequence=++detailRequestSequence.current;try{const latest=await adminApi<{order:AdminOrderDetailOrder;events:AdminOrderEvent[];tracking:{latitude:number;longitude:number;updatedAt:string;partnerPhone:string|null}|null}>(`/orders/${orderId}/detail`);if(sequence===detailRequestSequence.current)setDetail(latest);}catch(e){if(sequence===detailRequestSequence.current)setError(e instanceof Error?e.message:"Could not load this order");}},[orderId]);
  useEffect(()=>{let cancelled=false;void reload();const refreshTimer=setInterval(()=>void reload(),4000);adminApi<{partners:PhonePartner[]}>("/partners").then((r)=>{if(!cancelled)setPartners(r.partners);}).catch((e)=>{if(!cancelled)setError(e instanceof Error?e.message:"Could not load delivery partners");}).finally(()=>{if(!cancelled)setPartnersLoaded(true);});return()=>{cancelled=true;clearInterval(refreshTimer);detailRequestSequence.current++;};},[reload]);
  const reassign=async()=>{setBusy(true);try{await adminApi(`/orders/${orderId}/reassign-partner`,{method:"POST"});reload();onChanged?.();}catch(e){setError(e instanceof Error?e.message:"Could not reassign");}finally{setBusy(false);}};
  const assign=async()=>{if(!assignId)return;setBusy(true);try{await adminApi(`/orders/${orderId}/assign-partner`,{method:"POST",body:JSON.stringify({partnerId:assignId})});setAssignId("");reload();onChanged?.();}catch(e){setError(e instanceof Error?e.message:"Could not assign partner");}finally{setBusy(false);}};
  const transition=async(to:string)=>{setBusy(true);setError("");try{const response=await fetch(adminScopedPath("/api/goocart"),{method:"POST",headers:adminScopeHeaders({"content-type":"application/json"}),body:JSON.stringify({action:"order.transition",id:orderId,to})});const result=await response.json() as ApiResult;if(!result.success)throw new Error(result.error?.message||"Could not update order");await reload();onChanged?.();}catch(e){setError(e instanceof Error?e.message:"Could not update order");}finally{setBusy(false);}};
  const cancelOrder=async()=>{if(!confirm("Cancel this order?"))return;setBusy(true);try{await fetch(adminScopedPath(`/api/v1/orders/${orderId}/cancel`),{method:"POST",headers:adminScopeHeaders({"content-type":"application/json"}),body:JSON.stringify({reason:"Admin override"})});reload();onChanged?.();}catch(e){setError(e instanceof Error?e.message:"Could not cancel");}finally{setBusy(false);}};

  if(error&&!detail)return <div className="order-detail"><p className="auth-error">{error}</p></div>;
  if(!detail)return <div className="order-detail"><p className="muted-note">Loading order detail…</p></div>;
  const addr=detail.order.deliveryAddress;
  const available=partners.filter((p)=>partnerCanAccept(p,"FOOD"));
  const assignmentNeedsRepair=detail.order.status==="DELIVERY_PARTNER_ASSIGNED"&&!detail.order.deliveryPartner;
  const canAssign=!detail.order.deliveryPartner&&(detail.order.status==="READY_FOR_PICKUP"||assignmentNeedsRepair);
  const next=nextAdminOrderAction({id:orderId,reference:"",service:"Food",vendor:"",vendor_id:"",customer:"",customer_id:"",partner:null,partner_id:null,status:detail.order.status,total:0,details:{},created_at:"",updated_at:""});
  return <div className="order-detail">
    {error&&<p className="auth-error">{error}</p>}
    <div className="order-detail-grid">
      <div>
        <h4>Timeline</h4>
        <ul className="event-list">{detail.events.map((e,i)=><li key={i}><b>{label(e.event)}</b><small>{e.actorType} • {new Date(e.at).toLocaleTimeString()}</small></li>)}</ul>
      </div>
      <div>
        <h4>Drop address</h4>
        {addr?<p className="muted-note">{[addr.house,addr.street,addr.area,addr.city].filter(Boolean).join(", ")||"Saved on order"}{typeof addr.latitude==="number"&&typeof addr.longitude==="number"?<><br/>Map pin: {addr.latitude.toFixed(5)}, {addr.longitude.toFixed(5)}</>:null}</p>:<p className="muted-note">No delivery address on this order.</p>}
        <h4>Live tracking</h4>
        {detail.tracking?<p className="muted-note">Lat {detail.tracking.latitude.toFixed(4)}, Lng {detail.tracking.longitude.toFixed(4)}<br/>Updated {new Date(detail.tracking.updatedAt).toLocaleTimeString()}{detail.tracking.partnerPhone?<><br/>Phone: {detail.tracking.partnerPhone}</>:null}</p>:<p className="muted-note">No delivery partner GPS yet.</p>}
        {next&&detail.order.status!=="READY_FOR_PICKUP"&&<div className="team-member-actions"><button className="primary" disabled={busy} onClick={()=>void transition(next.to)}>{busy?"Updating…":next.label}</button></div>}
        {detail.order.pickupOtp&&<p className="muted-note"><b>Pickup OTP:</b> {detail.order.pickupOtp} · Share with the delivery partner at handoff.</p>}
        {canAssign&&<p className="muted-note">Choose an approved, online rider with no active delivery. The partner receives the assignment in the Partner app.</p>}
        {canAssign&&<div style={{marginTop:10}}>
          <label>Assign available rider
            <select value={assignId} onChange={(e)=>setAssignId(e.target.value)}>
              <option value="">{available.length?"Select rider…":"No approved, online and available riders"}</option>
              {available.map((p)=><option key={p.id} value={p.id}>{p.name}{p.phone?` · ${p.phone}`:""}</option>)}
            </select>
          </label>
          <button className="primary" style={{marginTop:8}} disabled={busy||!assignId} onClick={()=>void assign()}>Assign rider</button>
          {partnersLoaded&&!available.length&&<p className="muted-note">No eligible riders found. A rider must be active, approved, online, and not busy with another delivery.</p>}
        </div>}
        {assignmentNeedsRepair&&<p className="auth-error">This order is marked assigned, but no rider is linked. Select an eligible rider below or notify nearby partners to repair the assignment.</p>}
        {!detail.order.deliveryPartner&&!canAssign&&<p className="muted-note">Rider assignment is available after the restaurant marks the order ready for pickup. Current order status: {label(detail.order.status)}.</p>}
        <div className="team-member-actions">
          {(detail.order.deliveryPartner||detail.order.status==="READY_FOR_PICKUP"||assignmentNeedsRepair)&&<button className="secondary" disabled={busy} onClick={()=>void reassign()}>{detail.order.deliveryPartner?"Reassign delivery partner":"Notify nearby partners"}</button>}
          <button className="secondary danger-text" disabled={busy} onClick={()=>void cancelOrder()}>Cancel order</button>
        </div>
      </div>
    </div>
  </div>;
}

type AdminPricingSettings = { deliveryFee:number; deliveryBaseKm:number; deliveryBaseFee:number; deliveryAdditionalPerKm:number; platformFee:number; taxRatePercent:number; restaurantDiscountThreshold:number; restaurantDiscountAmount:number; vendorCommissionPercent:number; deliveryPartnerPayout:number; defaultDeliveryPayoutPercent:number };
type AdminCoupon = { id:string; code:string; title:string; description:string; service?:string; type:"PERCENT"|"FLAT"|"FREE_DELIVERY"|"FREE_ITEM"|"FIXED_FARE"|"FREE_SUBSCRIPTION"; value:number; minOrder:number; maxDiscount:number|null; active:boolean; targetRestaurantIds?:string[]; targetFoodItemIds?:string[]; targetProductIds?:string[]; showOnHome:boolean };
type AdminServicePricing = { service:"Bike Taxi"|"Parcel"; baseFare:number; perKm:number; platformFee:number; partnerPayoutPercent:number };
type BannerServiceKey = "FOOD"|"GROCERY"|"VEGETABLES"|"MART"|"MEDICINE"|"BIKE_TAXI"|"PARCEL";
type BannerDealType = "NONE"|"PERCENT_OFF"|"FLAT_OFF"|"FREE_DELIVERY"|"BUY_X_GET_Y"|"FOOD_GIFT_TIERS";
type AdminFoodGift = {restaurantId:string;foodItemId:string;variantKey:string|null};
type AdminFoodGiftTier = {minimumOrder:number;bottleSizeMl:250|500|1000;gifts:AdminFoodGift[]};
const DEFAULT_FOOD_GIFT_TIERS:AdminFoodGiftTier[] = [
  {minimumOrder:399,bottleSizeMl:250,gifts:[]},
  {minimumOrder:699,bottleSizeMl:500,gifts:[]},
  {minimumOrder:999,bottleSizeMl:1000,gifts:[]},
];
type AdminBannerOfferItem = { productId:string; price:number; quantity:number; unit:string };
type BannerOfferFormItem = { productId:string; price:string; quantity:string; unit:string };
type AdminBanner = { id:string; service:BannerServiceKey; imageUrl:string; title:string; subtitle:string; linkType:"NONE"|"RESTAURANT"|"SERVICE"|"PRODUCTS"; linkTargetId:string|null; productIds?:string[]; offerItems?:AdminBannerOfferItem[]; giftRestaurantIds?:string[]; dealType?:BannerDealType; giftTiers?:AdminFoodGiftTier[]; dealValue?:number; buyQty?:number; getQty?:number; dealLabel?:string; maxCustomers?:number; claimsCount?:number; remainingCustomers?:number|null; endsAt?:string|null; offerOpen?:boolean; active:boolean; sortOrder:number };
const BANNER_DEAL_PRESETS:{value:string;label:string;dealType:BannerDealType;dealValue?:number;buyQty?:number;getQty?:number}[] = [
  {value:"NONE",label:"No extra discount (items only)",dealType:"NONE"},
  {value:"FREE_DELIVERY",label:"Free delivery",dealType:"FREE_DELIVERY"},
  {value:"PERCENT_OFF",label:"Percentage off (set % below)",dealType:"PERCENT_OFF",dealValue:10},
  {value:"FLAT_OFF",label:"Flat ₹ off (set amount below)",dealType:"FLAT_OFF",dealValue:50},
  {value:"B1G1",label:"Buy 1 Get 1",dealType:"BUY_X_GET_Y",buyQty:1,getQty:1},
  {value:"B2G1",label:"Buy 2 Get 1",dealType:"BUY_X_GET_Y",buyQty:2,getQty:1},
  {value:"CUSTOM_BXGY",label:"Custom Buy X Get Y",dealType:"BUY_X_GET_Y",buyQty:3,getQty:1},
];
function bannerDealPresetValue(b?:AdminBanner):string{
  if(!b?.dealType||b.dealType==="NONE")return "NONE";
  if(b.dealType==="FREE_DELIVERY")return "FREE_DELIVERY";
  if(b.dealType==="PERCENT_OFF")return "PERCENT_OFF";
  if(b.dealType==="FLAT_OFF")return "FLAT_OFF";
  if(b.dealType==="BUY_X_GET_Y"&&b.buyQty===1&&b.getQty===1)return "B1G1";
  if(b.dealType==="BUY_X_GET_Y"&&b.buyQty===2&&b.getQty===1)return "B2G1";
  if(b.dealType==="BUY_X_GET_Y")return "CUSTOM_BXGY";
  return "NONE";
}
type AdminProductOption = { id:string; name:string; service:string; price:number; stock:number; unit?:string|null; variants?:{key:string;name:string;unit?:string;price:number}[]; imageUrl?:string|null };
function defaultBannerOfferItem(product:AdminProductOption):BannerOfferFormItem{
  const rawUnit=String(product.unit??"").trim();
  const match=rawUnit.match(/^(\d+(?:\.\d+)?)\s*(.*)$/);
  return {productId:product.id,price:String(product.price),quantity:match?.[1]??"1",unit:match?.[2]?.trim()||rawUnit||"kg"};
}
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
type AdminFoodItemOption = { id:string; name:string; price:number; restaurantId:string; restaurantName:string; veg:boolean; available?:boolean; variants?:{key:string;name:string;price:number}[] };
type AdminSupportTicket = { id:string; ticketNumber:string; customerId:string; customerName:string; customerContact:string; orderId:string|null; orderNumber:string|null; orderStatus:string|null; category:string; subject:string; message:string; status:"OPEN"|"IN_PROGRESS"|"RESOLVED"|"CLOSED"; createdAt:string; updatedAt:string };

type FinanceData = {
  summary:{recognizedOrders:number;pendingOrders:number;cancelledOrders:number;customerRevenue:number;merchandiseValue:number;discounts:number;taxes:number;platformGrossRevenue:number;platformNetRevenue:number;vendorPayable:number;vendorPaid:number;vendorPending:number;partnerPayable:number;legacyEstimatedOrders:number};
  byService:{service:string;orders:number;customerRevenue:number;platformNetRevenue:number;vendorPayable:number;partnerPayout:number}[];
  vendorSettlements:{vendorId:string;vendorName:string;orders:number;grossFoodSales:number;commission:number;payable:number;paid:number;pending:number}[];
};
type AdminPartnerSettlementSummary={partnerId:string;partnerName:string;deliveryPayoutPercent:number;settlementFrequency:FinanceSettlementFrequency;deliveries:number;earned:number;paid:number;pending:number};
type AdminPartnerSettlementOrder={source:"FOOD"|"STORE"|"SERVICE";orderId:string;orderNumber:string;deliveredAt:string;distanceKm:number;deliveryFee:number;payoutPercent:number;payable:number;paid:number;pending:number};
type AdminPartnerSettlementDetail={partner:{id:string;name:string;deliveryPayoutPercent:number;settlementFrequency:FinanceSettlementFrequency};orders:AdminPartnerSettlementOrder[];payouts:{id:string;frequency:FinanceSettlementFrequency;periodKey:string;amount:number;paymentMethod:string;paymentReference:string|null;notes:string;paidAt:string;deliveries:number}[];totals:{deliveryFees:number;earned:number;paid:number;pending:number}};

function AdminFinance(){
  const [data,setData]=useState<FinanceData|null>(null);
  const [partnerAccounts,setPartnerAccounts]=useState<AdminPartnerSettlementSummary[]>([]);
  const [error,setError]=useState("");
  const [selectedVendor,setSelectedVendor]=useState<{id:string;name:string}|null>(null);
  const [selectedPartner,setSelectedPartner]=useState<{id:string;name:string}|null>(null);
  const load=useCallback(async()=>{try{const [result,partnerResult]=await Promise.all([adminApi<FinanceData>("/finance"),adminApi<{partners:AdminPartnerSettlementSummary[]}>("/finance/partner-settlements").catch(()=>({partners:[]}))]);setData(result);setPartnerAccounts(partnerResult.partners);setError("");}catch(e){setError(e instanceof Error?e.message:"Could not calculate finance");}},[]);
  useEffect(()=>{const initial=setTimeout(()=>void load(),0);return()=>clearTimeout(initial);},[load]);
  if(!data)return <WorkspacePage eyebrow="FINANCE LEDGER" title="Platform finance" copy="Review platform money and manage vendor payouts from this screen."><Empty title={error?"Finance unavailable":"Calculating…"} copy={error||"Reading order settlement records."}/></WorkspacePage>;
  const s=data.summary;
  return <WorkspacePage eyebrow="FINANCE LEDGER" title="Finance & vendor payouts" copy="Track completed order money, vendor commissions, pending balances, and payments recorded by Admin.">
    {error&&<p className="auth-error">{error}</p>}
    <div className="finance-intro"><span className="finance-intro-icon">₹</span><div><b>Admin payout control</b><p>Record each payment after you send it to the vendor. Recording updates the pending balance and creates an audit history; it does not send a bank or UPI transfer.</p></div><button className="secondary" onClick={()=>void load()}>Refresh figures</button></div>
    <Kpis items={[[money(s.vendorPending),"Vendor balance due","Net item earnings not yet paid"],[money(s.vendorPaid),"Vendor payments recorded","Admin payment entries"],[money(s.platformNetRevenue),"Net platform revenue","After delivery partner payouts"],[money(s.customerRevenue),"Customer revenue",`${s.recognizedOrders} completed orders`]]}/>
    <div className="finance-breakdown">
      <div className="finance-section-heading"><div><small>PLATFORM ACCOUNTING</small><h2>Money overview</h2></div><p>Completed orders only</p></div>
      <div className="stat-list">
      {[["Merchandise value",money(s.merchandiseValue)],["Discounts funded",money(s.discounts)],["Taxes collected",money(s.taxes)],["Gross platform revenue",money(s.platformGrossRevenue)],["Pending orders",String(s.pendingOrders)],["Cancelled orders",String(s.cancelledOrders)]].map((row)=><article key={row[0]}><span>{row[0]}</span><strong>{row[1]}</strong></article>)}
      </div>
    </div>
    {s.legacyEstimatedOrders>0&&<p className="muted-note">{s.legacyEstimatedOrders} older food order{s.legacyEstimatedOrders===1?" uses":"s use"} the current commission rule because it predates settlement snapshots. New orders are exact.</p>}
    <section className="finance-section"><div className="finance-section-heading"><div><small>SERVICE BREAKDOWN</small><h2>Revenue by service</h2></div></div>
      <div className="finance-service-grid">{data.byService.map((row)=><article className="finance-service-card" key={row.service}><div><span className="finance-service-icon">{row.service[0]}</span><div><b>{row.service}</b><small>{row.orders} completed orders</small></div></div><dl><dt>Customer total</dt><dd>{money(row.customerRevenue)}</dd><dt>Vendor payable</dt><dd>{money(row.vendorPayable)}</dd><dt>Partner payout</dt><dd>{money(row.partnerPayout)}</dd><dt>Platform net</dt><dd>{money(row.platformNetRevenue)}</dd></dl></article>)}</div>
    </section>
    <section className="finance-section"><div className="finance-section-heading"><div><small>RESTAURANT ACCOUNTS</small><h2>Vendor balances</h2><p>Choose a vendor to review orders, set a payout period, and record payment details.</p></div></div>
    {!data.vendorSettlements.length?<p className="finance-empty">No completed food orders are ready for settlement.</p>:<div className="finance-vendor-list">{data.vendorSettlements.map((row)=><article className="finance-vendor-card" key={row.vendorId}><div className="finance-vendor-name"><i>{row.vendorName[0]||"V"}</i><span><b>{row.vendorName}</b><small>{row.orders} delivered orders</small></span></div><div className="finance-vendor-stat"><small>Item sales</small><b>{money(row.grossFoodSales)}</b></div><div className="finance-vendor-stat"><small>Commission</small><b>{money(row.commission)}</b></div><div className="finance-vendor-stat"><small>Paid</small><b>{money(row.paid)}</b></div><div className="finance-vendor-stat finance-due"><small>Pending payout</small><b>{money(row.pending)}</b></div><button className="primary" onClick={()=>setSelectedVendor({id:row.vendorId,name:row.vendorName})}>Manage payouts</button></article>)}</div>}
    </section>
    <section className="finance-section"><div className="finance-section-heading"><div><small>DELIVERY PARTNER ACCOUNTS</small><h2>Partner earnings and payouts</h2><p>Review delivery fees, each partner’s configured share, daily or weekly balances, and record payments.</p></div></div>
    {!partnerAccounts.length?<p className="finance-empty">No completed partner deliveries are ready for settlement.</p>:<div className="finance-vendor-list">{partnerAccounts.map((row)=><article className="finance-vendor-card" key={row.partnerId}><div className="finance-vendor-name"><i>{row.partnerName[0]||"P"}</i><span><b>{row.partnerName}</b><small>{row.deliveries} completed deliveries · {row.deliveryPayoutPercent}% share · {row.settlementFrequency.replaceAll("_"," ")}</small></span></div><div className="finance-vendor-stat"><small>Earned</small><b>{money(row.earned)}</b></div><div className="finance-vendor-stat"><small>Paid</small><b>{money(row.paid)}</b></div><div className="finance-vendor-stat finance-due"><small>Pending payout</small><b>{money(row.pending)}</b></div><button className="primary" onClick={()=>setSelectedPartner({id:row.partnerId,name:row.partnerName})}>Manage payouts</button></article>)}</div>}
    </section>
    {selectedPartner&&<PartnerSettlementPanel partner={selectedPartner} onClose={()=>setSelectedPartner(null)} onSaved={()=>void load()}/>}
    {selectedVendor&&<VendorSettlementPanel vendor={selectedVendor} onClose={()=>setSelectedVendor(null)} onSaved={()=>void load()}/>}
  </WorkspacePage>;
}

type FinanceSettlementFrequency="PER_ORDER"|"DAILY"|"WEEKLY";
type FinanceSettlementOrder={orderId:string;orderNumber:string;deliveredAt:string;merchandiseValue:number;discounts:number;commissionPercent:number;commission:number;payable:number;paid:number;pending:number;estimated:boolean};
type FinanceSettlementPayout={id:string;frequency:FinanceSettlementFrequency;periodKey:string;payoutAmount:number;paymentMethod:string;paymentReference:string|null;notes:string;paidAt:string;orderAllocations:{orderId:string;orderNumber:string;amount:number}[]};
type FinanceSettlementDetail={vendor:{id:string;name:string;commissionPercent:number;settlementFrequency:FinanceSettlementFrequency};orders:FinanceSettlementOrder[];payouts:FinanceSettlementPayout[];totals:{merchandiseValue:number;discounts:number;commission:number;payable:number;paid:number;pending:number}};
function financeSettlementPeriodKey(iso:string,frequency:FinanceSettlementFrequency,orderNumber:string){
  if(frequency==="PER_ORDER")return orderNumber;
  const shifted=new Date(new Date(iso).getTime()+5.5*60*60*1000);shifted.setUTCHours(0,0,0,0);
  if(frequency==="DAILY")return shifted.toISOString().slice(0,10);
  const weekday=shifted.getUTCDay();shifted.setUTCDate(shifted.getUTCDate()-((weekday+6)%7)+7);return shifted.toISOString().slice(0,10);
}
function VendorSettlementPanel({vendor,onClose,onSaved}:{vendor:{id:string;name:string};onClose:()=>void;onSaved:()=>void}){
  const [data,setData]=useState<FinanceSettlementDetail|null>(null);const [frequency,setFrequency]=useState<FinanceSettlementFrequency>("WEEKLY");const [periodKey,setPeriodKey]=useState("");const [amount,setAmount]=useState("");const [paymentMethod,setPaymentMethod]=useState("BANK_TRANSFER");const [paymentReference,setPaymentReference]=useState("");const [notes,setNotes]=useState("");const [busy,setBusy]=useState(false);const [error,setError]=useState("");const [saved,setSaved]=useState("");
  const load=useCallback(async()=>{try{const result=await adminApi<FinanceSettlementDetail>(`/finance/settlements/${vendor.id}`);setData(result);setFrequency(result.vendor.settlementFrequency);setError("");}catch(e){setError(e instanceof Error?e.message:"Could not load vendor settlements.");}},[vendor.id]);
  useEffect(()=>{const timer=setTimeout(()=>void load(),0);return()=>clearTimeout(timer);},[load]);
  const available=data?.orders.filter((row)=>row.pending>0)??[];
  const groups=new Map<string,FinanceSettlementOrder[]>();for(const row of available){const key=financeSettlementPeriodKey(row.deliveredAt,frequency,row.orderNumber);groups.set(key,[...(groups.get(key)??[]),row]);}
  const periodOptions=[...groups.keys()].sort((a,b)=>b.localeCompare(a));
  const selectedKey=periodOptions.includes(periodKey)?periodKey:(periodOptions[0]??"");
  const selectedRows=groups.get(selectedKey)??[];const due=selectedRows.reduce((sum,row)=>sum+row.pending,0);
  useEffect(()=>{const timer=setTimeout(()=>{setPeriodKey("");setAmount("");},0);return()=>clearTimeout(timer);},[frequency,vendor.id]);
  useEffect(()=>{const timer=setTimeout(()=>{if(due>0)setAmount(String(due));else setAmount("");},0);return()=>clearTimeout(timer);},[selectedKey,due]);
  const record=async()=>{if(!selectedRows.length||!amount)return;setBusy(true);setError("");setSaved("");try{const response=await adminApi<{settlement:{payoutAmount:number}}>("/finance/settlements",{method:"POST",body:JSON.stringify({vendorId:vendor.id,frequency,orderIds:selectedRows.map((row)=>row.orderId),amount:Number(amount),paymentMethod,paymentReference,notes})});setSaved(`Recorded ${money(response.settlement.payoutAmount)} payment for ${vendor.name}.`);setPeriodKey("");await load();onSaved();}catch(e){setError(e instanceof Error?e.message:"Could not record vendor payment.");}finally{setBusy(false);}};
  return <section className="finance-vendor-detail">
    <div className="finance-detail-head"><div><small>VENDOR ACCOUNT</small><h2>{vendor.name}</h2><p>Review net item earnings and record payments for delivered orders.</p></div><button className="secondary" onClick={onClose}>Close account</button></div>
    {error&&<p className="auth-error">{error}</p>}{saved&&<p className="success-message">{saved}</p>}
    {!data?<p className="muted-note">Loading vendor settlement records…</p>:<>
      <Kpis items={[[money(data.totals.pending),"Pending payout","Net amount still due"],[money(data.totals.payable),"Net vendor earnings","After discounts and commission"],[money(data.totals.commission),"Goocart commission",`${data.vendor.commissionPercent}% on item value before discounts`],[money(data.totals.paid),"Payments recorded","Admin payment entries"]]}/>
      <div className="finance-calculation"><div><small>HOW PAYOUT IS CALCULATED</small><p><b>Item value</b> − discounts − commission = vendor net earnings</p><span>Commission is calculated on item value before discounts. Delivery fees, taxes, and customer charges are excluded.</span></div><strong>{data.vendor.commissionPercent}%<small>commission rate</small></strong></div>
      <section className="finance-payment-box"><div className="finance-section-heading"><div><small>ADMIN ACTION</small><h3>Record a vendor payment</h3><p>Select an unpaid order, day, or week. A partial payment reduces the balance by the amount entered.</p></div></div>
      <div className="auth-form inline-form finance-payment-form">
        <label>Settlement type<select value={frequency} onChange={(e)=>setFrequency(e.target.value as FinanceSettlementFrequency)}><option value="PER_ORDER">Per order</option><option value="DAILY">Daily</option><option value="WEEKLY">Weekly</option></select></label>
        <label>{frequency==="PER_ORDER"?"Order":frequency==="DAILY"?"Business day (IST)":"Business week (IST)"}<select value={selectedKey} onChange={(e)=>setPeriodKey(e.target.value)}><option value="">No pending balance</option>{periodOptions.map((key)=><option key={key} value={key}>{key}{frequency!=="PER_ORDER"?` · ${money(groups.get(key)?.reduce((sum,row)=>sum+row.pending,0)??0)} due`:""}</option>)}</select></label>
        <label>Amount paid (₹)<input type="number" min="0.01" max={due} step="0.01" value={amount} onChange={(e)=>setAmount(e.target.value)}/><small>Maximum due for this selection: {money(due)}</small></label>
        <label>Payment method<select value={paymentMethod} onChange={(e)=>setPaymentMethod(e.target.value)}><option value="BANK_TRANSFER">Bank transfer</option><option value="UPI">UPI</option><option value="CASH">Cash</option><option value="OTHER">Other</option></select></label>
        <label>Transaction reference<input value={paymentReference} onChange={(e)=>setPaymentReference(e.target.value)} placeholder="UTR / UPI reference (optional)"/></label>
        <label>Admin note<input value={notes} onChange={(e)=>setNotes(e.target.value)} placeholder="Optional payment note"/></label>
        {selectedRows.some((row)=>row.estimated)&&<p className="muted-note">Some selected orders predate stored settlement snapshots. Their commission and payout are estimated using the current vendor commission rate; check the order records before paying.</p>}
        <div className="finance-payment-confirm"><span><small>Pending after this entry</small><b>{money(Math.max(0,due-(Number(amount)||0)))}</b></span><button className="primary" disabled={busy||!selectedRows.length||Number(amount)<=0||Number(amount)>due} onClick={()=>void record()}>{busy?"Recording payment…":"Save payment record"}</button></div>
        <p className="finance-payment-note">Save this after completing the transfer outside Goocart. This records the payment and updates the vendor’s pending balance; no money is transferred by this action.</p>
      </div></section>
      <section className="finance-section"><div className="finance-section-heading"><div><small>ORDER LEDGER</small><h3>Delivered order earnings</h3><p>Vendor-facing values only: item value, discounts, commission, and payout.</p></div></div>
      {!data.orders.length?<p className="finance-empty">No delivered orders found for this vendor.</p>:<div className="finance-table-wrap"><table className="finance-table"><thead><tr><th>Order</th><th>Delivered</th><th>Item value</th><th>Discounts</th><th>Commission</th><th>Net payout</th><th>Paid</th><th>Pending</th></tr></thead><tbody>{data.orders.map((row)=><tr key={row.orderId}><td><b>{row.orderNumber}</b>{row.estimated&&<small>Estimated</small>}</td><td>{new Date(row.deliveredAt).toLocaleDateString("en-IN")}</td><td>{money(row.merchandiseValue)}</td><td>{money(row.discounts)}</td><td>{money(row.commission)}<small>{row.commissionPercent}%</small></td><td><b>{money(row.payable)}</b></td><td>{money(row.paid)}</td><td className={row.pending>0?"finance-pending-value":"finance-paid-value"}>{money(row.pending)}</td></tr>)}</tbody></table></div>}
      </section>
      <section className="finance-section"><div className="finance-section-heading"><div><small>AUDIT HISTORY</small><h3>Payments recorded by Admin</h3><p>Each entry shows the amount, period, payment method, reference, and affected orders.</p></div></div>
      {!data.payouts.length?<p className="finance-empty">No vendor payments have been recorded yet.</p>:<div className="finance-payment-history">{data.payouts.map((payout)=><article key={payout.id}><span className="finance-history-icon">₹</span><div className="finance-history-main"><b>{money(payout.payoutAmount)} paid</b><small>{payout.frequency.replaceAll("_"," ")} · {new Date(payout.paidAt).toLocaleString("en-IN")} · {payout.orderAllocations.length} order{payout.orderAllocations.length===1?"":"s"}</small>{payout.paymentReference&&<small>Reference: {payout.paymentReference}</small>}{payout.notes&&<small>Note: {payout.notes}</small>}</div><span className="finance-method">{payout.paymentMethod.replaceAll("_"," ")}</span></article>)}</div>}
      </section>
    </>}
  </section>;
}

function PartnerSettlementPanel({partner,onClose,onSaved}:{partner:{id:string;name:string};onClose:()=>void;onSaved:()=>void}){
  const [data,setData]=useState<AdminPartnerSettlementDetail|null>(null);const [frequency,setFrequency]=useState<FinanceSettlementFrequency>("WEEKLY");const [periodKey,setPeriodKey]=useState("");const [selected,setSelected]=useState<string[]>([]);const [amount,setAmount]=useState("");const [paymentMethod,setPaymentMethod]=useState("BANK_TRANSFER");const [paymentReference,setPaymentReference]=useState("");const [notes,setNotes]=useState("");const [busy,setBusy]=useState(false);const [error,setError]=useState("");
  const load=useCallback(async()=>{try{const result=await adminApi<AdminPartnerSettlementDetail>(`/finance/partner-settlements/${partner.id}`);setData(result);setFrequency(result.partner.settlementFrequency);setError("");}catch(e){setError(e instanceof Error?e.message:"Could not load partner settlements.");}},[partner.id]);
  useEffect(()=>{const timer=setTimeout(()=>void load(),0);return()=>clearTimeout(timer);},[load]);
  const pendingRows=data?.orders.filter((row)=>row.pending>0)??[];
  const keyFor=(row:AdminPartnerSettlementOrder)=>financeSettlementPeriodKey(row.deliveredAt,frequency,row.orderNumber);
  const periods=[...new Set(pendingRows.map(keyFor))].sort().reverse();
  const selectedRows=pendingRows.filter((row)=>keyFor(row)===periodKey&&selected.includes(`${row.source}:${row.orderId}`));
  const due=selectedRows.reduce((sum,row)=>sum+row.pending,0);
  const selectPeriod=(key:string)=>{setPeriodKey(key);setSelected([]);setAmount("");};
  const save=async()=>{if(!selectedRows.length)return;setBusy(true);setError("");try{await adminApi("/finance/partner-settlements",{method:"POST",body:JSON.stringify({partnerId:partner.id,frequency,allocations:selectedRows.map((row)=>({source:row.source,orderId:row.orderId})),amount:amount===""?due:Number(amount),paymentMethod,paymentReference,notes})});setSelected([]);setAmount("");await load();onSaved();}catch(e){setError(e instanceof Error?e.message:"Could not record this partner payment.");}finally{setBusy(false);}};
  return <section className="finance-payment-box"><div className="finance-section-heading"><div><small>PARTNER SETTLEMENT ACCOUNT</small><h2>{partner.name}</h2><p>Partner share: {data?.partner.deliveryPayoutPercent??"—"}% of delivery fees · {data?.partner.settlementFrequency.replaceAll("_"," ")??"—"} settlement schedule.</p></div><button className="secondary" onClick={onClose}>Close</button></div>
    {error&&<p className="auth-error">{error}</p>}{!data?<Empty title="Loading partner account…" copy="Fetching completed deliveries and payment records."/>:<>
      <Kpis items={[[money(data.totals.deliveryFees),"Delivery fees","Customer delivery charges"],[money(data.totals.earned),"Partner earnings","Configured share of delivery fees"],[money(data.totals.paid),"Payments recorded","Admin payout entries"],[money(data.totals.pending),"Pending balance","Still payable to this partner"]]}/>
      <div className="auth-form inline-form finance-payment-form"><label>Settlement type<select value={frequency} onChange={(e)=>{setFrequency(e.target.value as FinanceSettlementFrequency);setPeriodKey("");setSelected([]);setAmount("");}}><option value="PER_ORDER">Per order</option><option value="DAILY">Daily</option><option value="WEEKLY">Weekly</option></select></label><label>{frequency==="PER_ORDER"?"Delivery":frequency==="DAILY"?"Business day (IST)":"Business week (IST)"}<select value={periodKey} onChange={(e)=>selectPeriod(e.target.value)}><option value="">Choose pending delivery period</option>{periods.map((key)=><option key={key} value={key}>{key}</option>)}</select></label>
        <label>Amount paid (₹)<input type="number" min="0.01" max={due} step="0.01" value={amount} onChange={(e)=>setAmount(e.target.value)}/><small>Maximum due for selected deliveries: {money(due)}</small></label><label>Payment method<select value={paymentMethod} onChange={(e)=>setPaymentMethod(e.target.value)}><option value="BANK_TRANSFER">Bank transfer</option><option value="UPI">UPI</option><option value="CASH">Cash</option><option value="OTHER">Other</option></select></label><label>Transaction reference<input value={paymentReference} onChange={(e)=>setPaymentReference(e.target.value)} placeholder="UTR / UPI reference (optional)"/></label><label>Admin note<input value={notes} onChange={(e)=>setNotes(e.target.value)} placeholder="Optional payment note"/></label>
        {periodKey&&<div className="finance-table-wrap"><table className="finance-table"><thead><tr><th>Select</th><th>Delivery</th><th>Date</th><th>Fee</th><th>Share</th><th>Earned</th><th>Paid</th><th>Pending</th></tr></thead><tbody>{pendingRows.filter((row)=>keyFor(row)===periodKey).map((row)=>{const id=`${row.source}:${row.orderId}`;return <tr key={id}><td><input aria-label={`Select ${row.orderNumber}`} type="checkbox" checked={selected.includes(id)} onChange={(e)=>setSelected((current)=>e.target.checked?[...current,id]:current.filter((value)=>value!==id))}/></td><td><b>{row.orderNumber}</b><small>{row.source}</small></td><td>{new Date(row.deliveredAt).toLocaleDateString("en-IN")}</td><td>{money(row.deliveryFee)}</td><td>{row.payoutPercent}%</td><td>{money(row.payable)}</td><td>{money(row.paid)}</td><td className="finance-pending-value">{money(row.pending)}</td></tr>;})}</tbody></table></div>}
        <div className="finance-payment-confirm"><span><small>Pending after this entry</small><b>{money(Math.max(0,due-(Number(amount)||0)))}</b></span><button className="primary" disabled={busy||!selectedRows.length||Number(amount)<=0||Number(amount)>due} onClick={()=>void save()}>{busy?"Recording payment…":"Save partner payment"}</button></div><p className="finance-payment-note">Record this after completing the transfer outside Goocart. Saving updates the partner’s outstanding delivery balance; it does not transfer money.</p>
      </div>
      <section className="finance-section"><div className="finance-section-heading"><div><small>PAYMENT HISTORY</small><h3>Admin payments recorded</h3></div></div>{!data.payouts.length?<p className="finance-empty">No partner payments recorded yet.</p>:<div className="finance-payment-history">{data.payouts.map((payout)=><article key={payout.id}><span className="finance-history-icon">₹</span><div className="finance-history-main"><b>{money(payout.amount)} paid</b><small>{payout.frequency.replaceAll("_"," ")} · {new Date(payout.paidAt).toLocaleString("en-IN")} · {payout.deliveries} deliveries</small>{payout.paymentReference&&<small>Reference: {payout.paymentReference}</small>}{payout.notes&&<small>{payout.notes}</small>}</div><span className="finance-method">{payout.paymentMethod.replaceAll("_"," ")}</span></article>)}</div>}</section>
    </>}
  </section>;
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

function AdminCouponsPage(){
  return <div className="coupons-page-shell"><CouponsStudio/></div>;
}

function AdminDiscounts(){
  return <WorkspacePage eyebrow="MONEY & PROMOTIONS" title="Discounts & Pricing" copy="Platform fees, ride pricing, and restaurant spend thresholds. Create category coupons from the Coupons page.">
    <div className="discounts-screen">
      <PricingSettingsPanel/>
      <ServicePricingPanel/>
      <div className="discount-panel"><div className="discount-panel-heading"><span className="discount-icon">%</span><div><h4>Coupon codes</h4><p>Manage category-based coupons (amount off and free items) from the Coupons nav item.</p></div></div></div>
    </div>
  </WorkspacePage>;
}

type AdminComboOfferItem = { productId:string; price:number; quantity:number; unit?:string; variantKey?:string; name?:string; stock?:number; imageUrl?:string|null };
type AdminComboOffer = { id:string; service:string; title:string; subtitle:string; imageUrl:string|null; comboPrice:number; maxItems:number; items:AdminComboOfferItem[]; active:boolean; sortOrder:number; endsAt:string|null; offerOpen?:boolean };
type AdminComboProductOption = { id:string; name:string; price:number; stock:number; unit:string|null; imageUrl?:string|null; image_url?:string|null };

function AdminComboOffers(){
  return <WorkspacePage eyebrow="VEGETABLES" title="Combo Offers" copy="Build Pick-N vegetable combos. Customers choose exactly N items from your pool and pay the fixed combo price.">
    <div className="banners-screen"><ComboOffersPanel/></div>
  </WorkspacePage>;
}

function ComboOffersPanel(){
  const [offers,setOffers]=useState<AdminComboOffer[]|null>(null);
  const [products,setProducts]=useState<AdminComboProductOption[]>([]);
  const [showCreate,setShowCreate]=useState(false);
  const [editingId,setEditingId]=useState<string|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");

  const load=useCallback(async()=>{
    try{
      const [offersRes, productsRes]=await Promise.all([
        adminApi<{offers:AdminComboOffer[]}>("/combo-offers?service=Vegetables"),
        adminApi<{products:AdminComboProductOption[]}>("/products?service=Vegetables"),
      ]);
      setOffers(offersRes.offers);
      setProducts((productsRes.products??[]).map((p)=>({
        id:String(p.id),
        name:p.name,
        price:Number(p.price??0),
        stock:Number(p.stock??0),
        unit:p.unit??null,
        imageUrl:p.imageUrl??p.image_url??null,
      })));
      setError("");
    }catch(e){setError(e instanceof Error?e.message:"Could not load combo offers");}
  },[]);

  useEffect(()=>{const t=setTimeout(()=>void load(),0);return()=>clearTimeout(t);},[load]);

  const toggleActive=async(offer:AdminComboOffer)=>{
    setBusy(true);
    try{await adminApi(`/combo-offers/${offer.id}`,{method:"PATCH",body:JSON.stringify({active:!offer.active})});await load();}
    catch(e){setError(e instanceof Error?e.message:"Could not update combo offer");}
    finally{setBusy(false);}
  };

  const remove=async(offer:AdminComboOffer)=>{
    if(!confirm(`Delete combo "${offer.title}"?`))return;
    setBusy(true);
    try{await adminApi(`/combo-offers/${offer.id}`,{method:"DELETE"});await load();}
    catch(e){setError(e instanceof Error?e.message:"Could not delete combo offer");}
    finally{setBusy(false);}
  };

  return <div className="banners-panel">
    <div className="banner-panel-heading">
      <div><h4>Vegetable combo offers</h4><p>Select vegetables, set each item price and quantity, set N, and set the fixed combo price customers pay.</p></div>
      <span className="banner-count">{offers?.length??"…"} {(offers?.length===1)?"offer":"offers"}</span>
    </div>
    {error&&<p className="auth-error">{error}</p>}
    <PrimaryActionButton label={showCreate?"Cancel":"+ Add Combo Offer"} onClick={()=>{setShowCreate(!showCreate);setEditingId(null);}}/>
    {showCreate&&<ComboOfferForm products={products} onDone={()=>{setShowCreate(false);void load();}}/>}
    {offers===null?<Empty title="Loading…" copy="Fetching combo offers."/>:!offers.length?<Empty title="No combo offers yet" copy="Create one above — it will appear in the customer Vegetables tab."/>:
    <div className="directory banner-list">{offers.map((offer)=>editingId===offer.id?
      <ComboOfferForm key={offer.id} offer={offer} products={products} onDone={()=>{setEditingId(null);void load();}}/>
      :<article key={offer.id} className="banner-card">
        <DatabaseImage value={offer.imageUrl||offer.items[0]?.imageUrl} className="vendor-thumb banner-card-image" fallback={(offer.title||"C")[0]}/>
        <span className="banner-card-copy">
          <b>{offer.title||"Untitled combo"}</b>
          <small>Pick {offer.maxItems} of {offer.items.length} · ₹{offer.comboPrice} · {offer.items.map((i)=>i.name||i.productId).slice(0,4).join(", ")}{offer.items.length>4?` +${offer.items.length-4}`:""}</small>
        </span>
        <span className={`status status-${offer.active&&offer.offerOpen!==false?"active":"suspended"}`}>● {offer.active?(offer.offerOpen===false?"Closed":"Active"):"Inactive"}</span>
        <div className="banner-card-actions">
          <button className="secondary" disabled={busy} onClick={()=>{setEditingId(offer.id);setShowCreate(false);}}>Edit</button>
          <button className="secondary" disabled={busy} onClick={()=>void toggleActive(offer)}>{offer.active?"Deactivate":"Activate"}</button>
          <button className="danger" disabled={busy} onClick={()=>void remove(offer)}>Delete</button>
        </div>
      </article>)}
    </div>}
  </div>;
}

function ComboOfferForm({offer,products,onDone}:{offer?:AdminComboOffer;products:AdminComboProductOption[];onDone:()=>void}){
  const [form,setForm]=useState({
    title:offer?.title??"Combo Offer",
    subtitle:offer?.subtitle??"",
    imageUrl:offer?.imageUrl??"",
    comboPrice:String(offer?.comboPrice??""),
    maxItems:String(offer?.maxItems??""),
    active:offer?.active??true,
    items:(offer?.items??[]).map((item)=>({
      productId:item.productId,
      price:String(item.price),
      quantity:String(item.quantity??1),
      unit:item.unit??"",
      variantKey:item.variantKey??"",
    })),
  });
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const selectedIds=new Set(form.items.map((item)=>item.productId));

  const toggleProduct=(product:AdminComboProductOption)=>{
    setForm((current)=>{
      if(current.items.some((item)=>item.productId===product.id)){
        return {...current,items:current.items.filter((item)=>item.productId!==product.id)};
      }
      return {
        ...current,
        items:[...current.items,{
          productId:product.id,
          price:String(product.price||0),
          quantity:"1",
          unit:product.unit??"",
          variantKey:"",
        }],
      };
    });
  };

  const updateItem=(productId:string,patch:Partial<{price:string;quantity:string;unit:string}>)=>{
    setForm((current)=>({
      ...current,
      items:current.items.map((item)=>item.productId===productId?{...item,...patch}:item),
    }));
  };

  const canSubmit=form.title.trim() && Number(form.comboPrice)>0 && Number(form.maxItems)>=1 && form.items.length>=Number(form.maxItems) && form.items.every((item)=>Number(item.price)>=0 && Number(item.quantity)>=1);

  const submit=async(e:React.FormEvent)=>{
    e.preventDefault();
    if(!canSubmit)return;
    setBusy(true);setError("");
    try{
      const payload={
        title:form.title.trim(),
        subtitle:form.subtitle.trim(),
        imageUrl:form.imageUrl.trim()||null,
        comboPrice:Number(form.comboPrice),
        maxItems:Math.floor(Number(form.maxItems)),
        active:form.active,
        items:form.items.map((item)=>({
          productId:item.productId,
          price:Number(item.price),
          quantity:Math.floor(Number(item.quantity)),
          unit:item.unit,
          variantKey:item.variantKey,
        })),
      };
      if(offer) await adminApi(`/combo-offers/${offer.id}`,{method:"PATCH",body:JSON.stringify(payload)});
      else await adminApi("/combo-offers",{method:"POST",body:JSON.stringify(payload)});
      onDone();
    }catch(err){setError(err instanceof Error?err.message:"Could not save combo offer");}
    finally{setBusy(false);}
  };

  return <form className="stack-form banner-form" onSubmit={(e)=>void submit(e)}>
    <h4>{offer?"Edit combo offer":"New combo offer"}</h4>
    <label>Title<input required value={form.title} onChange={(e)=>setForm({...form,title:e.target.value})} placeholder="Weekend Veg Combo"/></label>
    <label>Subtitle<input value={form.subtitle} onChange={(e)=>setForm({...form,subtitle:e.target.value})} placeholder="Pick fresh veggies at one fixed price"/></label>
    <ImageUploadField label="Cover image (optional)" value={form.imageUrl} onChange={(imageUrl)=>setForm({...form,imageUrl})}/>
    <div className="row-actions" style={{display:"flex",gap:12,flexWrap:"wrap"}}>
      <label>Combo price (₹)<input required type="number" min="1" step="1" value={form.comboPrice} onChange={(e)=>setForm({...form,comboPrice:e.target.value})} placeholder="199"/></label>
      <label>Items customer must pick (N)<input required type="number" min="1" max={Math.max(1,form.items.length||50)} value={form.maxItems} onChange={(e)=>setForm({...form,maxItems:e.target.value})} placeholder="10"/></label>
      <label className="checkbox-inline" style={{alignSelf:"end"}}><input type="checkbox" checked={form.active} onChange={(e)=>setForm({...form,active:e.target.checked})}/> Active</label>
    </div>
    <fieldset className="target-picker combo-vegetable-picker">
      <legend>Choose vegetables ({form.items.length} selected)</legend>
      <p className="muted-note">Choose by photo and name. Then set the offer price and quantity for each selected vegetable below.</p>
      {!products.length?<p className="muted-note">No vegetable products found. Add some in Catalog first.</p>:
      <div className="combo-vegetable-grid">
        {products.map((product)=>{
          const selected=selectedIds.has(product.id);
          return <label key={product.id} className={`combo-vegetable-choice${selected?" selected":""}`}>
            <input type="checkbox" checked={selected} onChange={()=>toggleProduct(product)}/>
            <DatabaseImage value={product.imageUrl} alt={product.name} className="combo-vegetable-photo"/>
            <span title={product.name}>{product.name}</span>
          </label>;
        })}
      </div>}
      {form.items.length>0&&<div className="combo-selected-items">
        <h5>Set offer price and quantity</h5>
        <p className="muted-note">These values apply to the selected vegetables in this combo. The customer chooses exactly N items from the pool.</p>
        {form.items.map((item)=>{
          const product=products.find((row)=>row.id===item.productId);
          return <div key={item.productId} className="combo-selected-item">
            <DatabaseImage value={product?.imageUrl} alt={product?.name??item.productId} className="combo-selected-photo"/>
            <b className="combo-selected-name">{product?.name??item.productId}</b>
            <label>Offer price (₹)<input type="number" min="0" step="0.01" value={item.price} onChange={(e)=>updateItem(item.productId,{price:e.target.value})}/></label>
            <label>Quantity<input type="number" min="1" max="20" value={item.quantity} onChange={(e)=>updateItem(item.productId,{quantity:e.target.value})}/></label>
            <label>Unit<input value={item.unit??""} onChange={(e)=>updateItem(item.productId,{unit:e.target.value})} placeholder="500 g"/></label>
            <button className="secondary" type="button" onClick={()=>{const product=products.find((row)=>row.id===item.productId);if(product)toggleProduct(product);}}>Remove</button>
          </div>;
        })}
      </div>}
    </fieldset>
    {error&&<p className="auth-error">{error}</p>}
    {!canSubmit&&!error&&<p className="muted-note">Fill title, combo price, N, and select at least N vegetables with price and quantity.</p>}
    <div className="row-actions">
      <button className="primary" disabled={busy||!canSubmit} type="submit">{busy?"Saving…":offer?"Save changes":"Create combo offer"}</button>
      <button className="secondary" type="button" disabled={busy} onClick={onDone}>Cancel</button>
    </div>
  </form>;
}

function AdminBanners(){
  return <WorkspacePage eyebrow="CUSTOMER HOME" title="Carousel banners" copy="Images shown in the customer app home carousel for each service tab (Food, Grocery, Mart, and more).">
    <div className="banners-screen"><BannersPanel/></div>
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
    {value?<DatabaseImage value={value} className="image-upload-preview" fallback="No image"/>:<div className="image-upload-preview image-upload-empty">No image</div>}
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
  const [draggingId,setDraggingId]=useState<string|null>(null);
  const [preview,setPreview]=useState<AdminBanner|null>(null);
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
  const dropOn=async(targetId:string)=>{
    if(!draggingId||draggingId===targetId||!banners)return;
    const ordered=[...banners];
    const from=ordered.findIndex((banner)=>banner.id===draggingId);
    const to=ordered.findIndex((banner)=>banner.id===targetId);
    if(from<0||to<0)return;
    const [dragged]=ordered.splice(from,1);
    ordered.splice(to,0,dragged);
    setDraggingId(null);setBusy(true);setError("");
    try{
      for(const [sortOrder,banner] of ordered.entries()){
        if(banner.sortOrder!==sortOrder)await adminApi(`/banners/${banner.id}`,{method:"PATCH",body:JSON.stringify({sortOrder})});
      }
      await load();
    }catch(e){setError(e instanceof Error?e.message:"Could not save banner order");await load();}
    finally{setBusy(false);}
  };

  return <div className="banners-panel">
    <div className="banner-panel-heading"><div><h4>Home screen banners</h4><p>Manage the images and offers customers see on each service home tab.</p></div><span className="banner-count">{banners?.length??"…"} {banners?.length===1?"banner":"banners"}</span></div>
    <p className="muted-note banner-storage-note">Images upload to S3. The lowest display order appears first in the carousel.</p>
    <label className="banner-service-filter">Service category
      <select value={serviceFilter} onChange={(e)=>{setServiceFilter(e.target.value as BannerServiceKey|"ALL");setShowCreate(false);setEditingId(null);}}>
        <option value="ALL">All services</option>
        {BANNER_SERVICE_OPTIONS.map((o)=><option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
    {error&&<p className="auth-error">{error}</p>}
    <PrimaryActionButton label={showCreate?"Cancel":"+ Add Banner"} onClick={()=>{setShowCreate(!showCreate);setEditingId(null);}}/>
    {showCreate&&<BannerForm defaultService={serviceFilter==="ALL"?"FOOD":serviceFilter} onDone={()=>{setShowCreate(false);void load();}}/>}
    {banners===null?<Empty title="Loading…" copy="Fetching banners."/>:!banners.length?<Empty title="No banners yet" copy="Add one above for this service — it will appear on that home tab in the customer app."/>:
    <div className="directory banner-list">{banners.map((b,i)=>editingId===b.id?
      <BannerForm key={b.id} banner={b} onDone={()=>{setEditingId(null);void load();}}/>
      :<article key={b.id} className={`banner-card${draggingId===b.id?" is-dragging":""}`} draggable={!busy} onDragStart={()=>setDraggingId(b.id)} onDragEnd={()=>setDraggingId(null)} onDragOver={(event)=>event.preventDefault()} onDrop={()=>void dropOn(b.id)}>
      <DatabaseImage value={b} className="vendor-thumb banner-card-image" fallback={(b.title||"B")[0]}/>
      <span className="banner-card-copy"><b>{b.title||"Untitled banner"}</b><small>{bannerServiceLabel(b.service)} • {b.dealLabel||b.subtitle||"No subtitle"} • {b.linkType==="PRODUCTS"?`Product offer (${(b.productIds??[]).length} items${b.maxCustomers?`, ${b.claimsCount??0}/${b.maxCustomers} claimed`:""})`:b.linkType==="NONE"?"No link":b.linkType==="RESTAURANT"?"Links to a restaurant":"Links to a service"} • Order {b.sortOrder}{b.offerOpen===false?" • Offer closed":""}</small></span>
      <span className={`status status-${b.active&&b.offerOpen!==false?"active":"suspended"}`}>● {b.active?(b.offerOpen===false?"Closed":"Active"):"Inactive"}</span>
      <div className="banner-card-actions">
        <button className="secondary" disabled={busy} onClick={()=>setPreview(b)}>Preview</button>
        <button className="secondary" disabled={busy||i===0} onClick={()=>void move(b,-1)} aria-label="Move up">↑</button>
        <button className="secondary" disabled={busy||i===banners.length-1} onClick={()=>void move(b,1)} aria-label="Move down">↓</button>
        <button className="secondary" disabled={busy} onClick={()=>{setEditingId(b.id);setShowCreate(false);}}>Edit</button>
        <button className="secondary" disabled={busy} onClick={()=>void toggleActive(b)}>{b.active?"Deactivate":"Activate"}</button>
        <button className="secondary danger-text" disabled={busy} onClick={()=>void remove(b)}>Delete</button>
      </div>
    </article>)}</div>}
    {preview&&<div className="banner-preview-backdrop"><section className="banner-preview-dialog" role="dialog" aria-modal="true" aria-labelledby="banner-preview-title"><div className="banner-preview-heading"><div><small>PREVIEW</small><h3 id="banner-preview-title">Customer home banner</h3></div><button className="secondary" onClick={()=>setPreview(null)}>Close</button></div><DatabaseImage value={preview} className="banner-preview-image" fallback="Banner image"/><b>{preview.title||"Untitled banner"}</b>{preview.subtitle&&<p>{preview.subtitle}</p>}<small>{bannerServiceLabel(preview.service)} · {preview.active?"Active":"Inactive"} · Display order {preview.sortOrder}</small><p className="muted-note">This preview uses the saved image and copy. Audience, scheduling, and mobile layout depend on the current API and app support.</p></section></div>}
  </div>;
}

function BannerForm({banner,defaultService,onDone}:{banner?:AdminBanner;defaultService?:BannerServiceKey;onDone:()=>void}){
  const initialService=(banner?.service??defaultService??"FOOD") as BannerServiceKey;
  const initialGiftTiers:AdminFoodGiftTier[]=(banner?.giftTiers?.length===3?banner.giftTiers:DEFAULT_FOOD_GIFT_TIERS).map((tier)=>({minimumOrder:tier.minimumOrder,bottleSizeMl:tier.bottleSizeMl,gifts:[]}));
  const initialGiftRestaurantIds=banner?.giftRestaurantIds?.length?banner.giftRestaurantIds:[...new Set((banner?.giftTiers??[]).flatMap((tier)=>tier.gifts.map((gift)=>gift.restaurantId)))];
  const [form,setForm]=useState({
    service:initialService,
    imageUrl:banner?.imageUrl??"",
    title:banner?.title??"",
    subtitle:banner?.subtitle??"",
    linkType:banner?.linkType??("PRODUCTS" as AdminBanner["linkType"]),
    linkTargetId:banner?.linkTargetId??"",
    productIds:(banner?.productIds??[]) as string[],
    offerItems:(banner?.offerItems??[]).map((item)=>({productId:item.productId,price:String(item.price),quantity:String(item.quantity),unit:item.unit??""})) as BannerOfferFormItem[],
    dealPreset:bannerDealPresetValue(banner),
    dealType:(banner?.dealType??"PERCENT_OFF") as BannerDealType,
    giftTiers:initialGiftTiers,
    giftRestaurantIds:initialGiftRestaurantIds,
    dealValue:String(banner?.dealValue??10),
    buyQty:String(banner?.buyQty??1),
    getQty:String(banner?.getQty??1),
    maxCustomers:String(banner?.maxCustomers??20),
    endsAt:banner?.endsAt?banner.endsAt.slice(0,16):"",
    sortOrder:String(banner?.sortOrder??0),
  });
  const [catalog,setCatalog]=useState<AdminProductOption[]|null>(null);
  const [foodItems,setFoodItems]=useState<AdminFoodItemOption[]|null>(null);
  const [giftRestaurants,setGiftRestaurants]=useState<Pick<AdminRestaurant,"id"|"name"|"status">[]|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");

  useEffect(()=>{
    const needsFoodItems=form.linkType==="PRODUCTS"&&form.service==="FOOD";
    if((form.linkType!=="PRODUCTS"&&!needsFoodItems)||(!needsFoodItems&&!BANNER_OFFER_SERVICES.includes(form.service))){const reset=setTimeout(()=>{setCatalog([]);setFoodItems([]);},0);return()=>clearTimeout(reset);}
    let cancelled=false;
    let reset:ReturnType<typeof setTimeout>|undefined;
    if(needsFoodItems){
      reset=setTimeout(()=>setCatalog([]),0);
      void adminApi<{items:AdminFoodItemOption[]}>("/food-items")
        .then((r)=>{if(!cancelled)setFoodItems(r.items);})
        .catch(()=>{if(!cancelled)setFoodItems([]);});
    }else{
      reset=setTimeout(()=>setFoodItems([]),0);
      const serviceName=bannerServiceToProductService(form.service);
      void adminApi<{products:AdminProductOption[]}>(`/products?service=${encodeURIComponent(serviceName)}`)
        .then((r)=>{if(!cancelled)setCatalog(r.products);})
        .catch(()=>{if(!cancelled)setCatalog([]);});
    }
    return()=>{cancelled=true;if(reset)clearTimeout(reset);};
  },[form.service,form.linkType,form.dealType]);

  useEffect(()=>{
    if(form.service!=="VEGETABLES"||form.linkType!=="PRODUCTS"||!catalog?.length)return;
    const timer=setTimeout(()=>setForm((current)=>{
      const existing=new Map(current.offerItems.map((item)=>[item.productId,item]));
      const next=current.productIds.map((id)=>existing.get(id)??defaultBannerOfferItem(catalog.find((product)=>product.id===id)??{id,name:id,service:"Vegetables",price:0,stock:0}));
      if(next.length===current.offerItems.length&&next.every((item,index)=>item.productId===current.offerItems[index]?.productId))return current;
      return {...current,offerItems:next};
    }),0);
    return()=>clearTimeout(timer);
  },[catalog,form.productIds,form.service,form.linkType]);

  useEffect(()=>{
    if(form.dealType!=="FOOD_GIFT_TIERS"){const timer=setTimeout(()=>setGiftRestaurants(null),0);return()=>clearTimeout(timer);}
    let cancelled=false;
    void adminApi<{restaurants:AdminRestaurant[]}>("/restaurants")
      .then((result)=>{if(!cancelled)setGiftRestaurants(result.restaurants.map(({id,name,status})=>({id,name,status})).sort((a,b)=>a.name.localeCompare(b.name)));})
      .catch(()=>{if(!cancelled)setGiftRestaurants([]);});
    return()=>{cancelled=true;};
  },[form.dealType]);

  const toggleProduct=(id:string)=>setForm((current)=>{
    const removing=current.productIds.includes(id);
    const product=catalog?.find((item)=>item.id===id);
    return {
      ...current,
      productIds:removing?current.productIds.filter((x)=>x!==id):[...current.productIds,id],
      offerItems:current.service!=="VEGETABLES"?current.offerItems:removing?current.offerItems.filter((item)=>item.productId!==id):[...current.offerItems,(product?defaultBannerOfferItem(product):{productId:id,price:"0",quantity:"1",unit:"kg"})],
    };
  });

  const updateBannerOfferItem=(productId:string,patch:Partial<Omit<BannerOfferFormItem,"productId">>)=>setForm((current)=>({
    ...current,
    offerItems:current.offerItems.map((item)=>item.productId===productId?{...item,...patch}:item),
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

  const giftConfigValid=form.dealType!=="FOOD_GIFT_TIERS"||(
    form.service==="FOOD"&&form.linkType==="NONE"&&form.giftRestaurantIds.length>0&&giftRestaurants!==null&&form.giftRestaurantIds.every((id)=>giftRestaurants.some((restaurant)=>restaurant.id===id))&&form.giftTiers.length===3&&
    form.giftTiers.every((tier,index)=>Number(tier.minimumOrder)>0&&(index===0||Number(tier.minimumOrder)>Number(form.giftTiers[index-1].minimumOrder)))
  );
  const vegetableOfferItemsValid=form.service!=="VEGETABLES"||form.linkType!=="PRODUCTS"||(
    form.offerItems.length===form.productIds.length&&form.productIds.every((id)=>{
      const item=form.offerItems.find((row)=>row.productId===id);
      return Boolean(item&&Number.isFinite(Number(item.price))&&Number(item.price)>=0&&Number.isFinite(Number(item.quantity))&&Number(item.quantity)>0&&item.unit.trim());
    })
  );

  const canSubmit=Boolean(
    form.imageUrl.startsWith("http") &&
    giftConfigValid &&
    vegetableOfferItemsValid &&
    (form.linkType!=="PRODUCTS" || (BANNER_OFFER_SERVICES.includes(form.service) && form.productIds.length>0)) &&
    (form.linkType!=="RESTAURANT" || form.linkTargetId.trim()) &&
    (form.linkType!=="SERVICE" || form.linkTargetId.trim()) &&
    (form.linkType!=="PRODUCTS" || form.dealType!=="PERCENT_OFF" || (Number(form.dealValue)>0 && Number(form.dealValue)<=100)) &&
    (form.linkType!=="PRODUCTS" || form.dealType!=="FLAT_OFF" || Number(form.dealValue)>0),
  );

  const submit=async(e:React.FormEvent)=>{e.preventDefault();
    if(!form.imageUrl){setError("Upload a banner image first (Choose file → wait for S3 upload).");return;}
    if(!form.imageUrl.startsWith("http")){setError("Upload the image to S3 first (use the file picker above).");return;}
    if(form.dealType==="FOOD_GIFT_TIERS"&&!giftConfigValid){setError("Choose at least one restaurant and set increasing minimum order amounts for all three drink sizes.");return;}
    if(form.linkType==="PRODUCTS"&&!BANNER_OFFER_SERVICES.includes(form.service)){
      setError("Product offers work for Food, Grocery, Vegetables, Mart, or Medicine.");
      return;
    }
    if(form.linkType==="PRODUCTS"&&!form.productIds.length){
      setError(form.service==="FOOD"?"Select at least one food item below.":"Select at least one product below.");
      return;
    }
    if(form.service==="VEGETABLES"&&form.linkType==="PRODUCTS"&&!vegetableOfferItemsValid){
      setError("Set an offer price, pack quantity, and unit for every selected Vegetable.");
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
    setBusy(true);setError("");
    const body={
      service:form.service,
      imageUrl:form.imageUrl,
      title:form.title,
      subtitle:form.subtitle,
      linkType:form.linkType,
      linkTargetId:form.linkType==="NONE"||form.linkType==="PRODUCTS"?null:form.linkTargetId.trim()||null,
      productIds:form.linkType==="PRODUCTS"?form.productIds:[],
      offerItems:form.service==="VEGETABLES"&&form.linkType==="PRODUCTS"?form.productIds.map((productId)=>{const item=form.offerItems.find((row)=>row.productId===productId)!;return {productId,price:Number(item.price),quantity:Number(item.quantity),unit:item.unit.trim()};}):[],
      dealType:form.dealType==="FOOD_GIFT_TIERS"?form.dealType:form.linkType==="PRODUCTS"?form.dealType:"NONE",
      giftTiers:form.dealType==="FOOD_GIFT_TIERS"?form.giftTiers.map(({minimumOrder,bottleSizeMl})=>({minimumOrder,bottleSizeMl,gifts:[]})):[],
      giftRestaurantIds:form.dealType==="FOOD_GIFT_TIERS"?form.giftRestaurantIds:[],
      dealValue:form.linkType==="PRODUCTS"?Number(form.dealValue)||0:0,
      buyQty:form.linkType==="PRODUCTS"?Math.max(1,Math.floor(Number(form.buyQty)||1)):1,
      getQty:form.linkType==="PRODUCTS"?Math.max(1,Math.floor(Number(form.getQty)||1)):1,
      maxCustomers:form.dealType==="FOOD_GIFT_TIERS"?0:form.linkType==="PRODUCTS"?Math.max(0,Math.floor(Number(form.maxCustomers)||0)):0,
      endsAt:form.linkType==="PRODUCTS"&&form.endsAt?new Date(form.endsAt).toISOString():null,
      sortOrder:Number(form.sortOrder)||0,
    };
    try{
      if(banner)await adminApi(`/banners/${banner.id}`,{method:"PATCH",body:JSON.stringify(body)});
      else await adminApi("/banners",{method:"POST",body:JSON.stringify(body)});
      onDone();
    }catch(e){setError(e instanceof Error?e.message:`Could not ${banner?"update":"create"} this banner`);}finally{setBusy(false);}
  };
  return <form className="auth-form inline-form banner-form" onSubmit={(e)=>void submit(e)}>
    <label>Automatic free drink offer
      <select value={form.dealType==="FOOD_GIFT_TIERS"?"ON":"OFF"} onChange={(e)=>setForm((current)=>e.target.value==="ON"?{...current,service:"FOOD",linkType:"NONE",linkTargetId:"",productIds:[],offerItems:[],dealType:"FOOD_GIFT_TIERS",giftTiers:current.giftTiers.length===3?current.giftTiers:DEFAULT_FOOD_GIFT_TIERS}:{...current,dealType:"NONE",giftTiers:current.giftTiers})}>
        <option value="OFF">No automatic drink offer</option>
        <option value="ON">Free drink by food order total</option>
      </select>
    </label>
    {form.dealType==="FOOD_GIFT_TIERS"&&<p className="muted-note">All menu items at the restaurants you select below qualify. The threshold uses the food subtotal; the selected tier is added to the order as a free drink for the restaurant to fulfill.</p>}
    <label>Service category
      <select value={form.service} disabled={form.dealType==="FOOD_GIFT_TIERS"} onChange={(e)=>setForm({...form,service:e.target.value as BannerServiceKey,productIds:[],offerItems:[]})}>
        {BANNER_SERVICE_OPTIONS.map((o)=><option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
    <BannerS3UploadField label="Banner image (design with offer text)" value={form.imageUrl} service={form.service} onChange={(imageUrl)=>{setForm({...form,imageUrl});setError("");}}/>
    <label>Title (optional)<input value={form.title} onChange={(e)=>setForm({...form,title:e.target.value})} placeholder="e.g. Weekend Biryani Offer"/></label>
    <label>Subtitle (optional)<input value={form.subtitle} onChange={(e)=>setForm({...form,subtitle:e.target.value})} placeholder="e.g. First 20 customers only"/></label>
    <label>Display order<input type="number" value={form.sortOrder} onChange={(e)=>setForm({...form,sortOrder:e.target.value})} placeholder="0"/></label>
    <label>Tapping this banner opens
      <select value={form.linkType} disabled={form.dealType==="FOOD_GIFT_TIERS"} onChange={(e)=>setForm({...form,linkType:e.target.value as AdminBanner["linkType"],linkTargetId:"",productIds:[],offerItems:[]})}>
        <option value="PRODUCTS">Offered products (recommended)</option>
        <option value="NONE">Nothing (display only)</option>
        <option value="RESTAURANT">A restaurant</option>
        <option value="SERVICE">A service tab</option>
      </select>
    </label>
    {form.dealType==="FOOD_GIFT_TIERS"&&<fieldset className="target-picker banner-eligible-restaurants">
      <legend>Restaurants included in this offer</legend>
      <p>Choose one or more restaurants. Every menu item from a selected restaurant can count toward the order minimum.</p>
      {giftRestaurants===null?<small>Loading restaurants…</small>:!giftRestaurants.length?<p className="auth-error">No restaurants were found.</p>:
        <div className="restaurant-offer-picker">{giftRestaurants.map((restaurant)=><label key={restaurant.id} className="checkbox-label">
          <input type="checkbox" checked={form.giftRestaurantIds.includes(restaurant.id)} onChange={()=>setForm((current)=>({...current,giftRestaurantIds:current.giftRestaurantIds.includes(restaurant.id)?current.giftRestaurantIds.filter((id)=>id!==restaurant.id):[...current.giftRestaurantIds,restaurant.id]}))}/>
          <span>{restaurant.name}<small>{restaurant.status==="ACTIVE"?"Available":"Currently inactive"}</small></span>
        </label>)}</div>}
    </fieldset>}
    {form.dealType==="FOOD_GIFT_TIERS"&&<fieldset className="target-picker banner-gift-tiers">
      <legend>Free drink tiers</legend>
      {form.giftTiers.map((tier,tierIndex)=><div key={tier.bottleSizeMl} style={{borderBottom:"1px solid #e7e7e7",padding:"10px 0"}}>
          <label>Order minimum for {tier.bottleSizeMl>=1000?`${tier.bottleSizeMl/1000} L`:`${tier.bottleSizeMl} ml`} (₹)
            <input type="number" min="1" value={tier.minimumOrder} onChange={(e)=>setForm((current)=>({...current,giftTiers:current.giftTiers.map((item,index)=>index===tierIndex?{...item,minimumOrder:Number(e.target.value)}:item)}))}/>
          </label>
        </div>)}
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
            {foodItems===null?<small>Loading menu items…</small>:!foodItems.length?<small>No food items yet — add menu items under Vendors first.</small>:
              foodItems.map((p)=><label key={p.id} className="checkbox-label">
                <input type="checkbox" checked={form.productIds.includes(p.id)} onChange={()=>toggleProduct(p.id)}/>
                {p.name} <small>{p.restaurantName} · ₹{p.price}{p.veg?" · Veg":""}</small>
              </label>)}
          </fieldset>
          :<fieldset className={form.service==="VEGETABLES"?"target-picker banner-vegetable-offer-picker":"target-picker"}>
            <legend>Offered products ({form.productIds.length} selected)</legend>
            <p>{form.service==="VEGETABLES"?"Choose Vegetables from the live catalog. Their database photos and names are shown below; set each banner pack quantity, unit and selling price here.":"Customers who tap the banner see only these items. After the customer limit is reached, the banner leaves the carousel."}</p>
            {catalog===null?<small>Loading catalog…</small>:!catalog.length?<small>No products in this category yet — add them under Catalog first.</small>:
              catalog.map((p)=>{
                const selected=form.productIds.includes(p.id);
                const offer=form.offerItems.find((item)=>item.productId===p.id);
                return <article key={p.id} className={`banner-offer-product${selected?" is-selected":""}`}>
                  <label className="banner-offer-product-select">
                    <input type="checkbox" checked={selected} onChange={()=>toggleProduct(p.id)}/>
                    <DatabaseImage value={p} className="banner-offer-product-image" fallback={p.name[0]||"V"}/>
                    <span><b>{p.name}</b><small>Catalog price ₹{p.price}{p.unit?` / ${p.unit}`:""} · stock {p.stock}</small></span>
                  </label>
                  {selected&&form.service==="VEGETABLES"&&offer&&<div className="banner-offer-product-fields">
                    <label>Pack quantity<input type="number" min="0.001" max="100000" step="0.001" value={offer.quantity} onChange={(e)=>updateBannerOfferItem(p.id,{quantity:e.target.value})}/></label>
                    <label>Unit<input required maxLength={50} value={offer.unit} placeholder="kg, g, bunch, pcs" onChange={(e)=>updateBannerOfferItem(p.id,{unit:e.target.value})}/></label>
                    <label>Banner price (₹)<input type="number" min="0" step="0.01" value={offer.price} onChange={(e)=>updateBannerOfferItem(p.id,{price:e.target.value})}/></label>
                  </div>}
                </article>;
              })}
          </fieldset>}
    </>}
    {error&&<p className="auth-error">{error}</p>}
    {!canSubmit&&!error&&<p className="muted-note">{!form.imageUrl.startsWith("http")?"Upload a banner image first.":form.dealType==="FOOD_GIFT_TIERS"&&!form.giftRestaurantIds.length?"Choose at least one restaurant for this drink offer.":form.linkType==="PRODUCTS"&&!form.productIds.length?(form.service==="FOOD"?"Select at least one food item below.":"Select at least one product below."):"Fill the required fields above."}</p>}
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

  return <form className="auth-form inline-form discount-panel pricing-settings-panel" onSubmit={(e)=>void save(e)}>
    <div className="discount-panel-heading"><span className="discount-icon">₹</span><div><h4>Delivery pricing, fees & tax</h4><p>Set the customer delivery charge by distance and the default partner share. New orders save a snapshot of these values.</p></div></div>
    <div className="permission-grid pricing-fields" style={{gridTemplateColumns:"repeat(auto-fill,minmax(180px,1fr))"}}>
      <label>Included delivery distance (km)<input type="number" min={0} step="0.1" value={form.deliveryBaseKm} onChange={(e)=>setForm({...form,deliveryBaseKm:Number(e.target.value)})}/></label>
      <label>Fee for included distance (₹)<input type="number" min={0} step="1" value={form.deliveryBaseFee} onChange={(e)=>setForm({...form,deliveryBaseFee:Number(e.target.value)})}/></label>
      <label>Each additional km (₹)<input type="number" min={0} step="0.1" value={form.deliveryAdditionalPerKm} onChange={(e)=>setForm({...form,deliveryAdditionalPerKm:Number(e.target.value)})}/></label>
      <label>Platform fee (₹)<input type="number" min={0} step="1" value={form.platformFee} onChange={(e)=>setForm({...form,platformFee:Number(e.target.value)})}/></label>
      <label>Tax rate (%)<input type="number" min={0} max={100} step="0.1" value={form.taxRatePercent} onChange={(e)=>setForm({...form,taxRatePercent:Number(e.target.value)})}/></label>
      <label>Restaurant discount threshold (₹)<input type="number" min={0} step="1" value={form.restaurantDiscountThreshold} onChange={(e)=>setForm({...form,restaurantDiscountThreshold:Number(e.target.value)})}/></label>
      <label>Restaurant discount amount (₹)<input type="number" min={0} step="1" value={form.restaurantDiscountAmount} onChange={(e)=>setForm({...form,restaurantDiscountAmount:Number(e.target.value)})}/></label>
      <label>Vendor commission (%)<input type="number" min={0} max={100} step="0.1" value={form.vendorCommissionPercent} onChange={(e)=>setForm({...form,vendorCommissionPercent:Number(e.target.value)})}/></label>
      <label>Default partner share (%)<input type="number" min={0} max={100} step="0.1" value={form.defaultDeliveryPayoutPercent} onChange={(e)=>setForm({...form,defaultDeliveryPayoutPercent:Number(e.target.value)})}/></label>
    </div>
    <p className="muted-note">Example: 3 km costs ₹30; each km beyond that adds ₹8. Change these values here. A partner can have an individual share override in Delivery Partners.</p>
    <p className="muted-note">Orders above the restaurant discount threshold get the discount amount taken off — separate from coupon codes below.</p>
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
  const update=(service:AdminServicePricing["service"],field:keyof Omit<AdminServicePricing,"service">,value:number)=>setRows((current)=>current?.map((row)=>row.service===service?{...row,[field]:value}:row)??null);
  const save=async(row:AdminServicePricing)=>{setBusy(row.service);setError("");try{await adminApi(`/service-pricing/${encodeURIComponent(row.service)}`,{method:"PATCH",body:JSON.stringify(row)});await load();}catch(e){setError(e instanceof Error?e.message:"Could not save service pricing");}finally{setBusy(null);}};
  if(!rows)return <div className="inline-form"><p className="muted-note">{error||"Loading ride and parcel pricing…"}</p></div>;
  return <div className="auth-form inline-form discount-panel service-pricing-panel">
    <div className="discount-panel-heading"><span className="discount-icon">↗</span><div><h4>Bike taxi & parcel pricing</h4><p>Set fare components and the partner share for ride and parcel orders.</p></div></div>
    {error&&<p className="auth-error">{error}</p>}
    <div className="directory service-pricing-list">{rows.map((row)=><article key={row.service} className="service-pricing-row">
      <i>{row.service[0]}</i>
      <span><b>{row.service}</b><small>Fare = base + per km + platform fee. Partner payout is calculated from fare.</small></span>
      <label>Base ₹<input type="number" min={0} step="1" value={row.baseFare} onChange={(e)=>update(row.service,"baseFare",Number(e.target.value))}/></label>
      <label>Per km ₹<input type="number" min={0} step="1" value={row.perKm} onChange={(e)=>update(row.service,"perKm",Number(e.target.value))}/></label>
      <label>Fee ₹<input type="number" min={0} step="1" value={row.platformFee} onChange={(e)=>update(row.service,"platformFee",Number(e.target.value))}/></label>
      <label>Payout %<input type="number" min={0} max={100} step="0.1" value={row.partnerPayoutPercent} onChange={(e)=>update(row.service,"partnerPayoutPercent",Number(e.target.value))}/></label>
      <button className="secondary" disabled={busy===row.service} onClick={()=>void save(row)}>{busy===row.service?"Saving…":"Save"}</button>
    </article>)}</div>
  </div>;
}



function WorkspacePage({eyebrow,title,copy,children}:{eyebrow:string;title:string;copy:string;children:React.ReactNode}){return <section className="workspace-page"><PageHeader eyebrow={eyebrow} title={title} description={copy}/>{children}</section>}
function StatsPage({title,stats}:{title:string;stats:string[][]}){return <WorkspacePage eyebrow="LIVE SUMMARY" title={title} copy="Calculated from current platform activity."><div className="stat-list">{stats.map((x)=><article key={x[0]}><span>{x[0]}</span><strong>{x[1]}</strong></article>)}</div></WorkspacePage>}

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
