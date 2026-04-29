# Node Payment Backend

用于对接小程序前端支付流程，提供以下接口：

- `POST /api/pay/wechat/create-order`
- `POST /api/pay/wechat/verify-order`
- `POST /api/pay/wechat/notify`

## 1. 安装依赖

```bash
cd server
npm install
```

## 2. 配置环境变量

复制模板并填写：

```bash
cp .env.example .env
```

关键配置：

- `WX_APPID`：小程序 AppID
- `WX_APPSECRET`：小程序密钥
- `WX_MCH_ID`：微信支付商户号
- `WX_MCH_SERIAL_NO`：商户证书序列号
- `WX_PAY_PRIVATE_KEY_PATH`：商户私钥 PEM 文件路径
- `WX_PAY_PLATFORM_CERT_PATH`：微信支付平台证书 PEM 文件路径
- `WX_PAY_NOTIFY_URL`：支付回调完整 URL（公网可访问）
- `WX_PAY_API_V3_KEY`：APIv3 密钥（32位）

## 3. 启动服务

```bash
npm run dev
```

健康检查：

```bash
GET /health
```

## 4. 前端对接

小程序里设置 `miniprogram/utils/payment-config.js`：

- `apiBaseUrl` 改成后端公网地址（HTTPS）

示例：

```js
apiBaseUrl: "https://your-domain.com"
```

## 5. 线上部署建议

- 部署到腾讯云云托管/云开发云托管
- 在小程序后台配置 request 合法域名
- `notify` 回调地址必须可公网访问
- 支付完成后以回调和订单查询双重确认

## 6. 微信云托管部署（容器）

本项目已内置：

- `Dockerfile`
- `.dockerignore`
- `PORT` 环境变量监听

部署步骤：

1. 打开微信云开发控制台 -> 云托管 -> 新建服务
2. 代码来源选择你的 Git 仓库（或手动上传）
3. 服务根目录选择 `server`
4. 构建方式选择 `Dockerfile`
5. 配置环境变量（建议在云端直接配 PEM 文本）：
   - `WX_PAY_PRIVATE_KEY_PEM`
   - `WX_PAY_PLATFORM_CERT_PEM`
   - 其余参考 `.env.example`
6. 设置公网访问并绑定 HTTPS 域名
7. 把小程序 `miniprogram/utils/payment-config.js` 的 `apiBaseUrl` 指向该域名

注意：

- 云托管里不要上传 `.env`，改为控制台环境变量
- 回调地址 `WX_PAY_NOTIFY_URL` 必须与实际线上域名一致
- 若环境变量未配齐，服务仍可启动；支付接口会返回 `payment config incomplete`
- 可访问 `/health` 查看 `missingEnv` 列表
