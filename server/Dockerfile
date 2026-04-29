FROM node:20-alpine

WORKDIR /app

# 先复制依赖描述，利用 Docker 缓存
COPY package.json package-lock.json* ./
RUN npm install --omit=dev

# 再复制业务代码
COPY . .

# 云托管健康检查默认 80，支持通过 PORT 覆盖
ENV NODE_ENV=production
ENV PORT=80

EXPOSE 80

CMD ["node", "src/app.js"]
