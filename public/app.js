const API_BASE="https://saveit-ivx2.onrender.com";
const input=document.querySelector("#video-url"),button=document.querySelector("#download"),paste=document.querySelector("#paste"),statusBox=document.querySelector("#status");
document.querySelector("#year").textContent=new Date().getFullYear();

function show(message,type="info"){
  statusBox.textContent=message;
  statusBox.className="status show "+type;
}
function setBusy(busy){
  button.disabled=busy;
  button.textContent=busy?"Preparing your video…":"Save to Photos ↗";
}
function downloadNormally(url,filename){
  const link=document.createElement("a");
  link.href=url;
  link.download=filename||"saveit-video";
  link.rel="noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
}
paste.addEventListener("click",async()=>{
  try{input.value=await navigator.clipboard.readText();input.focus();}
  catch{show("Clipboard access is unavailable. Paste the link into the box instead.","error");}
});

button.addEventListener("click",async()=>{
  const raw=input.value.trim();
  if(!raw){show("Paste a video link first.","error");return;}
  let parsed;
  try{parsed=new URL(raw);}catch{show("Enter a valid video URL, including https://","error");return;}
  if(parsed.protocol!=="https:"){show("Only secure HTTPS links are accepted.","error");return;}

  setBusy(true);
  show("SaveIt is retrieving your video…");
  try{
    const response=await fetch(API_BASE+"/api/resolve",{
      method:"POST",
      headers:{"Content-Type":"application/json"},
      body:JSON.stringify({url:raw})
    });
    const data=await response.json().catch(()=>({}));
    if(!response.ok||!data.downloadUrl){
      show(data.error||"We couldn't process this link. Check it and try again.","error");
      return;
    }

    const fileUrl=API_BASE+data.downloadUrl;
    if(navigator.share&&navigator.canShare){
      show("Video ready. Preparing the iPhone share sheet…");
      try{
        const fileResponse=await fetch(fileUrl);
        if(!fileResponse.ok)throw new Error("The video file could not be opened.");
        const blob=await fileResponse.blob();
        const ext=(data.filename||"video.mp4").split(".").pop().toLowerCase();
        const mime=ext==="mov"?"video/quicktime":ext==="webm"?"video/webm":"video/mp4";
        const videoFile=new File([blob],data.filename||"saveit-video.mp4",{type:blob.type||mime});
        if(!navigator.canShare({files:[videoFile]}))throw new Error("File sharing is not supported here.");
        await navigator.share({files:[videoFile],title:"Save video"});
        show("Share sheet opened. Choose Save Video to add it to Photos.","success");
      }catch(error){
        if(error&&error.name==="AbortError"){
          show("Sharing was cancelled. You can try again or download the video.","info");
        }else{
          downloadNormally(fileUrl,data.filename);
          show("This browser couldn't open the Photos share flow, so your video was sent to Downloads instead.","info");
        }
      }
    }else{
      downloadNormally(fileUrl,data.filename);
      show("Your video is downloading. On iPhone, open it and use Share → Save Video to add it to Photos.","success");
    }
  }catch{
    show("SaveIt couldn't reach its download service. Check your connection and try again.","error");
  }finally{setBusy(false);}
});
input.addEventListener("keydown",event=>{if(event.key==="Enter")button.click();});
