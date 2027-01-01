// Set this to your deployed backend's URL (Render/Railway/Fly/VPS).
const API_BASE="https://saveit-ivx2.onrender.com";
const input=document.querySelector("#video-url"),button=document.querySelector("#download"),paste=document.querySelector("#paste"),statusBox=document.querySelector("#status");
document.querySelector("#year").textContent=new Date().getFullYear();
function show(text,type="info"){statusBox.textContent=text;statusBox.className="status show "+type;}
function downloadFallback(blob,filename){
 const objectUrl=URL.createObjectURL(blob),a=document.createElement("a");
 a.href=objectUrl;a.download=filename||"saveit-video.mp4";a.rel="noopener";
 document.body.appendChild(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(objectUrl),60_000);
}
function fileNameFromResponse(response,fallback){
 const disposition=response.headers.get("Content-Disposition")||"";
 const match=disposition.match(/filename\*=UTF-8''([^;]+)|filename="?([^";]+)"?/i);
 if(match){try{return decodeURIComponent(match[1]||match[2]);}catch{return match[1]||match[2];}}
 return fallback||"saveit-video.mp4";
}
paste.addEventListener("click",async()=>{try{input.value=await navigator.clipboard.readText();input.focus();}catch{show("Clipboard access is unavailable. Paste the link into the box instead.","error");}});
button.addEventListener("click",async()=>{
 const raw=input.value.trim();if(!raw){show("Paste a video link first.","error");return;}
 let parsed;try{parsed=new URL(raw);}catch{show("Enter a valid video URL, including https://","error");return;}
 if(parsed.protocol!=="https:"){show("Only secure HTTPS links are accepted.","error");return;}
 button.disabled=true;button.textContent="Preparing your video…";
 try{
   const response=await fetch(API_BASE+"/api/resolve",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({url:raw})});
   const data=await response.json().catch(()=>({}));
   if(!response.ok||!data.downloadUrl)throw new Error(data.error||"We couldn't process this link. Check it and try again.");
   show("Video ready. Getting it ready to save…","info");
   const videoResponse=await fetch(API_BASE+data.downloadUrl);
   if(!videoResponse.ok)throw new Error("The video is ready, but we couldn't retrieve the file. Please try again.");
   const blob=await videoResponse.blob();
   const filename=fileNameFromResponse(videoResponse,data.filename);
   const ext=(filename.split(".").pop()||"mp4").toLowerCase();
   const mime=ext==="mov"?"video/quicktime":ext==="webm"?"video/webm":"video/mp4";
   const file=new File([blob],filename,{type:blob.type&&blob.type!=="application/octet-stream"?blob.type:mime});
   if(navigator.share&&navigator.canShare&&navigator.canShare({files:[file]})){
     button.textContent="Opening share sheet…";
     try{
       await navigator.share({files:[file],title:"SaveIt video"});
       show("Share sheet opened. Choose Save Video to add it to your Photos library.","success");
     }catch(error){
       if(error&&error.name==="AbortError"){show("Share cancelled. Your video has not been shared.","info");}
       else{downloadFallback(blob,filename);show("Your browser couldn't open the share sheet, so the video was downloaded. Open it and choose Save Video to add it to Photos.","info");}
     }
   }else{
     downloadFallback(blob,filename);
     show("Your video has been downloaded. On iPhone, open it from Downloads, tap Share, then choose Save Video to add it to Photos.","success");
   }
 }catch(error){show(error.message||"SaveIt couldn't reach its download service. Check your connection and try again.","error");}
 finally{button.disabled=false;button.textContent="Save to Photos ↗";}
});
input.addEventListener("keydown",e=>{if(e.key==="Enter")button.click();});