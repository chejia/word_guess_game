const { PAYMENT_CONFIG } = require("./payment-config");

function requestLoginCode() {
  return new Promise((resolve, reject) => {
    wx.login({
      success: (res) => {
        if (!res.code) {
          reject(new Error("登录态获取失败"));
          return;
        }
        resolve(res.code);
      },
      fail: () => {
        reject(new Error("登录失败，请重试"));
      }
    });
  });
}

function httpPost(url, data) {
  return new Promise((resolve, reject) => {
    wx.request({
      url,
      method: "POST",
      data,
      header: {
        "content-type": "application/json"
      },
      success: (res) => {
        const statusCode = Number(res.statusCode || 0);
        if (statusCode < 200 || statusCode >= 300) {
          reject(new Error("下单服务暂不可用"));
          return;
        }
        resolve(res.data || {});
      },
      fail: () => {
        reject(new Error("网络异常，请稍后重试"));
      }
    });
  });
}

function requestWechatPayment(payData) {
  return new Promise((resolve, reject) => {
    wx.requestPayment({
      timeStamp: String(payData.timeStamp || ""),
      nonceStr: String(payData.nonceStr || ""),
      package: String(payData.package || ""),
      signType: String(payData.signType || "RSA"),
      paySign: String(payData.paySign || ""),
      success: () => resolve(),
      fail: (error) => reject(error || new Error("支付失败"))
    });
  });
}

function isCancelError(error) {
  const text = String((error && (error.errMsg || error.message)) || "").toLowerCase();
  return text.includes("cancel");
}

async function createOrder() {
  const baseUrl = String(PAYMENT_CONFIG.apiBaseUrl || "").trim();
  if (!baseUrl) {
    throw new Error("请先配置支付服务地址");
  }
  const code = await requestLoginCode();
  const payload = await httpPost(`${baseUrl}${PAYMENT_CONFIG.createOrderPath}`, {
    code,
    productId: PAYMENT_CONFIG.productId,
    productName: PAYMENT_CONFIG.productName,
    amountFen: PAYMENT_CONFIG.amountFen
  });
  const payment = payload.payment || payload.data || {};
  if (!payment.timeStamp || !payment.nonceStr || !payment.package || !payment.paySign) {
    throw new Error("支付参数无效");
  }
  return {
    orderNo: payload.orderNo || payload.order_id || "",
    payment
  };
}

async function verifyOrder(orderNo) {
  const baseUrl = String(PAYMENT_CONFIG.apiBaseUrl || "").trim();
  if (!baseUrl || !orderNo) {
    return true;
  }
  const data = await httpPost(`${baseUrl}${PAYMENT_CONFIG.verifyOrderPath}`, { orderNo });
  return data && (data.paid === true || data.status === "PAID");
}

async function payForProUnlock() {
  const { orderNo, payment } = await createOrder();
  await requestWechatPayment(payment);
  const paid = await verifyOrder(orderNo);
  if (!paid) {
    throw new Error("支付结果确认中，请稍后刷新");
  }
}

module.exports = {
  payForProUnlock,
  isCancelError
};
