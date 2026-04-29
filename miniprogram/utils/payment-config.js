const PAYMENT_CONFIG = {
  // TODO: 替换为你的支付服务域名（需在小程序后台 request 合法域名中配置）
  apiBaseUrl: "",
  createOrderPath: "/api/pay/wechat/create-order",
  verifyOrderPath: "/api/pay/wechat/verify-order",
  productId: "pro_lifetime_unlock",
  productName: "永久版解锁",
  amountFen: 990
};

module.exports = {
  PAYMENT_CONFIG
};
