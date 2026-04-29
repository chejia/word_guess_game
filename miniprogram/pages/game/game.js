const {
  CATEGORY_LABELS,
  getBankByCategory,
  getClipAudioBySongName,
  getClipMinDurationSeconds
} = require("../../utils/question-bank");

const FLIP_DELTA_THRESHOLD = 0.5;
const RELEASE_DELTA_THRESHOLD = 0.2;
const TRIGGER_COOLDOWN_MS = 850;
const MIN_FLIP_SPEED = 2.2;
const QUICK_WINDOW_MS = 220;
const QUICK_DELTA_THRESHOLD = 0.42;
const WARNING_SECOND = 8;
const TICK_AUDIO_URL = "/assets/audio/countdown_beep.wav";
const END_AUDIO_URL = "/assets/audio/countdown_go.wav";
const CLIP_DURATION_CHECK_DELAY_MS = 700;

Page({
  data: {
    categoryKey: "idiom",
    categoryLabel: "成语",
    duration: 60,
    remainSeconds: 60,
    score: 0,
    totalAnswered: 0,
    currentWord: "",
    isClipCategory: false,
    stateText: "准备中",
    isRunning: false,
    isFinished: false
  },

  onLoad(options) {
    const categoryKey = options.category || "idiom";
    const duration = Number(options.duration || 60);
    const words = this.shuffle(getBankByCategory(categoryKey));

    this.words = words;
    this.wordIndex = 0;
    this.sensorLocked = false;
    this.lastActionTs = 0;
    this.timer = null;
    this.warningTimer = null;
    this.accelerometerHandler = this.onAccelerometerChange.bind(this);
    this.tickAudio = null;
    this.endAudio = null;
    this.clipAudio = null;
    this.neutralTilt = null;
    this.lastTiltSample = null;
    this.lastTiltSampleTs = 0;
    this.quickWindowStartTilt = null;
    this.quickWindowStartTs = 0;
    this.clipDurationCheckToken = 0;

    const isClipCategory = categoryKey === "clipSong";
    const firstWord = this.nextWord();
    this.setData({
      categoryKey,
      categoryLabel: CATEGORY_LABELS[categoryKey] || "未知分类",
      duration,
      remainSeconds: duration,
      currentWord: firstWord,
      isClipCategory,
      stateText: "横屏下前后翻转：上翻正确，下翻错误",
      isRunning: true,
      isFinished: false
    });

    this.prepareAudio();
    this.startTimer();
    this.startAccelerometer();
    if (isClipCategory) {
      setTimeout(() => this.playClipForWord(firstWord), 120);
    }
  },

  onUnload() {
    this.cleanup();
  },

  shuffle(list) {
    const copied = list.slice();
    for (let i = copied.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      const temp = copied[i];
      copied[i] = copied[j];
      copied[j] = temp;
    }
    return copied;
  },

  nextWord() {
    if (!this.words || this.words.length === 0) {
      return "暂无题目";
    }
    if (this.wordIndex >= this.words.length) {
      this.words = this.shuffle(this.words);
      this.wordIndex = 0;
    }
    const word = this.words[this.wordIndex];
    this.wordIndex += 1;
    return word;
  },

  startTimer() {
    this.timer = setInterval(() => {
      const remain = this.data.remainSeconds - 1;
      if (remain <= 0) {
        this.setData({ remainSeconds: 0 });
        this.finishGame({ playEndAudio: true });
        return;
      }
      if (remain === WARNING_SECOND) {
        this.startWarningAudioLoop();
      }
      this.setData({ remainSeconds: remain });
    }, 1000);
  },

  startWarningAudioLoop() {
    if (this.warningTimer) {
      return;
    }
    this.playTickSound();
    this.warningTimer = setInterval(() => {
      this.playTickSound();
    }, 1000);
  },

  prepareAudio() {
    this.tickAudio = wx.createInnerAudioContext();
    this.tickAudio.src = TICK_AUDIO_URL;
    this.tickAudio.volume = 0.55;
    this.tickAudio.obeyMuteSwitch = false;

    this.endAudio = wx.createInnerAudioContext();
    this.endAudio.src = END_AUDIO_URL;
    this.endAudio.volume = 0.7;
    this.endAudio.obeyMuteSwitch = false;

    if (this.data.isClipCategory) {
      this.clipAudio = wx.createInnerAudioContext();
      this.clipAudio.volume = 0.9;
      this.clipAudio.obeyMuteSwitch = false;
    }
  },

  playTickSound() {
    if (!this.tickAudio) {
      return;
    }
    try {
      this.tickAudio.stop();
      this.tickAudio.play();
    } catch (error) {
      // Ignore audio playback failures on unsupported devices.
    }
  },

  playEndSound() {
    if (!this.endAudio) {
      return;
    }
    try {
      this.endAudio.stop();
      this.endAudio.play();
    } catch (error) {
      // Ignore audio playback failures on unsupported devices.
    }
  },

  playClipForWord(word) {
    if (!this.data.isClipCategory || !this.clipAudio) {
      return;
    }
    const clipSrc = getClipAudioBySongName(word);
    if (!clipSrc) {
      wx.showToast({
        title: "歌曲音频未配置",
        icon: "none"
      });
      return;
    }
    try {
      this.clipAudio.src = clipSrc;
      this.clipAudio.stop();
      this.clipAudio.play();
      this.checkClipDurationLater();
    } catch (error) {
      // ignore audio errors
    }
  },

  checkClipDurationLater() {
    const token = Date.now();
    this.clipDurationCheckToken = token;
    setTimeout(() => {
      if (!this.clipAudio || this.clipDurationCheckToken !== token) {
        return;
      }
      const duration = Number(this.clipAudio.duration || 0);
      if (duration > 0 && duration < getClipMinDurationSeconds()) {
        this.clipAudio.stop();
        wx.showToast({
          title: "音频需至少5秒",
          icon: "none"
        });
      }
    }, CLIP_DURATION_CHECK_DELAY_MS);
  },

  replayClip() {
    this.playClipForWord(this.data.currentWord);
  },

  startAccelerometer() {
    wx.startAccelerometer({
      interval: "game",
      success: () => {
        wx.onAccelerometerChange(this.accelerometerHandler);
      },
      fail: () => {
        wx.showToast({
          title: "设备不支持重力感应",
          icon: "none"
        });
      }
    });
  },

  onAccelerometerChange(res) {
    if (!this.data.isRunning || this.data.isFinished) {
      return;
    }

    const currentTilt = this.getLandscapeTilt(res);
    const now = Date.now();

    if (this.neutralTilt === null) {
      this.neutralTilt = currentTilt;
      this.lastTiltSample = currentTilt;
      this.lastTiltSampleTs = now;
      this.quickWindowStartTilt = currentTilt;
      this.quickWindowStartTs = now;
      return;
    }

    const delta = currentTilt - this.neutralTilt;
    let speed = 0;
    if (this.lastTiltSample !== null && this.lastTiltSampleTs > 0) {
      const dt = now - this.lastTiltSampleTs;
      if (dt > 0) {
        speed = Math.abs((currentTilt - this.lastTiltSample) / dt) * 1000;
      }
    }

    this.lastTiltSample = currentTilt;
    this.lastTiltSampleTs = now;

    if (!this.quickWindowStartTs || now - this.quickWindowStartTs > QUICK_WINDOW_MS) {
      this.quickWindowStartTs = now;
      this.quickWindowStartTilt = currentTilt;
    }
    const quickDelta = currentTilt - this.quickWindowStartTilt;

    if (now - this.lastActionTs < TRIGGER_COOLDOWN_MS) {
      return;
    }

    // 以进入页面时的中位姿态为基准：
    // 向上翻（抬起）通常表现为相对值变小；向下翻（压下）相对值变大。
    if (
      !this.sensorLocked &&
      delta <= -FLIP_DELTA_THRESHOLD &&
      quickDelta <= -QUICK_DELTA_THRESHOLD &&
      speed >= MIN_FLIP_SPEED
    ) {
      this.sensorLocked = true;
      this.lastActionTs = now;
      this.quickWindowStartTs = now;
      this.quickWindowStartTilt = currentTilt;
      this.handleAnswer(true);
      return;
    }

    if (
      !this.sensorLocked &&
      delta >= FLIP_DELTA_THRESHOLD &&
      quickDelta >= QUICK_DELTA_THRESHOLD &&
      speed >= MIN_FLIP_SPEED
    ) {
      this.sensorLocked = true;
      this.lastActionTs = now;
      this.quickWindowStartTs = now;
      this.quickWindowStartTilt = currentTilt;
      this.handleAnswer(false);
      return;
    }

    if (Math.abs(delta) < RELEASE_DELTA_THRESHOLD) {
      this.sensorLocked = false;
      this.setData({ stateText: "回到中间位，继续翻转答题" });
    }
  },

  getLandscapeTilt(acceleration) {
    // 横屏猜词场景前后翻转对 z 轴最敏感，优先 z 轴。
    if (typeof acceleration.z === "number") {
      return acceleration.z;
    }
    if (typeof acceleration.x === "number") {
      return acceleration.x;
    }
    return acceleration.y;
  },

  handleAnswer(isCorrect) {
    const score = isCorrect ? this.data.score + 1 : this.data.score;
    const totalAnswered = this.data.totalAnswered + 1;
    const stateText = isCorrect ? "回答正确，下一题" : "回答错误，下一题";
    const nextWord = this.nextWord();

    this.setData({
      score,
      totalAnswered,
      stateText,
      currentWord: nextWord
    });
    if (this.data.isClipCategory) {
      setTimeout(() => this.playClipForWord(nextWord), 80);
    }
  },

  finishGame(options = {}) {
    const { playEndAudio = false } = options;
    if (this.data.isFinished) {
      return;
    }

    this.setData({
      isRunning: false,
      isFinished: true,
      stateText: "本局结束"
    });

    const { score, totalAnswered, categoryLabel, duration } = this.data;
    if (playEndAudio) {
      this.playEndSound();
      this.endJumpTimer = setTimeout(() => {
        this.cleanup();
        wx.redirectTo({
          url: `/pages/result/result?score=${score}&total=${totalAnswered}&category=${categoryLabel}&duration=${duration}`
        });
      }, 420);
      return;
    }

    this.cleanup();
    wx.redirectTo({
      url: `/pages/result/result?score=${score}&total=${totalAnswered}&category=${categoryLabel}&duration=${duration}`
    });
  },

  cleanup() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    if (this.warningTimer) {
      clearInterval(this.warningTimer);
      this.warningTimer = null;
    }
    if (this.endJumpTimer) {
      clearTimeout(this.endJumpTimer);
      this.endJumpTimer = null;
    }
    wx.offAccelerometerChange(this.accelerometerHandler);
    wx.stopAccelerometer();
    if (this.tickAudio) {
      this.tickAudio.destroy();
      this.tickAudio = null;
    }
    if (this.endAudio) {
      this.endAudio.destroy();
      this.endAudio = null;
    }
    if (this.clipAudio) {
      this.clipAudio.destroy();
      this.clipAudio = null;
    }
  },

  finishEarly() {
    this.finishGame();
  }
});
