FROM node:22-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg python3 python3-pip ca-certificates \
 && pip3 install --break-system-packages --no-cache-dir -U "yt-dlp[default]" \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY . .
RUN chmod +x start.sh && chown -R node:node /app
USER node
ENV PORT=8787 HOME=/home/node
EXPOSE 8787
CMD ["./start.sh"]
