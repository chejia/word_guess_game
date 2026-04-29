const fs = require("fs");
const path = require("path");

const DATA_DIR = path.resolve(__dirname, "../data");
const DATA_FILE = path.join(DATA_DIR, "store.json");

function ensureStore() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DATA_FILE)) {
    fs.writeFileSync(
      DATA_FILE,
      JSON.stringify({ orders: {}, users: {} }, null, 2),
      "utf8"
    );
  }
}

function readStore() {
  ensureStore();
  const raw = fs.readFileSync(DATA_FILE, "utf8");
  return JSON.parse(raw);
}

function writeStore(data) {
  ensureStore();
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), "utf8");
}

function saveOrder(order) {
  const db = readStore();
  db.orders[order.outTradeNo] = order;
  writeStore(db);
}

function getOrder(outTradeNo) {
  const db = readStore();
  return db.orders[outTradeNo] || null;
}

function markOrderPaid(outTradeNo, paidAt) {
  const db = readStore();
  const order = db.orders[outTradeNo];
  if (!order) {
    return null;
  }
  order.status = "PAID";
  order.paidAt = paidAt || new Date().toISOString();
  db.orders[outTradeNo] = order;
  if (order.openid) {
    db.users[order.openid] = {
      proUnlocked: true,
      paidAt: order.paidAt,
      outTradeNo
    };
  }
  writeStore(db);
  return order;
}

function isUserPro(openid) {
  const db = readStore();
  return Boolean(db.users[openid] && db.users[openid].proUnlocked);
}

module.exports = {
  saveOrder,
  getOrder,
  markOrderPaid,
  isUserPro
};
