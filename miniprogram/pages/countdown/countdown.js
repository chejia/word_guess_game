const { CATEGORY_LABELS } = require("../../utils/question-bank");

Page({
  data: {
    count: 3,
    categoryLabel: "",
    duration: 60
  },

  onLoad(options) {
    this.category = options.category || "idiom";
    this.duration = Number(options.duration || 60);
    this.count = 3;
    this.setData({
      count: this.count,
      categoryLabel: CATEGORY_LABELS[this.category] || "未知分类",
      duration: this.duration
    });

    this.beepAudio = wx.createInnerAudioContext();
    this.beepAudio.src = "/assets/audio/countdown_beep.wav";
    this.beepAudio.volume = 0.9;
    this.beepAudio.obeyMuteSwitch = false;

    this.goAudio = wx.createInnerAudioContext();
    this.goAudio.src = "/assets/audio/countdown_go.wav";
    this.goAudio.volume = 0.9;
    this.goAudio.obeyMuteSwitch = false;

    this.startAudio = wx.createInnerAudioContext();
    this.startAudio.src = "/assets/audio/countdown_start.wav";
    this.startAudio.volume = 0.95;
    this.startAudio.obeyMuteSwitch = false;

    this.playBeep();
    this.timer = setInterval(() => {
      this.count -= 1;

      if (this.count > 0) {
        this.setData({ count: this.count });
        this.playBeep();
        return;
      }

      this.setData({ count: 1 });
      this.playGo();
      clearInterval(this.timer);
      this.timer = null;

      this.startSoundTimer = setTimeout(() => {
        this.playStart();
      }, 280);

      this.jumpTimer = setTimeout(() => {
        wx.redirectTo({
          url: `/pages/game/game?category=${this.category}&duration=${this.duration}`
        });
      }, 760);
    }, 1000);
  },

  onUnload() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    if (this.startSoundTimer) {
      clearTimeout(this.startSoundTimer);
      this.startSoundTimer = null;
    }
    if (this.jumpTimer) {
      clearTimeout(this.jumpTimer);
      this.jumpTimer = null;
    }
    if (this.beepAudio) {
      this.beepAudio.destroy();
      this.beepAudio = null;
    }
    if (this.goAudio) {
      this.goAudio.destroy();
      this.goAudio = null;
    }
    if (this.startAudio) {
      this.startAudio.destroy();
      this.startAudio = null;
    }
  },

  playBeep() {
    try {
      this.beepAudio.stop();
      this.beepAudio.play();
    } catch (error) {
      // ignore audio errors
    }
  },

  playGo() {
    try {
      this.goAudio.stop();
      this.goAudio.play();
    } catch (error) {
      // ignore audio errors
    }
  },

  playStart() {
    try {
      this.startAudio.stop();
      this.startAudio.play();
    } catch (error) {
      // ignore audio errors
    }
  }
});
