import crypto from 'node:crypto';
import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { bundle } from '@remotion/bundler';
import {
  renderMedia,
  renderStill,
  selectComposition,
} from '@remotion/renderer';
import { generateRealityContrastAudioWav } from '../src/audio.js';
import {
  BasketballCharacterStyle,
  BasketballContrastConfig,
  BasketballTheme,
  BasketballVisualLayout,
  resolveConfig,
} from '../src/config.js';

interface CliOptions {
  configPath?: string;
  outDir: string;
  overrides: Partial<BasketballContrastConfig>;
  help: boolean;
}

function printUsage(): void {
  console.log(`Usage:
  npx tsx skills/reality-contrast-basketball/scripts/render.ts [options]

Options:
  --title <text>        视频主题标题（默认: "把一个项目做成"）
  --brand <text>        左上角创作者昵称（不传则隐藏品牌栏）
  --avatar <path|url>   左上角头像本地路径或 URL
  --out <dir>           输出目录（默认: "./output/reality-contrast-basketball"）
  --config <path>       JSON 配置文件路径（字段可覆盖默认配置）
  --layout <mode>       视觉形态: trajectory_web（默认） | court_drift
  --character <style>   角色造型: comic_athlete（默认） | panda_ball | hoodie_kid
  --theme <name>        画布色系: paper（默认） | clean | dark
  --punchline <text>    结尾金句（默认: "继续投。"）
  --count <number>      下格目标投丢次数（默认: 1000）
  --no-audio            关闭内置钢琴配乐与同步拟音
  --help                显示帮助信息`);
}

function parseCliArgs(argv: string[]): CliOptions {
  const overrides: Partial<BasketballContrastConfig> = {};
  let configPath: string | undefined;
  let outDir = './output/reality-contrast-basketball';
  let help = false;

  const readValue = (idx: number, flag: string, inlineVal?: string): { val: string; nextIdx: number } => {
    if (inlineVal !== undefined) {
      return { val: inlineVal, nextIdx: idx };
    }
    const next = argv[idx + 1];
    if (next === undefined || next.startsWith('--')) {
      throw new Error(`Missing value for ${flag}`);
    }
    return { val: next, nextIdx: idx + 1 };
  };

  for (let i = 0; i < argv.length; i++) {
    const raw = argv[i];
    if (raw === '--help' || raw === '-h') {
      help = true;
      continue;
    }
    if (raw === '--no-audio') {
      overrides.enableAudio = false;
      continue;
    }
    if (!raw.startsWith('--')) {
      continue;
    }

    const eqIdx = raw.indexOf('=');
    const flag = eqIdx >= 0 ? raw.slice(0, eqIdx) : raw;
    const inlineVal = eqIdx >= 0 ? raw.slice(eqIdx + 1) : undefined;

    switch (flag) {
      case '--config': {
        const res = readValue(i, flag, inlineVal);
        configPath = res.val;
        i = res.nextIdx;
        break;
      }
      case '--out': {
        const res = readValue(i, flag, inlineVal);
        outDir = res.val;
        i = res.nextIdx;
        break;
      }
      case '--title': {
        const res = readValue(i, flag, inlineVal);
        overrides.mainTitle = res.val;
        i = res.nextIdx;
        break;
      }
      case '--brand': {
        const res = readValue(i, flag, inlineVal);
        overrides.brandName = res.val;
        i = res.nextIdx;
        break;
      }
      case '--avatar': {
        const res = readValue(i, flag, inlineVal);
        overrides.creatorAvatarAsset = res.val;
        i = res.nextIdx;
        break;
      }
      case '--layout': {
        const res = readValue(i, flag, inlineVal);
        if (res.val !== 'trajectory_web' && res.val !== 'court_drift') {
          throw new Error(`Invalid --layout value: ${res.val} (expected trajectory_web | court_drift)`);
        }
        overrides.visualLayout = res.val as BasketballVisualLayout;
        i = res.nextIdx;
        break;
      }
      case '--character': {
        const res = readValue(i, flag, inlineVal);
        if (
          res.val !== 'comic_athlete' &&
          res.val !== 'panda_ball' &&
          res.val !== 'hoodie_kid'
        ) {
          throw new Error(
            `Invalid --character value: ${res.val} (expected comic_athlete | panda_ball | hoodie_kid)`
          );
        }
        overrides.characterStyle = res.val as BasketballCharacterStyle;
        i = res.nextIdx;
        break;
      }
      case '--theme': {
        const res = readValue(i, flag, inlineVal);
        if (res.val !== 'paper' && res.val !== 'clean' && res.val !== 'dark') {
          throw new Error(`Invalid --theme value: ${res.val} (expected paper | clean | dark)`);
        }
        overrides.theme = res.val as BasketballTheme;
        i = res.nextIdx;
        break;
      }
      case '--punchline': {
        const res = readValue(i, flag, inlineVal);
        overrides.endingPunchline = res.val;
        i = res.nextIdx;
        break;
      }
      case '--count': {
        const res = readValue(i, flag, inlineVal);
        const parsed = Number(res.val);
        if (!Number.isFinite(parsed)) {
          throw new Error(`Invalid --count value: ${res.val}`);
        }
        overrides.bottomTargetCount = parsed;
        i = res.nextIdx;
        break;
      }
      default:
        throw new Error(`Unknown option: ${flag}`);
    }
  }

  return { configPath, outDir, overrides, help };
}

function expandHomePath(inputPath: string): string {
  if (inputPath === '~') {
    return os.homedir();
  }
  if (inputPath.startsWith('~/') || inputPath.startsWith('~\\')) {
    return path.join(os.homedir(), inputPath.slice(2));
  }
  return inputPath;
}

async function main(): Promise<void> {
  const cli = parseCliArgs(process.argv.slice(2));
  if (cli.help) {
    printUsage();
    return;
  }

  let fileConfig: Partial<BasketballContrastConfig> = {};
  if (cli.configPath) {
    const resolvedCfgPath = path.resolve(expandHomePath(cli.configPath));
    const rawJson = await fs.readFile(resolvedCfgPath, 'utf8');
    const parsed = JSON.parse(rawJson) as Partial<BasketballContrastConfig>;
    fileConfig = parsed;
  }

  const cfg = resolveConfig({
    ...fileConfig,
    ...cli.overrides,
  });

  const scriptDir = path.dirname(fileURLToPath(import.meta.url));
  const skillRoot = path.resolve(scriptDir, '..');
  const entryPoint = path.join(skillRoot, 'src', 'index.ts');
  const resolvedOutDir = path.resolve(expandHomePath(cli.outDir));
  const outputMp4Path = path.join(resolvedOutDir, 'video.mp4');
  const outputCoverPath = path.join(resolvedOutDir, 'cover.png');

  await fs.mkdir(resolvedOutDir, { recursive: true });

  const tempPublicDir = path.join(
    os.tmpdir(),
    `video-skills-basketball-${crypto.randomBytes(4).toString('hex')}`
  );
  await fs.mkdir(tempPublicDir, { recursive: true });

  const renderCfg: BasketballContrastConfig = { ...cfg };

  try {
    if (renderCfg.enableAudio) {
      console.log('1/4 Synthesizing frame-locked piano & shot SFX audio...');
      const wavPath = path.join(tempPublicDir, 'audio.wav');
      await generateRealityContrastAudioWav(
        wavPath,
        renderCfg.bottomTargetCount,
        renderCfg.visualLayout
      );
      renderCfg.audioAsset = 'audio.wav';
    } else {
      delete renderCfg.audioAsset;
    }

    const rawAvatar = renderCfg.creatorAvatarAsset?.trim();
    if (rawAvatar) {
      if (/^(https?:|data:)/i.test(rawAvatar)) {
        renderCfg.creatorAvatarAsset = rawAvatar;
      } else {
        const resolvedAvatar = path.resolve(expandHomePath(rawAvatar));
        if (!fsSync.existsSync(resolvedAvatar)) {
          throw new Error(`Avatar file not found: ${resolvedAvatar}`);
        }
        const stat = await fs.stat(resolvedAvatar);
        if (!stat.isFile()) {
          throw new Error(`Avatar path is not a file: ${resolvedAvatar}`);
        }
        const ext = path.extname(resolvedAvatar) || '.png';
        const stagedName = `avatar${ext}`;
        await fs.copyFile(resolvedAvatar, path.join(tempPublicDir, stagedName));
        renderCfg.creatorAvatarAsset = stagedName;
      }
    } else {
      delete renderCfg.creatorAvatarAsset;
    }

    console.log('2/4 Bundling Remotion project...');
    const serveUrl = await bundle({
      entryPoint,
      publicDir: tempPublicDir,
      enableCaching: false,
    });

    const browserExecutable =
      process.env.REMOTION_BROWSER_EXECUTABLE?.trim() || undefined;
    const inputProps = { config: renderCfg };

    console.log('3/4 Rendering 1080x1920 video.mp4 (16.2s)...');
    const videoComp = await selectComposition({
      serveUrl,
      id: 'RealityContrastVideo',
      inputProps,
      ...(browserExecutable ? { browserExecutable } : {}),
    });

    let lastLoggedPct = -10;
    await renderMedia({
      composition: videoComp,
      serveUrl,
      codec: 'h264',
      outputLocation: outputMp4Path,
      inputProps,
      pixelFormat: 'yuv420p',
      crf: 18,
      ...(browserExecutable ? { browserExecutable } : {}),
      onProgress: ({ progress }) => {
        const pct = Math.round(progress * 100);
        if (pct >= lastLoggedPct + 10 || pct === 100) {
          lastLoggedPct = pct;
          console.log(`   Video render progress: ${pct}%`);
        }
      },
    });

    console.log('4/4 Rendering 1080x1440 (3:4) cover.png...');
    const coverComp = await selectComposition({
      serveUrl,
      id: 'RealityContrastCover',
      inputProps,
      ...(browserExecutable ? { browserExecutable } : {}),
    });

    await renderStill({
      composition: coverComp,
      serveUrl,
      output: outputCoverPath,
      imageFormat: 'png',
      inputProps,
      ...(browserExecutable ? { browserExecutable } : {}),
    });

    console.log('\nRender complete:');
    console.log(`- Video (1080x1920 MP4): ${outputMp4Path}`);
    console.log(`- Cover (1080x1440 PNG): ${outputCoverPath}`);
  } finally {
    await fs.rm(tempPublicDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('Render failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
