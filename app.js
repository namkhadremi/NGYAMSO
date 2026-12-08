import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { SUPABASE_URL, SUPABASE_ANON_KEY, BANK_NAME, BANK_ACCOUNT_NUMBER } from "./config.js";

const configured = SUPABASE_URL.startsWith("https://") && !SUPABASE_URL.includes("PASTE_") && !SUPABASE_ANON_KEY.includes("PASTE_");
const supabase = configured ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null;
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const services = [
  ["Plumbing","🚿","Leakage, taps, pipes, drainage and bathroom plumbing."],
  ["Carpentry","🪚","Doors, windows, cabinets and custom woodwork."],
  ["Electrical","💡","Wiring, switches, sockets, lighting and fault checks."],
  ["Tiling","▦","Floor and wall tiling, replacement and grouting."],
  ["Painting","🖌️","Interior, exterior, ceiling and wall painting."],
  ["Fabrication","🛠️","Welding, gates, railings and custom metalwork."],
  ["Furniture Repair","🪑","Sofa, table, chair and cabinet repair."]
];
let currentUser = null;
let currentProfile = null;
let bookingsCache = [];

$("#year").textContent = new Date().getFullYear();
$("#bank-name-display").textContent = BANK_NAME;
$("#account-number-display").textContent = BANK_ACCOUNT_NUMBER;
$("#service-grid").innerHTML = services.map(([name,icon,desc]) => `<article class="service-card"><div class="service-icon">${icon}</div><h3>${name}</h3><p>${desc}</p><button data-service="${name}">Book this service →</button></article>`).join("");
$("#booking-service").innerHTML += services.map(([name]) => `<option>${name}</option>`).join("");
$("#preferred-date").min = new Date().toISOString().slice(0,10);

function toast(message, error=false) {
  const el=$("#toast"); el.textContent=message; el.className=`toast show${error?" error":""}`;
  setTimeout(()=>el.className="toast",4000);
}
function showView(name) {
  $$(".view").forEach(v=>v.classList.remove("active"));
  $(`#${name}-view`).classList.add("active");
  window.scrollTo(0,0);
}
function showAuth(mode="login") {
  showView("auth");
  $("#login-form-wrap").hidden=mode!=="login";
  $("#signup-form-wrap").hidden=mode!=="signup";
}
function activateTab(tab) {
  $$(".tab-panel").forEach(p=>p.classList.remove("active"));
  $(`#tab-${tab}`).classList.add("active");
  $$(".side-link[data-tab]").forEach(b=>b.classList.toggle("selected",b.dataset.tab===tab));
  if(tab==="bookings") loadBookings();
  if(tab==="admin") loadAdminBookings();
  window.scrollTo(0,0);
}
function escapeHTML(value="") {
  return String(value).replace(/[&<>"']/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}
function statusClass(status="Submitted") {
  if(["Completed","Payment Verified","Booking Confirmed"].includes(status)) return "green";
  if(status==="Cancelled"||status==="Rejected") return "red";
  return "";
}
function bookingRows(rows, admin=false) {
  if(!rows.length) return `<p class="empty-state">No bookings found yet.</p>`;
  return `<table><thead><tr><th>Booking ID</th><th>Service</th><th>Date</th><th>Status</th>${admin?"<th>Customer</th>":""}<th>Action</th></tr></thead><tbody>${rows.map(b=>`<tr><td>${escapeHTML(b.booking_code||b.id.slice(0,8))}</td><td>${escapeHTML(b.service)}</td><td>${escapeHTML(b.preferred_date||"Not set")}</td><td><span class="status ${statusClass(b.status)}">${escapeHTML(b.status)}</span></td>${admin?`<td>${escapeHTML(b.customer_name||"Customer")}</td>`:""}<td>${admin?`<button class="text-button" data-admin-booking="${b.id}">Review</button>`:`<button class="text-button" data-pay-booking="${b.id}">Payment details</button>`}</td></tr>`).join("")}</tbody></table>`;
}
async function ensureConfigured() {
  if(!supabase) { toast("Connect Supabase first. Follow the README setup instructions.",true); return false; }
  return true;
}
async function loadProfile() {
  const {data,error}=await supabase.from("profiles").select("*").eq("id",currentUser.id).single();
  if(error) { toast("Could not load your profile: "+error.message,true); return; }
  currentProfile=data;
  const name=data.full_name||currentUser.email;
  $("#side-user-name").textContent=name;
  $("#side-user-email").textContent=currentUser.email;
  $("#user-avatar").textContent=name.charAt(0).toUpperCase();
  $("#welcome-heading").textContent=`Welcome back, ${name.split(" ")[0]}.`;
  $$(".admin-only").forEach(el=>el.hidden=data.role!=="admin");
}
async function enterApp() {
  await loadProfile();
  showView("app");
  activateTab("overview");
  await loadBookings(true);
}
async function loadBookings(overview=false) {
  if(!currentUser) return;
  const {data,error}=await supabase.from("bookings").select("*").eq("user_id",currentUser.id).order("created_at",{ascending:false});
  if(error){toast(error.message,true);return;}
  bookingsCache=data||[];
  $("#stat-total").textContent=bookingsCache.length;
  $("#stat-pending").textContent=bookingsCache.filter(b=>!["Completed","Cancelled"].includes(b.status)).length;
  $("#stat-confirmed").textContent=bookingsCache.filter(b=>b.status==="Booking Confirmed"||b.status==="Technician Assigned").length;
  $("#stat-completed").textContent=bookingsCache.filter(b=>b.status==="Completed").length;
  if(overview) $("#recent-bookings").innerHTML=bookingRows(bookingsCache.slice(0,5));
  else $("#all-bookings").innerHTML=bookingRows(bookingsCache);
}
async function loadAdminBookings() {
  const {data,error}=await supabase.from("bookings").select("*").order("created_at",{ascending:false});
  if(error){$("#admin-bookings").textContent="Unable to load requests: "+error.message;return;}
  $("#admin-bookings").innerHTML=bookingRows(data||[],true);
}
async function uploadFile(file,path) {
  const {error}=await supabase.storage.from("ngyamso-uploads").upload(path,file,{upsert:false,contentType:file.type});
  if(error) throw error;
  return path;
}
function openPayment(bookingId) {
  $("#payment-booking-id").value=bookingId;
  $("#payment-dialog").showModal();
}
async function submitPayment(form) {
  const fd=new FormData(form), file=$("#payment-evidence").files[0], bookingId=fd.get("booking_id");
  if(!file) throw new Error("Please upload your transaction screenshot.");
  if(!file.type.startsWith("image/")||file.size>5*1024*1024) throw new Error("Please upload an image smaller than 5 MB.");
  const path=`${currentUser.id}/payments/${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g,"_")}`;
  await uploadFile(file,path);
  const {error}=await supabase.from("payments").insert({
    booking_id:bookingId,user_id:currentUser.id,amount:Number(fd.get("amount")),
    rrno:fd.get("rrno").trim(),transaction_date:fd.get("transaction_date"),
    evidence_path:path,status:"Pending Verification"
  });
  if(error) throw error;
  $("#payment-dialog").close(); form.reset(); toast("Payment evidence submitted. NGYAMSO will verify it.");
}
async function adminReview(bookingId) {
  const booking=bookingsCache.find(b=>b.id===bookingId);
  const {data:payments}=await supabase.from("payments").select("*").eq("booking_id",bookingId).order("created_at",{ascending:false});
  let details=`Booking: ${bookingId}\nService: ${booking?.service}\nCustomer: ${booking?.customer_name}\nDescription: ${booking?.description}\nAddress: ${booking?.address}\nGPS: ${booking?.latitude||"—"}, ${booking?.longitude||"—"}\n\nPayments:`;
  (payments||[]).forEach(p=>details+=`\nAmount: Nu. ${p.amount}\nRRNO: ${p.rrno}\nPayment status: ${p.status}`);
  const action=prompt(details+"\n\nEnter new booking status exactly (Submitted, Payment Under Verification, Payment Verified, Booking Confirmed, Technician Assigned, Work in Progress, Completed, Cancelled). Leave blank to cancel.");
  if(!action) return;
  const allowed=["Submitted","Payment Under Verification","Payment Verified","Booking Confirmed","Technician Assigned","Work in Progress","Completed","Cancelled"];
  if(!allowed.includes(action)){toast("That status is not recognised.",true);return;}
  const {error}=await supabase.from("bookings").update({status:action}).eq("id",bookingId);
  if(error) toast(error.message,true); else {toast("Booking status updated.");loadAdminBookings();}
}
document.addEventListener("click",async e=>{
  const action=e.target.closest("[data-action]")?.dataset.action;
  if(action==="show-login") showAuth("login");
  if(action==="show-signup") showAuth("signup");
  if(action==="home") showView("home");
  if(action==="book") { if(currentUser){showView("app");activateTab("book");}else showAuth("signup"); }
  if(action==="logout"){await supabase?.auth.signOut();currentUser=null;currentProfile=null;showView("home");toast("You have logged out.");}
  if(action==="close-payment") $("#payment-dialog").close();
  const tab=e.target.closest("[data-tab]")?.dataset.tab;
  if(tab){if(!currentUser){showAuth("login");return;}activateTab(tab);}
  const service=e.target.closest("[data-service]")?.dataset.service;
  if(service){if(!currentUser){showAuth("signup");return;}showView("app");activateTab("book");$("#booking-service").value=service;}
  const pay=e.target.closest("[data-pay-booking]")?.dataset.payBooking;
  if(pay) openPayment(pay);
  const admin=e.target.closest("[data-admin-booking]")?.dataset.adminBooking;
  if(admin) adminReview(admin);
});
$("#menu-toggle").addEventListener("click",()=>$("#main-nav").classList.toggle("mobile-open"));
$("#login-form").addEventListener("submit",async e=>{
  e.preventDefault();if(!await ensureConfigured())return;
  const fd=new FormData(e.currentTarget);
  const {data,error}=await supabase.auth.signInWithPassword({email:fd.get("email"),password:fd.get("password")});
  if(error){toast(error.message,true);return;}currentUser=data.user;await enterApp();
});
$("#signup-form").addEventListener("submit",async e=>{
  e.preventDefault();if(!await ensureConfigured())return;
  const fd=new FormData(e.currentTarget);
  const {data,error}=await supabase.auth.signUp({email:fd.get("email"),password:fd.get("password"),options:{data:{full_name:fd.get("full_name"),phone:fd.get("phone")}}});
  if(error){toast(error.message,true);return;}
  if(data.session){currentUser=data.user;await enterApp();}
  else toast("Account created. Check your email to confirm, then log in.");
});
$("#get-location").addEventListener("click",()=>{
  if(!navigator.geolocation){toast("GPS is not supported by this browser.",true);return;}
  $("#gps-status").textContent="Getting your location...";
  navigator.geolocation.getCurrentPosition(pos=>{
    $("#latitude").value=pos.coords.latitude;$("#longitude").value=pos.coords.longitude;
    $("#gps-status").textContent=`Location added: ${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)}`;
  },err=>{$("#gps-status").textContent="Location unavailable. Please enter your address.";toast(err.message,true);},{enableHighAccuracy:true,timeout:12000});
});
$("#booking-form").addEventListener("submit",async e=>{
  e.preventDefault();if(!await ensureConfigured()||!currentUser)return;
  const form=e.currentTarget,fd=new FormData(form),photos=[...$("#booking-photos").files];
  if(photos.length>5){toast("You can upload up to 5 photos.",true);return;}
  if(photos.some(f=>!f.type.startsWith("image/")||f.size>5*1024*1024)){toast("Each photo must be an image smaller than 5 MB.",true);return;}
  const btn=form.querySelector('button[type="submit"]');btn.disabled=true;btn.textContent="Submitting...";
  try{
    const paths=[];
    for(const file of photos){const path=`${currentUser.id}/bookings/${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g,"_")}`;paths.push(await uploadFile(file,path));}
    const {data,error}=await supabase.from("bookings").insert({
      user_id:currentUser.id,customer_name:currentProfile?.full_name||currentUser.email,
      phone:currentProfile?.phone||"",service:fd.get("service"),description:fd.get("description"),
      preferred_date:fd.get("preferred_date"),preferred_time:fd.get("preferred_time"),
      urgency:fd.get("urgency"),address:fd.get("address"),directions:fd.get("directions"),
      latitude:fd.get("latitude")?Number(fd.get("latitude")):null,
      longitude:fd.get("longitude")?Number(fd.get("longitude")):null,photo_paths:paths,status:"Submitted"
    }).select().single();
    if(error)throw error;
    form.reset();$("#gps-status").textContent="No GPS location added yet.";toast(`Booking submitted. Reference: ${data.booking_code}`);
    activateTab("bookings");
  }catch(err){toast(err.message||"Could not submit booking.",true);}
  finally{btn.disabled=false;btn.textContent="Submit service request →";}
});
$("#payment-form").addEventListener("submit",async e=>{
  e.preventDefault();try{await submitPayment(e.currentTarget);await loadBookings();}catch(err){toast(err.message,true);}
});
supabase?.auth.onAuthStateChange((_event,session)=>{
  if(session?.user&&!currentUser){currentUser=session.user;setTimeout(()=>enterApp(),0);}
  if(!session){currentUser=null;currentProfile=null;}
});
if(supabase){
  supabase.auth.getSession().then(({data})=>{if(data.session){currentUser=data.session.user;enterApp();}});
}
if(!configured) console.info("NGYAMSO: Add Supabase URL and anon key in config.js to enable accounts, bookings and uploads.");
