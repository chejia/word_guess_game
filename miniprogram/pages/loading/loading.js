Page({
  onLoad() {
    this.hasJumped = false;
    this.audio = wx.createInnerAudioContext();
    this.audio.src = "/assets/audio/loading.wav";
    this.audio.volume = 0.8;
    this.audio.obeyMuteSwitch = false;

    try {
      this.audio.play();
    } catch (error) {
      // ignore and continue jump flow
    }

    this.jumpTimer = setTimeout(() => {
      this.jumpToHome();
    }, 1600);
  },

  onUnload() {
    if (this.jumpTimer) {
      clearTimeout(this.jumpTimer);
      this.jumpTimer = null;
    }
    if (this.audio) {
      this.audio.destroy();
      this.audio = null;
    }
  },

  jumpToHome() {
    if (this.hasJumped) {
      return;
    }
    this.hasJumped = true;
    wx.reLaunch({
      url: "/pages/index/index"
    });
  }
});
