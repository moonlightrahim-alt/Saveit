# SaveIt
Video downloader for public Instagram, TikTok, YouTube, Facebook and X links.

## Run on your computer
Install Node 22+, ffmpeg and yt-dlp (`pip install -U "yt-dlp[default]"`), then:

    npm start

Open http://localhost:8787

## Put it online
Upload this folder to a GitHub repo, then deploy it on a host that runs Docker (Render, Railway, Fly.io or a VPS).
The Dockerfile installs everything. Cloudflare Pages/Workers alone cannot run it.

## Good to know
- No watermark is added. TikTok's stamped copy is skipped. Logos or text the creator put in the video stay.
- Public videos only. Private or login-only posts fail.
- YouTube and Instagram often block cloud-server addresses, so some links may work at home but not online.
- Sites change often: redeploy (without build cache) to get the newest yt-dlp.
- Limits: 30 minutes, 300 MB, 1080p. Files are deleted after 10 minutes.
- Only download videos you own or have permission to save. Platform terms may restrict downloading.
