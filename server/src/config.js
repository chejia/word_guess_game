const fs = require("fs");
const path = require("path");
const dotenv = require("dotenv");

dotenv.config();

function resolvePath(inputPath) {
  if (!inputPath) {
    return "";
  }
  return path.isAbsolute(inputPath) ? inputPath : path.resolve(process.cwd(), inputPath);
}

function readEnv(name, fallback = "") {
  const value = String(process.env[name] || "").trim();
  return value || fallback;
}

function loadPem(filePath) {
  if (!filePath) {
    return "";
  }
  const abs = resolvePath(filePath);
  if (!fs.existsSync(abs)) {
    return "";
  }
  return fs.readFileSync(abs, "utf8");
}

function loadPemFromEnvOrFile(pemEnvName, pathEnvName) {
  const pem = readEnv(pemEnvName);
  if (pem) {
    return pem.replace(/\\n/g, "\n");
  }
  return loadPem(readEnv(pathEnvName));
}

const config = {
  port: Number(process.env.PORT || 80),
  wx: {
    appId: readEnv("WX_APPID"),
    appSecret: readEnv("WX_APPSECRET")
  },
  pay: {
    mchId: readEnv("WX_MCH_ID"),
    mchSerialNo: readEnv("WX_MCH_SERIAL_NO"),
    privateKey: loadPemFromEnvOrFile("WX_PAY_PRIVATE_KEY_PEM", "WX_PAY_PRIVATE_KEY_PATH"),
    platformCert: loadPemFromEnvOrFile("WX_PAY_PLATFORM_CERT_PEM", "WX_PAY_PLATFORM_CERT_PATH"),
    notifyUrl: readEnv("WX_PAY_NOTIFY_URL"),
    apiV3Key: readEnv("WX_PAY_API_V3_KEY"),
    priceFen: Number(process.env.PRICE_FEN || 990)
  }
};

function getPaymentConfigIssues() {
  const issues = [];
  if (!config.wx.appId) issues.push("WX_APPID");
  if (!config.wx.appSecret) issues.push("WX_APPSECRET");
  if (!config.pay.mchId) issues.push("WX_MCH_ID");
  if (!config.pay.mchSerialNo) issues.push("WX_MCH_SERIAL_NO");
  if (!config.pay.notifyUrl) issues.push("WX_PAY_NOTIFY_URL");
  if (!config.pay.apiV3Key) issues.push("WX_PAY_API_V3_KEY");
  if (!config.pay.privateKey) issues.push("WX_PAY_PRIVATE_KEY_PEM or WX_PAY_PRIVATE_KEY_PATH");
  if (!config.pay.platformCert) issues.push("WX_PAY_PLATFORM_CERT_PEM or WX_PAY_PLATFORM_CERT_PATH");
  return issues;
}

module.exports = {
  config,
  getPaymentConfigIssues
};
