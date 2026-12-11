import { createClient } from "npm:@supabase/supabase-js@2";
const SUPABASE_URL=Deno.env.get("SUPABASE_URL")??"";
const ANON=Deno.env.get("SUPABASE_ANON_KEY")??Deno.env.get("SUPABASE_PUBLISHABLE_KEY")??"";
const SERVICE=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"";
const UNIT="f5b1c86a-4d2e-4f3d-9a21-6f7c23b8e541";
const ORIGINS=new Set(["https://pqtuan399-maker.github.io","http://localhost:5173","http://127.0.0.1:5173"]);
const MONTHS=[
["2026-11","https://www.tonggiaophanhanoi.org/thang-muoi-mot-2026/"],
["2026-12","https://www.tonggiaophanhanoi.org/thang-muoi-hai-2026-2/"],
["2027-01","https://www.tonggiaophanhanoi.org/thang-gieng-2027/"],
["2027-02","https://www.tonggiaophanhanoi.org/thang-hai-2027/"],
["2027-03","https://www.tonggiaophanhanoi.org/thang-ba-2027/"],
["2027-04","https://www.tonggiaophanhanoi.org/thang-tu-2027/"],
["2027-05","https://www.tonggiaophanhanoi.org/thang-nam-2027/"],
["2027-06","https://www.tonggiaophanhanoi.org/thang-sau-2027/"],
["2027-07","https://www.tonggiaophanhanoi.org/thang-bay-2027/"],
["2027-08","https://www.tonggiaophanhanoi.org/thang-tam-2027/"],
["2027-09","https://www.tonggiaophanhanoi.org/thang-chin-2027/"],
["2027-10","https://www.tonggiaophanhanoi.org/thang-muoi-2027/"],
["2027-11","https://www.tonggiaophanhanoi.org/thang-muoi-mot-2027/"],
["2027-12","https://www.tonggiaophanhanoi.org/thang-muoi-hai-2027/"]];
function reply(status:number,body:Record<string,unknown>,origin:string){return new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json","Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"}});}
function toText(html:string){
 return html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi," ").replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi," ")
 .replace(/<br\s*\/?\s*>/gi,"\n").replace(/<\/(?:p|div|li|h[1-6]|tr|section|article|blockquote)>/gi,"\n")
 .replace(/<[^>]+>/g," ").replace(/&nbsp;|&#160;/gi," ").replace(/&amp;/gi,"&").replace(/&quot;/gi,'"')
 .replace(/&#39;|&apos;/gi,"'").replace(/&lt;/gi,"<").replace(/&gt;/gi,">")
 .replace(/&#(\d+);/g,(_,n)=>String.fromCodePoint(Number(n))).replace(/&#x([0-9a-f]+);/gi,(_,n)=>String.fromCodePoint(parseInt(n,16)))
 .replace(/[\t\u00a0 ]+/g," ").replace(/\n\s*\n+/g,"\n").trim();
}
function parseMonth(month:string,url:string,html:string){
 const plain=toText(html);
 const matches=[...plain.matchAll(/(?:^|\n)\s*Ngày\s+(\d{1,2})\s*(?:\([^\n)]*\))?\s*([^\n]*)/gi)];
 const [year,mon]=month.split("-").map(Number); const rows=[];
 for(let i=0;i<matches.length;i++){
  const m=matches[i], day=Number(m[1]), start=m.index??0, end=i+1<matches.length?(matches[i+1].index??plain.length):plain.length;
  const segment=plain.slice(start,end).trim(), lines=segment.split("\n").map(x=>x.trim()).filter(Boolean);
  const title=(lines[0]??"").replace(/^Ngày\s+\d{1,2}\s*(?:\([^)]*\))?\s*/i,"").trim();
  const rank=segment.match(/Bậc lễ\s*:\s*([^\n]+)/i)?.[1]?.trim()??null;
  const color=segment.match(/M(?:à|ầ)u phụng vụ\s*:\s*([^\n]+)/i)?.[1]?.trim()??null;
  let readings=segment.match(/Bài đọc(?: lễ)?\s*:\s*([^\n]+)/i)?.[1]?.trim()??null;
  if(!readings){const line=lines.find(x=>/^(?:Is|St|Xh|Ds|Đnl|Gs|Tl|Rm|1\s*Cr|2\s*Cr|Gl|Ep|Pl|Cl|1\s*Tx|2\s*Tx|1\s*Tm|2\s*Tm|Tt|Plm|Dt|Gc|1\s*Pr|2\s*Pr|1\s*Ga|2\s*Ga|3\s*Ga|Kn|Hc|Br|Ed|Đn|Hs|Ge|Am|Ab|Gn|Mk|Nk|Kb|Xp|Kg|Dcr|Ml|Tv|Cn|Gv|Dc|Cv|Mt|Mc|Lc|Ga)\b/i.test(x)); if(line) readings=line;}
  const date=new Date(Date.UTC(year,mon-1,day));
  if(date.getUTCFullYear()!==year||date.getUTCMonth()!==mon-1||date.getUTCDate()!==day) continue;
  if(!title&&!rank&&!color&&!readings) continue;
  const notes=lines.slice(1).filter(x=>!/^Bậc lễ\s*:/i.test(x)&&!/^M(?:à|ầ)u phụng vụ\s*:/i.test(x)&&!/^Bài đọc(?: lễ)?\s*:/i.test(x)&&x!==readings).join("\n");
  rows.push({liturgical_day:month+"-"+String(day).padStart(2,"0"),liturgical_title:title,liturgical_rank:rank,liturgical_color:color,readings,notes:notes.slice(0,12000),raw_text:segment.slice(0,16000),source_url:url,source_month:month,synced_at:new Date().toISOString()});
 }
 return [...new Map(rows.map(r=>[r.liturgical_day,r])).values()];
}
Deno.serve(async(req:Request)=>{
 const origin=req.headers.get("origin")??"";
 if(!ORIGINS.has(origin)) return new Response("Origin not allowed",{status:403});
 if(req.method==="OPTIONS") return new Response("ok",{headers:{"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"}});
 if(req.method!=="POST") return reply(405,{error:"Method not allowed"},origin);
 if(!SUPABASE_URL||!ANON||!SERVICE) return reply(500,{error:"Supabase function secrets are missing."},origin);
 const token=(req.headers.get("Authorization")??"").replace(/^Bearer\s+/i,"");
 if(!token) return reply(401,{error:"Authentication required."},origin);
 const auth=createClient(SUPABASE_URL,ANON,{auth:{persistSession:false,autoRefreshToken:false}});
 const admin=createClient(SUPABASE_URL,SERVICE,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:userData,error:userError}=await auth.auth.getUser(token);
 if(userError||!userData.user) return reply(401,{error:"Invalid session."},origin);
 const body=await req.json().catch(()=>({}));
 if(String(body.unit_id??"")!==UNIT) return reply(400,{error:"Unknown unit."},origin);
 const {data:permission,error:permissionError}=await admin.from("staff_permissions").select("user_id").eq("unit_id",UNIT).eq("user_id",userData.user.id).eq("role","ADMIN").eq("active",true).eq("email","github:337215555").maybeSingle();
 if(permissionError||!permission) return reply(403,{error:"Only the designated unit ADMIN may synchronize the liturgical calendar."},origin);
 const summary=[]; const allRows=[]; const failures=[];
 for(const [month,url] of MONTHS){
  try{
   const response=await fetch(url,{headers:{"User-Agent":"TNTT-LiturgicalCalendar/1.0","Accept":"text/html"},signal:AbortSignal.timeout(25000)});
   if(!response.ok) throw new Error("HTTP "+response.status);
   const html=await response.text(), rows=parseMonth(month,url,html);
   if(rows.length===0){
    if(month==="2027-12"&&/Chưa có dữ liệu cho tháng này/i.test(toText(html))){summary.push({month,rows:0,status:"not_published"});continue;}
    throw new Error("Không tìm thấy các mục ngày trong trang nguồn.");
   }
   if(rows.length<20) throw new Error("Chỉ đọc được "+rows.length+" ngày; từ chối ghi tháng chưa đầy đủ.");
   allRows.push(...rows); summary.push({month,rows:rows.length,status:"ready"});
  }catch(e){failures.push({month,error:String(e)});summary.push({month,rows:0,status:"failed"});}
 }
 if(!allRows.length) return reply(502,{error:"Không lấy được dữ liệu lịch từ TGP Hà Nội.",months:summary,failures},origin);
 for(let i=0;i<allRows.length;i+=100){
  const {error}=await admin.from("liturgical_days").upsert(allRows.slice(i,i+100),{onConflict:"liturgical_day"});
  if(error) return reply(500,{error:"Đọc được dữ liệu nhưng không ghi được vào lịch ứng dụng.",details:error.message,months:summary},origin);
 }
 return reply(200,{success:true,source:"Tổng Giáo phận Hà Nội · Lịch phụng vụ 2026–2027",imported:allRows.length,months:summary,failures,note:"Tháng chưa được công bố hoặc không lấy đủ dữ liệu không bị tạo ngày giả và không ghi đè dữ liệu hiện có."},origin);
});
