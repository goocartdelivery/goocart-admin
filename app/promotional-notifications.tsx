"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";

type Audience = "ALL" | "NEW_30_DAYS" | "WITH_ORDERS" | "NO_ORDERS";
type Campaign = { id:string; title:string; body:string; imageUrl:string|null; offerTitle:string; offerDescription:string; offerCode:string; deepLink:string; audience:Audience; scheduledAt:string|null; status:string; targetUsers:number; acceptedByExpo:number; failed:number; sentAt:string|null; lastError:string|null; createdAt:string };
type ApiResponse<T> = { success:boolean; data?:T; error?:{message:string}; message?:string };
const audienceLabels:Record<Audience,string>={ALL:"All active customers",NEW_30_DAYS:"Joined in the last 30 days",WITH_ORDERS:"Customers with orders",NO_ORDERS:"Customers who have not ordered"};

async function request<T>(path:string,init?:RequestInit):Promise<T>{
  const scopedPath=path.startsWith("/campaigns")?(()=>{const scope=new URLSearchParams(window.location.search);const separator=path.includes("?")?"&":"?";const tenant=scope.get("tenantId");const branch=scope.get("branchId");return `${path}${tenant?`${separator}tenantId=${encodeURIComponent(tenant)}`:""}${branch?`${tenant?"&":separator}branchId=${encodeURIComponent(branch)}`:""}`;})():path;
  const response=await fetch(`/api/v1/admin${scopedPath}`,{...init,cache:"no-store",headers:{...(init?.body instanceof FormData?{}:{"content-type":"application/json"}),...init?.headers}});
  const result=await response.json() as ApiResponse<T>;
  if(!result.success||!result.data)throw new Error(result.error?.message||"Request failed");
  return result.data;
}

export function PromotionalNotifications(){
  const [campaigns,setCampaigns]=useState<Campaign[]>([]);
  const [counts,setCounts]=useState<Record<Audience,number>>({ALL:0,NEW_30_DAYS:0,WITH_ORDERS:0,NO_ORDERS:0});
  const [registeredDevices,setRegisteredDevices]=useState(0);
  const [title,setTitle]=useState("");const [body,setBody]=useState("");const [imageUrl,setImageUrl]=useState("");
  const [offerTitle,setOfferTitle]=useState("");const [offerDescription,setOfferDescription]=useState("");const [offerCode,setOfferCode]=useState("");const [deepLink,setDeepLink]=useState("");
  const [audience,setAudience]=useState<Audience>("ALL");const [scheduledAt,setScheduledAt]=useState("");
  const [busy,setBusy]=useState(false);const [uploading,setUploading]=useState(false);const [error,setError]=useState("");const [notice,setNotice]=useState("");
  const load=useCallback(async()=>{try{const [campaignResult,audienceResult]=await Promise.all([request<{campaigns:Campaign[]}>('/campaigns'),request<{audiences:Record<Audience,number>;registeredDevices:number}>('/campaigns/audience-counts')]);setCampaigns(campaignResult.campaigns);setCounts(audienceResult.audiences);setRegisteredDevices(audienceResult.registeredDevices);setError("");}catch(e){setError(e instanceof Error?e.message:"Could not load campaign history");}},[]);
  useEffect(()=>{const initial=setTimeout(()=>void load(),0);const timer=setInterval(()=>void load(),15000);return()=>{clearTimeout(initial);clearInterval(timer);};},[load]);
  const upload=async(file:File)=>{setUploading(true);setError("");try{const form=new FormData();form.set("file",file);const result=await request<{imageUrl:string}>("/uploads/banner?service=FOOD",{method:"POST",body:form});setImageUrl(result.imageUrl);}catch(e){setError(e instanceof Error?e.message:"Image upload failed");}finally{setUploading(false);}};
  const clearForm=()=>{setTitle("");setBody("");setImageUrl("");setOfferTitle("");setOfferDescription("");setOfferCode("");setDeepLink("");setAudience("ALL");setScheduledAt("");};
  const create=async(sendNow:boolean)=>{setBusy(true);setError("");setNotice("");try{const scope=new URLSearchParams(window.location.search);await request<{campaign:Campaign}>("/campaigns",{method:"POST",body:JSON.stringify({title,body,imageUrl,offerTitle,offerDescription,offerCode,deepLink,audience,tenantId:scope.get("tenantId")||undefined,branchId:scope.get("branchId")||undefined,scheduledAt:sendNow?null:scheduledAt?new Date(scheduledAt).toISOString():null,sendNow})});clearForm();setNotice(sendNow?"Campaign send started. Results will update here.":scheduledAt?"Campaign scheduled.":"Campaign saved as a draft.");await load();}catch(e){setError(e instanceof Error?e.message:"Could not create campaign");}finally{setBusy(false);}};
  const campaignAction=async(id:string,action:"send"|"pause")=>{setBusy(true);setError("");setNotice("");try{await request(`/campaigns/${id}/${action}`,{method:"POST",body:"{}"});setNotice(action==="send"?"Campaign send started.":"Campaign paused.");await load();}catch(e){setError(e instanceof Error?e.message:"Campaign action failed");}finally{setBusy(false);}};
  const ready=title.trim().length>=2&&body.trim().length>0&&!busy&&!uploading;
  return <section className="workspace-page">
    <div className="page-head"><small>PROMOTIONS</small><h1>Promotional Notifications</h1><p>Create image-led offers, choose customer groups, and send immediately or schedule the campaign.</p></div>
    {error&&<p className="auth-error">{error}</p>}{notice&&<p className="success-note">{notice}</p>}
    <section className="panel"><header><span><h2>New campaign</h2><small>{registeredDevices.toLocaleString()} customer devices have active push tokens. App permission is still required on the device.</small></span></header>
      <div className="auth-form inline-form">
        <label>Notification title<input maxLength={100} value={title} onChange={(e)=>setTitle(e.target.value)} placeholder="Weekend offer is live"/></label>
        <label>Notification message<input maxLength={300} value={body} onChange={(e)=>setBody(e.target.value)} placeholder="Save on your next order today"/></label>
        <label>Offer title (optional)<input maxLength={100} value={offerTitle} onChange={(e)=>setOfferTitle(e.target.value)} placeholder="Weekend special"/></label>
        <label>Offer details (optional)<input maxLength={300} value={offerDescription} onChange={(e)=>setOfferDescription(e.target.value)} placeholder="Get ₹50 off orders above ₹399"/></label>
        <label>Offer / coupon code (optional)<input maxLength={40} value={offerCode} onChange={(e)=>setOfferCode(e.target.value.toUpperCase())} placeholder="WEEKEND50"/></label>
        <label>App link (optional)<input maxLength={300} value={deepLink} onChange={(e)=>setDeepLink(e.target.value)} placeholder="goocart://offers"/></label>
        <label>Customer audience<select value={audience} onChange={(e)=>setAudience(e.target.value as Audience)}>{(Object.keys(audienceLabels) as Audience[]).map((key)=><option key={key} value={key}>{audienceLabels[key]} · {counts[key].toLocaleString()}</option>)}</select></label>
        <label>Schedule for (optional)<input type="datetime-local" value={scheduledAt} onChange={(e)=>setScheduledAt(e.target.value)}/></label>
      </div>
      <div className="image-upload"><label>Campaign image (optional)<div className="image-upload-controls"><input type="file" accept="image/jpeg,image/png,image/webp" disabled={uploading||busy} onChange={(e)=>{const file=e.target.files?.[0];if(file)void upload(file);e.currentTarget.value="";}}/>{uploading&&<small>Uploading image…</small>}{imageUrl&&<button type="button" className="secondary" onClick={()=>setImageUrl("")}>Remove image</button>}</div></label>{imageUrl&&<Image src={imageUrl} alt="Offer preview" width={640} height={320} unoptimized className="upload-preview"/>}</div>
      <p className="muted-note">Scheduling the campaign makes its push go live at that time. Include your offer details and app link so the customer app can open the matching offer.</p>
      <div className="row-actions"><button className="secondary" disabled={!ready||Boolean(scheduledAt)} onClick={()=>void create(false)}>{busy?"Saving…":"Save draft"}</button><button className="primary" disabled={!ready||Boolean(scheduledAt)} onClick={()=>void create(true)}>{busy?"Starting…":"Send now"}</button><button className="primary" disabled={!ready||!scheduledAt} onClick={()=>void create(false)}>{busy?"Scheduling…":"Schedule campaign"}</button></div>
    </section>
    <section className="panel"><header><span><h2>Campaign history</h2><small>Expo acceptance counts show tickets accepted by Expo, not confirmed device delivery.</small></span></header>
      {!campaigns.length?<p className="muted-note">No promotional campaigns yet.</p>:<div className="directory">{campaigns.map((campaign)=><article key={campaign.id}>
        {campaign.imageUrl?<Image src={campaign.imageUrl} alt="" width={80} height={80} unoptimized className="vendor-thumb"/>:<i>{campaign.title[0]||"P"}</i>}
        <span><b>{campaign.title}</b><small>{audienceLabels[campaign.audience]} · {campaign.scheduledAt?`scheduled ${new Date(campaign.scheduledAt).toLocaleString()}`:"created " + new Date(campaign.createdAt).toLocaleString()}</small><small>{campaign.offerTitle}{campaign.offerCode?` · ${campaign.offerCode}`:""}</small><small>{campaign.status==="SENT"?`${campaign.acceptedByExpo} accepted by Expo · ${campaign.failed} failed · audience ${campaign.targetUsers}`:campaign.status}{campaign.lastError?` · ${campaign.lastError}`:""}</small></span>
        <span className={`status status-${campaign.status.toLowerCase()}`}>● {campaign.status}</span>
        {campaign.status==="SCHEDULED"&&<button className="secondary" disabled={busy} onClick={()=>void campaignAction(campaign.id,"pause")}>Pause</button>}
        {["DRAFT","PAUSED","FAILED"].includes(campaign.status)&&<button className="primary" disabled={busy} onClick={()=>void campaignAction(campaign.id,"send")}>Send now</button>}
      </article>)}</div>}
    </section>
  </section>;
}
