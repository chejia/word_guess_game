const { CATEGORY_LABELS } = require("../../utils/question-bank");
const { payForProUnlock, isCancelError } = require("../../utils/payment");

const DURATION_OPTIONS = [30, 60, 90, 120];
const ENERGY_KEY = "vitality";
const PRO_KEY = "is_pro_user";
const DEFAULT_ENERGY = 3;
const CATEGORY_ICONS = {
  idiom: "📚",
  food: "🍜",
  animal: "🐼",
  commonSense: "🧠",
  buzzword: "🔥",
  sport: "🏅",
  geography: "🌍",
  tech: "💻",
  clipSong: "🎧",
  star: "🌟",
  history: "🏺",
  film: "🎬"
};

Page({
  data: {
    categories: Object.keys(CATEGORY_LABELS).map((key) => ({
      key,
      label: CATEGORY_LABELS[key],
      icon: CATEGORY_ICONS[key] || "🎲"
    })),
    selectedCategory: "",
    selectedCategoryLabel: "",
    showSetupPopup: false,
    durationOptions: DURATION_OPTIONS,
    selectedDuration: 60,
    vitality: DEFAULT_ENERGY,
    isProUser: false,
    isPaying: false
  },

  onShow() {
    const isProUser = wx.getStorageSync(PRO_KEY) === true;
    const storedEnergy = wx.getStorageSync(ENERGY_KEY);
    if (typeof storedEnergy !== "number") {
      wx.setStorageSync(ENERGY_KEY, DEFAULT_ENERGY);
      this.setData({
        vitality: DEFAULT_ENERGY,
        isProUser
      });
      return;
    }
    this.setData({
      vitality: storedEnergy,
      isProUser
    });
  },

  onCategoryChange(event) {
    const { category } = event.currentTarget.dataset;
    const selected = this.data.categories.find((item) => item.key === category);
    this.setData({
      selectedCategory: category,
      selectedCategoryLabel: selected ? selected.label : "",
      showSetupPopup: true
    });
  },

  onDurationChange(event) {
    const { duration } = event.currentTarget.dataset;
    this.setData({ selectedDuration: Number(duration) });
  },

  startGame() {
    const { selectedCategory, selectedDuration, vitality, isProUser } = this.data;
    if (!selectedCategory) {
      wx.showToast({
        title: "请先选择分类",
        icon: "none"
      });
      return;
    }
    if (!isProUser && vitality <= 0) {
      this.showPurchaseDialog();
      return;
    }

    if (!isProUser) {
      const nextVitality = vitality - 1;
      wx.setStorageSync(ENERGY_KEY, nextVitality);
      this.setData({ vitality: nextVitality });
    }

    wx.navigateTo({
      url: `/pages/countdown/countdown?category=${selectedCategory}&duration=${selectedDuration}`
    });
    this.setData({ showSetupPopup: false });
  },

  closeSetupPopup() {
    this.setData({ showSetupPopup: false });
  },

  stopPropagation() {},

  addVitality() {
    if (this.data.isProUser) {
      wx.showToast({
        title: "已是永久版用户",
        icon: "none"
      });
      return;
    }
    this.showPurchaseDialog();
  },

  showPurchaseDialog() {
    wx.showModal({
      title: "体力已用完",
      content: "购买永久版后可无限畅玩，是否立即购买？",
      confirmText: "立即购买",
      cancelText: "稍后再说",
      success: async (res) => {
        if (!res.confirm) {
          return;
        }
        await this.startProPayment();
      }
    });
  },

  async startProPayment() {
    if (this.data.isPaying) {
      return;
    }
    this.setData({ isPaying: true });
    wx.showLoading({
      title: "正在拉起支付",
      mask: true
    });
    try {
      await payForProUnlock();
      wx.setStorageSync(PRO_KEY, true);
      this.setData({ isProUser: true });
      wx.showToast({
        title: "购买成功，已永久解锁",
        icon: "success"
      });
    } catch (error) {
      if (isCancelError(error)) {
        wx.showToast({
          title: "已取消支付",
          icon: "none"
        });
      } else {
        wx.showToast({
          title: error.message || "支付失败，请重试",
          icon: "none"
        });
      }
    } finally {
      wx.hideLoading();
      this.setData({ isPaying: false });
    }
  }
});
