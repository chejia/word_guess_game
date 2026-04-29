const express = require("express");
const cors = require("cors");
const { config, getPaymentConfigIssues } = require("./config");
const { payRouter } = require("./routes/pay");

const app = express();

app.use(cors());
app.use("/api/pay/wechat/notify", express.raw({ type: "application/json" }));
app.use(express.json());

app.get("/health", (req, res) => {
  const issues = getPaymentConfigIssues();
  res.json({
    ok: true,
    timestamp: Date.now(),
    paymentReady: issues.length === 0,
    missingEnv: issues
  });
});

app.use("/api/pay/wechat", payRouter);

app.use((error, req, res, next) => {
  if (!error) {
    next();
    return;
  }
  res.status(500).json({ message: error.message || "server error" });
});

app.listen(config.port, () => {
  console.log(`Server started on :${config.port}`);
});
