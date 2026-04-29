const fs = require("fs");
const path = require("path");

const MANIFEST_PATH = path.resolve(__dirname, "./clip-source-manifest.json");

const ALIAS_MAP = {
  "江南style": ["gangnamstyle", "gangnam style"],
  "海阔天空": ["beyond海阔天空"],
  "夜曲": ["夜曲xai小安"]
};

function parseArgs(argv) {
  const args = {
    sourceDir: ""
  };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--sourceDir") {
      args.sourceDir = String(argv[i + 1] || "").trim();
      i += 1;
    }
  }
  return args;
}

function normalizeText(input) {
  return String(input || "")
    .toLowerCase()
    .replace(/[《》"'`]/g, "")
    .replace(/\([^)]*\)/g, "")
    .replace(/（[^）]*）/g, "")
    .replace(/\[[^\]]*\]/g, "")
    .replace(/\s+/g, "")
    .replace(/[_\-]/g, "")
    .replace(/[^\u4e00-\u9fa5a-z0-9]/g, "");
}

function getBaseNameWithoutExt(fileName) {
  const ext = path.extname(fileName);
  return fileName.slice(0, fileName.length - ext.length);
}

function buildCandidates(fileBaseName) {
  const candidates = new Set();
  const raw = fileBaseName;
  const normalizedRaw = normalizeText(raw);
  if (normalizedRaw) {
    candidates.add(normalizedRaw);
  }

  const splitDash = raw.split(" - ")[0];
  const normalizedSplitDash = normalizeText(splitDash);
  if (normalizedSplitDash) {
    candidates.add(normalizedSplitDash);
  }

  const splitChineseDash = raw.split("－")[0];
  const normalizedSplitChineseDash = normalizeText(splitChineseDash);
  if (normalizedSplitChineseDash) {
    candidates.add(normalizedSplitChineseDash);
  }

  return Array.from(candidates);
}

function loadManifest() {
  if (!fs.existsSync(MANIFEST_PATH)) {
    throw new Error(`未找到清单: ${MANIFEST_PATH}`);
  }
  const content = fs.readFileSync(MANIFEST_PATH, "utf8");
  const data = JSON.parse(content);
  if (!Array.isArray(data) || data.length !== 100) {
    throw new Error("清单格式错误，必须是 100 项数组");
  }
  return data;
}

function listAudioFiles(sourceDir) {
  const allowedExt = new Set([".mp3", ".wav", ".flac", ".m4a", ".aac", ".ogg"]);
  const entries = fs.readdirSync(sourceDir, { withFileTypes: true });
  return entries
    .filter((item) => item.isFile())
    .map((item) => item.name)
    .filter((name) => allowedExt.has(path.extname(name).toLowerCase()))
    .map((name) => ({
      name,
      fullPath: path.join(sourceDir, name),
      baseName: getBaseNameWithoutExt(name),
      candidates: buildCandidates(getBaseNameWithoutExt(name))
    }));
}

function songKeys(songName) {
  const clean = String(songName || "").replace(/[《》]/g, "");
  const keys = new Set([normalizeText(clean)]);
  const aliases = ALIAS_MAP[clean] || [];
  aliases.forEach((item) => keys.add(normalizeText(item)));
  return Array.from(keys).filter(Boolean);
}

function pickBestFile(songName, files) {
  const keys = songKeys(songName);
  for (const file of files) {
    for (const candidate of file.candidates) {
      if (keys.includes(candidate)) {
        return file;
      }
    }
  }
  return null;
}

function run() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.sourceDir) {
    console.log("用法: node miniprogram/scripts/fill-clip-manifest.js --sourceDir \"G:\\下载\\music\"");
    process.exit(0);
  }
  if (!fs.existsSync(args.sourceDir)) {
    throw new Error(`目录不存在: ${args.sourceDir}`);
  }

  const manifest = loadManifest();
  const files = listAudioFiles(args.sourceDir);

  let matched = 0;
  const unmatched = [];
  const usedPaths = new Set();

  manifest.forEach((item) => {
    const file = pickBestFile(item.songName, files);
    if (!file) {
      unmatched.push(item.songName);
      return;
    }
    item.sourcePath = file.fullPath;
    matched += 1;
    if (usedPaths.has(file.fullPath)) {
      // Allow reuse if filename collisions happen, but still keep deterministic output.
      return;
    }
    usedPaths.add(file.fullPath);
  });

  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2), "utf8");

  console.log(`已更新清单: ${MANIFEST_PATH}`);
  console.log(`总歌曲数: ${manifest.length}`);
  console.log(`匹配成功: ${matched}`);
  console.log(`未匹配: ${unmatched.length}`);
  if (unmatched.length > 0) {
    console.log("未匹配歌曲如下:");
    unmatched.forEach((name) => console.log(`- ${name}`));
  }
}

run();
