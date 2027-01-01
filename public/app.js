const API_BASE="https://saveit-ivx2.onrender.com";
const input=document.querySelector("#video-url"),button=document.querySelector("#download"),paste=document.querySelector("#paste"),statusBox=document.querySelector("#status"),shareSite=document.querySelector("#share-site");
const previewScreen=document.querySelector("#preview-screen"),video=document.querySelector("#video-preview");
let currentVideo=null,previewTimer=null,requestNumber=0;
document.querySelector("#year").textContent=new Date().getFullYear();

shareSite.addEventListener("click",async()=>{
  const shareData={title:"SaveIt — Paste. Preview. Save.",text:"Save videos simply with SaveIt. Paste a link, preview your video, and save it.",url:window.location.href};
  try{
    if(navigator.share){await navigator.share(shareData);}
    else if(navigator.clipboard&&navigator.clipboard.writeText){
      await navigator.clipboard.writeText(shareData.url);
      show("SaveIt link copied. Share it with your friends!","success");
    }else{
      window.prompt("Copy this link to share SaveIt:",shareData.url);
    }
  }catch(error){
    if(error&&error.name!=="AbortError")show("Couldn't open sharing. You can copy the website link from your browser.","error");
  }
});

function show(message,type="info"){
  statusBox.textContent=message;
  statusBox.className="status show "+type;
}
function setBusy(busy){
  button.disabled=busy||!currentVideo;
  button.textContent=busy?"Preparing your video…":"Save to Photos ↗";
}
function downloadNormally(url,filename){
  const link=document.createElement("a");
  link.href=url;link.download=filename||"saveit-video";link.rel="noopener";
  document.body.appendChild(link);link.click();link.remove();
}
function clearPreview(){
  requestNumber++;
  currentVideo=null;
  video.pause();video.removeAttribute("src");video.load();
  previewScreen.hidden=true;
  setBusy(false);
}
async function createPreview(){
  const raw=input.value.trim();
  if(!raw)return;
  let parsed;
  try{parsed=new URL(raw);}catch{return;}
  if(parsed.protocol!=="https:")return;
  const thisRequest=++requestNumber;
  currentVideo=null;video.pause();video.removeAttribute("src");video.load();
  previewScreen.hidden=false;
  previewScreen.classList.add("loading");
  setBusy(true);
  show("Getting your video ready for preview…");
  try{
    const response=await fetch(API_BASE+"/api/resolve",{
      method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({url:raw})
    });
    const data=await response.json().catch(()=>({}));
    if(thisRequest!==requestNumber)return;
    if(!response.ok||!data.downloadUrl||!data.previewUrl){
      previewScreen.hidden=true;
      show(data.error||"We couldn't load a preview for this link. Check it and try again.","error");
      return;
    }
    currentVideo={fileUrl:API_BASE+data.downloadUrl,previewUrl:API_BASE+data.previewUrl,filename:data.filename||"saveit-video.mp4"};
    video.src=currentVideo.previewUrl;
    previewScreen.classList.remove("loading");
    setBusy(false);
    show("Your video is ready. Press play to preview it, then save it when you're happy.","success");
  }catch{
    if(thisRequest===requestNumber){previewScreen.hidden=true;show("SaveIt couldn't reach its video service. Check your connection and try again.","error");}
  }finally{
    if(thisRequest===requestNumber){previewScreen.classList.remove("loading");setBusy(false);}
  }
}
function schedulePreview(){
  clearTimeout(previewTimer);
  clearPreview();
  const raw=input.value.trim();
  if(!raw)return;
  previewTimer=setTimeout(createPreview,850);
}
paste.addEventListener("click",async()=>{
  try{
    input.value=await navigator.clipboard.readText();input.focus();schedulePreview();
  }catch{show("Clipboard access is unavailable. Paste the link into the box instead.","error");}
});
input.addEventListener("input",schedulePreview);
input.addEventListener("keydown",event=>{if(event.key==="Enter"){clearTimeout(previewTimer);createPreview();}});

button.addEventListener("click",async()=>{
  if(!currentVideo){show("Paste a video link and wait for its preview first.","error");return;}
  setBusy(true);show("Preparing your video…");
  const {fileUrl,filename}=currentVideo;
  if(navigator.share&&navigator.canShare){
    try{
      const fileResponse=await fetch(fileUrl);
      if(!fileResponse.ok)throw new Error("The video file could not be opened.");
      const blob=await fileResponse.blob();
      const ext=filename.split(".").pop().toLowerCase();
      const mime=ext==="mov"?"video/quicktime":ext==="webm"?"video/webm":"video/mp4";
      const videoFile=new File([blob],filename,{type:blob.type||mime});
      if(!navigator.canShare({files:[videoFile]}))throw new Error("File sharing is not supported here.");
      await navigator.share({files:[videoFile],title:"Save video"});
      show("Share sheet opened. Choose Save Video to add it to Photos.","success");
    }catch(error){
      if(error&&error.name==="AbortError")show("Sharing was cancelled. Your preview is still here.","info");
      else{downloadNormally(fileUrl,filename);show("This browser couldn't open the Photos share flow, so your video was sent to Downloads instead.","info");}
    }
  }else{
    downloadNormally(fileUrl,filename);
    show("Your video is downloading. On iPhone, open it and use Share → Save Video to add it to Photos.","success");
  }
  setBusy(false);
});
video.addEventListener("error",()=>{if(currentVideo)show("This video format may not play in your browser. You can still try saving the file.","error");});
