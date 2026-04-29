FROM node:20-alpine

WORKDIR /app

# 仅安装后端依赖
COPY server/package.json server/package-lock.json* ./
RUN npm install --omit=dev

# 仅复制后端代码
COPY server/. .

ENV NODE_ENV=production
ENV PORT=80

EXPOSE 80

CMD ["node", "src/app.js"]
