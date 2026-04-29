Page({
  data: {
    score: 0,
    total: 0,
    category: "",
    duration: 60
  },

  onLoad(options) {
    this.setData({
      score: Number(options.score || 0),
      total: Number(options.total || 0),
      category: options.category || "",
      duration: Number(options.duration || 60)
    });
  },

  replay() {
    wx.reLaunch({
      url: "/pages/index/index"
    });
  }
});
