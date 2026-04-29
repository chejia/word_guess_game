const crypto = require("crypto");
const https = require("https");
const { URL } = require("url");

function randomString(size = 32) {
  return crypto.randomBytes(size).toString("hex").slice(0, size);
}

function sha256WithRsaSign(message, privateKey) {
  const signer = crypto.createSign("RSA-SHA256");
  signer.update(message);
  signer.end();
  return signer.sign(privateKey, "base64");
}

function requestJson(method, urlString, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(urlString);
    const data = body ? JSON.stringify(body) : "";
    const req = https.request(
      {
        protocol: url.protocol,
        hostname: url.hostname,
        port: url.port || 443,
        path: `${url.pathname}${url.search}`,
        method,
        headers: {
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(data),
          ...headers
        }
      },
      (res) => {
        let chunks = "";
        res.on("data", (part) => {
          chunks += part;
        });
        res.on("end", () => {
          const text = chunks || "{}";
          let parsed = {};
          try {
            parsed = JSON.parse(text);
          } catch (error) {
            parsed = { raw: text };
          }
          if (res.statusCode >= 200 && res.statusCode < 300) {
            resolve(parsed);
            return;
          }
          reject(new Error(parsed.message || `Wechat API error: ${res.statusCode}`));
        });
      }
    );

    req.on("error", (error) => reject(error));
    if (data) {
      req.write(data);
    }
    req.end();
  });
}

function getWechatPayAuthHeader({ mchId, serialNo, privateKey, method, pathname, body = "" }) {
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const nonceStr = randomString(24);
  const message = `${method}\n${pathname}\n${timestamp}\n${nonceStr}\n${body}\n`;
  const signature = sha256WithRsaSign(message, privateKey);
  return `WECHATPAY2-SHA256-RSA2048 mchid="${mchId}",nonce_str="${nonceStr}",timestamp="${timestamp}",serial_no="${serialNo}",signature="${signature}"`;
}

async function getOpenidByCode({ appId, appSecret, code }) {
  const api = `https://api.weixin.qq.com/sns/jscode2session?appid=${encodeURIComponent(appId)}&secret=${encodeURIComponent(appSecret)}&js_code=${encodeURIComponent(code)}&grant_type=authorization_code`;
  const data = await requestJson("GET", api, null, {});
  if (!data.openid) {
    throw new Error(data.errmsg || "openid获取失败");
  }
  return data.openid;
}

async function createJsapiOrder({
  appId,
  mchId,
  serialNo,
  privateKey,
  notifyUrl,
  openid,
  outTradeNo,
  description,
  totalFen
}) {
  const path = "/v3/pay/transactions/jsapi";
  const payload = {
    appid: appId,
    mchid: mchId,
    description,
    out_trade_no: outTradeNo,
    notify_url: notifyUrl,
    amount: { total: totalFen, currency: "CNY" },
    payer: { openid }
  };
  const body = JSON.stringify(payload);
  const authorization = getWechatPayAuthHeader({
    mchId,
    serialNo,
    privateKey,
    method: "POST",
    pathname: path,
    body
  });
  const data = await requestJson(
    "POST",
    `https://api.mch.weixin.qq.com${path}`,
    payload,
    { Authorization: authorization }
  );
  if (!data.prepay_id) {
    throw new Error("prepay_id获取失败");
  }
  return data.prepay_id;
}

function buildMiniProgramPayParams({ appId, mchId, privateKey, prepayId }) {
  const timeStamp = Math.floor(Date.now() / 1000).toString();
  const nonceStr = randomString(24);
  const packageValue = `prepay_id=${prepayId}`;
  const signType = "RSA";
  const message = `${appId}\n${timeStamp}\n${nonceStr}\n${packageValue}\n`;
  const paySign = sha256WithRsaSign(message, privateKey);
  return {
    appId,
    timeStamp,
    nonceStr,
    package: packageValue,
    signType,
    paySign,
    mchId
  };
}

async function queryOrderByOutTradeNo({ mchId, serialNo, privateKey, outTradeNo }) {
  const path = `/v3/pay/transactions/out-trade-no/${encodeURIComponent(outTradeNo)}?mchid=${encodeURIComponent(mchId)}`;
  const authorization = getWechatPayAuthHeader({
    mchId,
    serialNo,
    privateKey,
    method: "GET",
    pathname: path,
    body: ""
  });
  return requestJson("GET", `https://api.mch.weixin.qq.com${path}`, null, {
    Authorization: authorization
  });
}

function verifyWechatPaySignature({ platformCert, signature, timestamp, nonce, body }) {
  const verify = crypto.createVerify("RSA-SHA256");
  verify.update(`${timestamp}\n${nonce}\n${body}\n`);
  verify.end();
  return verify.verify(platformCert, signature, "base64");
}

function decryptNotifyResource({ apiV3Key, resource }) {
  const key = Buffer.from(apiV3Key, "utf8");
  const nonce = Buffer.from(resource.nonce, "utf8");
  const aad = Buffer.from(resource.associated_data || "", "utf8");
  const ciphertext = Buffer.from(resource.ciphertext, "base64");

  const authTag = ciphertext.subarray(ciphertext.length - 16);
  const data = ciphertext.subarray(0, ciphertext.length - 16);
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, nonce);
  decipher.setAuthTag(authTag);
  decipher.setAAD(aad);
  const decrypted = Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
  return JSON.parse(decrypted);
}

module.exports = {
  randomString,
  getOpenidByCode,
  createJsapiOrder,
  buildMiniProgramPayParams,
  queryOrderByOutTradeNo,
  verifyWechatPaySignature,
  decryptNotifyResource
};
