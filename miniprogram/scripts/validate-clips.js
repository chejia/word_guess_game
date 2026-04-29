const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { execFileSync } = require("child_process");

const CLIP_DIR = path.resolve(__dirname, "../assets/audio/clips");
const REQUIRED_COUNT = 100;
const MIN_DURATION_SECONDS = 5;
const CLIP_EXT = ".mp3";

function expectedName(index) {
  return `song_${String(index).padStart(3, "0")}${CLIP_EXT}`;
}

function ensureFfprobeAvailable() {
  try {
    execFileSync("ffprobe", ["-version"], { stdio: "ignore" });
  } catch (error) {
    console.error("未检测到 ffprobe，请先安装 ffmpeg 并加入 PATH。");
    process.exit(1);
  }
}

function readMediaDurationSeconds(filePath) {
  const output = execFileSync(
    "ffprobe",
    ["-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", filePath],
    { encoding: "utf8" }
  );
  return Number(String(output).trim());
}

function hashFile(filePath) {
  const data = fs.readFileSync(filePath);
  return crypto.createHash("sha1").update(data).digest("hex");
}

function run() {
  ensureFfprobeAvailable();
  if (!fs.existsSync(CLIP_DIR)) {
    console.error(`未找到目录: ${CLIP_DIR}`);
    process.exit(1);
  }

  const files = fs.readdirSync(CLIP_DIR).filter((name) => name.endsWith(CLIP_EXT)).sort();
  const missing = [];
  const tooShort = [];
  const duplicatedByHash = new Map();

  for (let i = 1; i <= REQUIRED_COUNT; i += 1) {
    const name = expectedName(i);
    if (!files.includes(name)) {
      missing.push(name);
      continue;
    }
    const filePath = path.join(CLIP_DIR, name);
    const duration = readMediaDurationSeconds(filePath);
    if (duration < MIN_DURATION_SECONDS) {
      tooShort.push({ name, duration: Number(duration.toFixed(3)) });
    }
    const hash = hashFile(filePath);
    const list = duplicatedByHash.get(hash) || [];
    list.push(name);
    duplicatedByHash.set(hash, list);
  }

  const duplicateGroups = Array.from(duplicatedByHash.values()).filter((group) => group.length > 1);

  console.log(`检查目录: ${CLIP_DIR}`);
  console.log(`目标数量: ${REQUIRED_COUNT}`);
  console.log(`实际${CLIP_EXT}文件: ${files.length}`);
  console.log(`最小时长要求: ${MIN_DURATION_SECONDS}秒`);

  if (missing.length === 0) {
    console.log("缺失文件: 无");
  } else {
    console.log(`缺失文件(${missing.length}): ${missing.join(", ")}`);
  }

  if (tooShort.length === 0) {
    console.log("时长不足文件: 无");
  } else {
    console.log(`时长不足文件(${tooShort.length}):`);
    tooShort.forEach((item) => {
      console.log(`- ${item.name}: ${item.duration}s`);
    });
  }

  if (duplicateGroups.length === 0) {
    console.log("重复音频(按内容hash): 无");
  } else {
    console.log(`重复音频组(${duplicateGroups.length}):`);
    duplicateGroups.forEach((group) => {
      console.log(`- ${group.join(", ")}`);
    });
  }

  if (missing.length > 0 || tooShort.length > 0 || duplicateGroups.length > 0) {
    process.exit(2);
  }

  console.log("校验通过：100个音频齐全，且每个音频>=5秒，未发现重复内容。");
}

run();
