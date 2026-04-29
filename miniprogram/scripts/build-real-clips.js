const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const { getBankByCategory } = require("../utils/question-bank");

const MIN_DURATION_SECONDS = 5;
const DEFAULT_DURATION_SECONDS = 7;
const OUTPUT_DIR = path.resolve(__dirname, "../assets/audio/clips");
const MANIFEST_PATH = path.resolve(__dirname, "./clip-source-manifest.json");
const CLIP_EXT = ".mp3";

function parseArgs(argv) {
  const args = {
    init: false,
    build: false
  };
  for (let i = 0; i < argv.length; i += 1) {
    const item = argv[i];
    if (item === "--init") {
      args.init = true;
    } else if (item === "--build") {
      args.build = true;
    }
  }
  return args;
}

function ensureFfmpegAvailable() {
  try {
    execFileSync("ffmpeg", ["-version"], { stdio: "ignore" });
    execFileSync("ffprobe", ["-version"], { stdio: "ignore" });
  } catch (error) {
    console.error("未检测到 ffmpeg/ffprobe，请先安装并加入 PATH。");
    process.exit(1);
  }
}

function ensureOutputDir() {
  if (!fs.existsSync(OUTPUT_DIR)) {
    fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  }
}

function getClipSongList() {
  const songs = getBankByCategory("clipSong");
  if (songs.length !== 100) {
    console.error(`clipSong 数量异常: ${songs.length}，预期 100`);
    process.exit(1);
  }
  return songs;
}

function createManifestTemplate() {
  const songs = getClipSongList();
  const payload = songs.map((songName, index) => ({
    index: index + 1,
    songName,
    sourcePath: "",
    startSec: 25,
    durationSec: DEFAULT_DURATION_SECONDS
  }));
  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(payload, null, 2), "utf8");
  console.log(`已生成清单模板: ${MANIFEST_PATH}`);
  console.log("请填充每个条目的 sourcePath（本地已授权歌曲文件路径），再执行 --build。");
}

function readManifest() {
  if (!fs.existsSync(MANIFEST_PATH)) {
    console.error(`未找到清单文件: ${MANIFEST_PATH}`);
    console.error("先执行: node miniprogram/scripts/build-real-clips.js --init");
    process.exit(1);
  }
  try {
    const content = fs.readFileSync(MANIFEST_PATH, "utf8");
    const data = JSON.parse(content);
    if (!Array.isArray(data) || data.length !== 100) {
      throw new Error("清单必须是长度 100 的数组");
    }
    return data;
  } catch (error) {
    console.error(`清单解析失败: ${error.message}`);
    process.exit(1);
  }
}

function getMediaDurationSeconds(filePath) {
  const output = execFileSync(
    "ffprobe",
    ["-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", filePath],
    { encoding: "utf8" }
  );
  return Number(String(output).trim());
}

function toClipName(index) {
  return `song_${String(index).padStart(3, "0")}${CLIP_EXT}`;
}

function cleanupLegacyClipFiles() {
  if (!fs.existsSync(OUTPUT_DIR)) {
    return;
  }
  const legacyFiles = fs
    .readdirSync(OUTPUT_DIR)
    .filter((name) => /^song_\d{3}\.wav$/i.test(name))
    .map((name) => path.join(OUTPUT_DIR, name));
  legacyFiles.forEach((filePath) => fs.unlinkSync(filePath));
  if (legacyFiles.length > 0) {
    console.log(`已清理旧wav文件: ${legacyFiles.length}个`);
  }
}

function buildClips() {
  const manifest = readManifest();
  const songs = getClipSongList();
  ensureOutputDir();
  cleanupLegacyClipFiles();

  const errors = [];
  manifest.forEach((entry, idx) => {
    const expectedSongName = songs[idx];
    if (!entry || String(entry.songName || "").trim() !== expectedSongName) {
      errors.push(`第${idx + 1}项 songName 不匹配，预期: ${expectedSongName}`);
      return;
    }

    const sourcePath = String(entry.sourcePath || "").trim();
    if (!sourcePath || !fs.existsSync(sourcePath)) {
      errors.push(`第${idx + 1}项源文件不存在: ${sourcePath || "(空)"}`);
      return;
    }

    const requestedDuration = Number(entry.durationSec || DEFAULT_DURATION_SECONDS);
    const durationSec = Number.isFinite(requestedDuration)
      ? Math.max(requestedDuration, MIN_DURATION_SECONDS)
      : DEFAULT_DURATION_SECONDS;

    const totalDuration = getMediaDurationSeconds(sourcePath);
    if (!Number.isFinite(totalDuration) || totalDuration <= 0) {
      errors.push(`第${idx + 1}项无法读取音频时长: ${sourcePath}`);
      return;
    }
    if (totalDuration < durationSec) {
      errors.push(`第${idx + 1}项源音频过短(${totalDuration.toFixed(2)}s): ${sourcePath}`);
      return;
    }

    const maxStart = Math.max(0, totalDuration - durationSec);
    const requestedStart = Number(entry.startSec || 0);
    const startSec = Number.isFinite(requestedStart)
      ? Math.min(Math.max(requestedStart, 0), maxStart)
      : 0;

    const outputName = toClipName(idx + 1);
    const outputPath = path.join(OUTPUT_DIR, outputName);

    execFileSync(
      "ffmpeg",
      [
        "-y",
        "-ss",
        String(startSec),
        "-i",
        sourcePath,
        "-t",
        String(durationSec),
        "-vn",
        "-codec:a",
        "libmp3lame",
        "-b:a",
        "16k",
        "-ac",
        "1",
        "-ar",
        "16000",
        outputPath
      ],
      { stdio: "ignore" }
    );

    console.log(`生成成功: ${outputName} <= ${entry.songName}`);
  });

  if (errors.length > 0) {
    console.error("构建失败：");
    errors.forEach((msg) => console.error(`- ${msg}`));
    process.exit(2);
  }

  console.log("100个真实歌曲片段已生成完成。");
  console.log("建议继续执行: node miniprogram/scripts/validate-clips.js");
}

function printUsage() {
  console.log("用法:");
  console.log("  node miniprogram/scripts/build-real-clips.js --init");
  console.log("  node miniprogram/scripts/build-real-clips.js --build");
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.init && !args.build) {
    printUsage();
    process.exit(0);
  }

  if (args.init) {
    createManifestTemplate();
  }
  if (args.build) {
    ensureFfmpegAvailable();
    buildClips();
  }
}

main();
