# 忍界对决联机服务器：静态游戏页面 + WebSocket 房间/输入转发，零第三方依赖
FROM node:22-alpine

ENV NODE_ENV=production
WORKDIR /app
COPY package.json server.js ./
COPY index.html ./
COPY css ./css
COPY js ./js

# 仅用于让容器内的联机大厅可访问；图片/说明不需要打进运行镜像
ENV PORT=3000
EXPOSE 3000

USER node
CMD ["node", "server.js"]
