const express = require("express");
const { v4: uuidv4 } = require("uuid");
const { config, getPaymentConfigIssues } = require("../config");
const {
  getOpenidByCode,
  createJsapiOrder,
  buildMiniProgramPayParams,
  queryOrderByOutTradeNo,
  verifyWechatPaySignature,
  decryptNotifyResource
} = require("../utils/wechat-pay");
const { saveOrder, getOrder, markOrderPaid } = require("../services/store");

const router = express.Router();

function ensurePaymentReady(res) {
  const issues = getPaymentConfigIssues();
  if (issues.length === 0) {
    return true;
  }
  res.status(503).json({
    message: "payment config incomplete",
    missing: issues
  });
  return false;
}

router.post("/create-order", async (req, res) => {
  try {
    if (!ensurePaymentReady(res)) {
      return;
    }
    const { code, productId, productName, amountFen } = req.body || {};
    if (!code) {
      res.status(400).json({ message: "code is required" });
      return;
    }

    const openid = await getOpenidByCode({
      appId: config.wx.appId,
      appSecret: config.wx.appSecret,
      code
    });

    const outTradeNo = `WG${Date.now()}${uuidv4().replace(/-/g, "").slice(0, 8)}`;
    const totalFen = Number(amountFen || config.pay.priceFen);
    const description = String(productName || "永久版解锁");

    const prepayId = await createJsapiOrder({
      appId: config.wx.appId,
      mchId: config.pay.mchId,
      serialNo: config.pay.mchSerialNo,
      privateKey: config.pay.privateKey,
      notifyUrl: config.pay.notifyUrl,
      openid,
      outTradeNo,
      description,
      totalFen
    });

    const payment = buildMiniProgramPayParams({
      appId: config.wx.appId,
      mchId: config.pay.mchId,
      privateKey: config.pay.privateKey,
      prepayId
    });

    saveOrder({
      outTradeNo,
      openid,
      productId: String(productId || "pro_lifetime_unlock"),
      productName: description,
      totalFen,
      status: "CREATED",
      createdAt: new Date().toISOString()
    });

    res.json({ orderNo: outTradeNo, payment });
  } catch (error) {
    res.status(500).json({ message: error.message || "create order failed" });
  }
});

router.post("/verify-order", async (req, res) => {
  try {
    if (!ensurePaymentReady(res)) {
      return;
    }
    const { orderNo } = req.body || {};
    if (!orderNo) {
      res.status(400).json({ message: "orderNo is required" });
      return;
    }

    const remote = await queryOrderByOutTradeNo({
      mchId: config.pay.mchId,
      serialNo: config.pay.mchSerialNo,
      privateKey: config.pay.privateKey,
      outTradeNo: orderNo
    });

    const success = remote.trade_state === "SUCCESS";
    if (success) {
      markOrderPaid(orderNo, new Date().toISOString());
    }
    res.json({
      paid: success,
      status: remote.trade_state || "UNKNOWN",
      transactionId: remote.transaction_id || ""
    });
  } catch (error) {
    const localOrder = getOrder(req.body && req.body.orderNo);
    res.status(200).json({
      paid: Boolean(localOrder && localOrder.status === "PAID"),
      status: localOrder ? localOrder.status : "UNKNOWN"
    });
  }
});

router.post("/notify", async (req, res) => {
  try {
    if (!ensurePaymentReady(res)) {
      return;
    }
    const signature = req.header("Wechatpay-Signature");
    const timestamp = req.header("Wechatpay-Timestamp");
    const nonce = req.header("Wechatpay-Nonce");
    const body = req.body.toString("utf8");

    const verified = verifyWechatPaySignature({
      platformCert: config.pay.platformCert,
      signature,
      timestamp,
      nonce,
      body
    });
    if (!verified) {
      res.status(401).json({ code: "FAIL", message: "invalid signature" });
      return;
    }

    const payload = JSON.parse(body);
    const decrypted = decryptNotifyResource({
      apiV3Key: config.pay.apiV3Key,
      resource: payload.resource
    });

    if (decrypted.trade_state === "SUCCESS") {
      markOrderPaid(decrypted.out_trade_no, new Date().toISOString());
    }

    res.json({ code: "SUCCESS", message: "成功" });
  } catch (error) {
    res.status(500).json({ code: "FAIL", message: error.message || "notify fail" });
  }
});

module.exports = {
  payRouter: router
};
