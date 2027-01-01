// Set this to your deployed backend's URL (Render/Railway/Fly/VPS), e.g. "https://saveit-api.onrender.com"
const API_BASE="https://saveit-ivx2.onrender.com";
const input=document.querySelector("#video-url"),button=document.querySelector("#download"),paste=document.querySelector("#paste"),statusBox=document.querySelector("#status");
document.querySelector("#year").textContent=new Date().getFullYear();
function show(text,type="info"){statusBox.textContent=text;statusBox.className="status show "+type;}
paste.addEventListener("click",async()=>{try{input.value=await navigator.clipboard.readText();input.focus();}catch{show("Clipboard access is unavailable. Paste the link into the box instead.","error");}});
button.addEventListener("click",async()=>{
 const raw=input.value.trim();if(!raw){show("Paste a video link first.","error");return;}
 let parsed;try{parsed=new URL(raw);}catch{show("Enter a valid video URL, including https://","error");return;}
 if(parsed.protocol!=="https:"){show("Only secure HTTPS links are accepted.","error");return;}
 button.disabled=true;button.textContent="Downloading… please wait";
 try{
   const response=await fetch(API_BASE+"/api/resolve",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({url:raw})});
   const data=await response.json().catch(()=>({}));
   if(response.ok&&data.downloadUrl){
     const a=document.createElement("a");a.href=API_BASE+data.downloadUrl;a.download=data.filename||"saveit-video";a.rel="noopener";document.body.appendChild(a);a.click();a.remove();
     show("Your download is ready. If it did not start, check your browser's downloads.","success");
   }else{show(data.error||"We couldn't process this link. Check it and try again.","error");}
 }catch{show("SaveIt couldn't reach its download service. Check your connection and try again.","error");}
 finally{button.disabled=false;button.textContent="Download video ↗";}
});
input.addEventListener("keydown",e=>{if(e.key==="Enter")button.click();});