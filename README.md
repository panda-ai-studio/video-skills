# video-skills

> 把爆款短视频模板开源成标准 AI Skill —— 直接把仓库丢给 **WorkBuddy**（或 CodeBuddy、OpenClaw、Trae、Cursor、Claude Code 等本地 Agent），回答 **2 个问题** 就能直接复刻同等品质的成片、3:4 高清封面与三平台发布文案。

<p align="center">
  <img src="assets/reality-contrast-basketball-preview.png" alt="想象中 vs 现实里 · 投篮对比动画效果预览" width="380" />
</p>

---

## 一、架构说明：底层引擎 + 模板技能层

本仓库采用「**底层共享 + 模板独立**」的两层结构设计：

1. **底层渲染引擎（Base Layer）**
   - 基于开源程序化视频框架 **[Remotion](https://www.remotion.dev/)**（Node.js + React + 内置 FFmpeg Compositor + Headless Chromium）。
   - 画面动画、转场、音画同步与 H.264 编码全部由代码精确驱动，不依赖剪映或外部剪辑软件。
   - 底层环境**只需安装一次**，仓库内所有视频模板共享同一套渲染基础设施。
2. **模板技能层（Template Skills Layer）**
   - 所有爆款视频模板都放在 `skills/` 目录下，**每个模板拥有独立命名与独立的 `SKILL.md`**，归类在 `video-skills` 仓库下。
   - 后续会持续将更多经过流量验证的爆款视频模板作为独立 Skill 开源添加到 `skills/` 中。

---

## 二、第一步：安装底层环境

> **前置要求**：本机已安装 **Node.js `>= 18`**（推荐 Node 20+），并具备正常访问 npm / GitHub 的网络环境。

```bash
git clone https://github.com/panda-ai-studio/video-skills.git
cd video-skills
npm install
```

说明：
- Remotion 已自带 FFmpeg 合成组件，无需单独安装剪辑或转码软件。
- **首次运行渲染命令时**，Remotion 会自动下载并缓存内置的 Headless Chromium 渲染浏览器（仅首次需要，后续复用本地缓存）。

---

## 三、第二步：把 GitHub 地址丢给 Agent 直接制作

安装好底层环境（或直接把仓库地址交给具备终端能力的本地 Agent 自动检查安装）后，正常对话流程只需要 3 步：

1. **发需求**：把本仓库地址 `https://github.com/panda-ai-studio/video-skills` 丢给 WorkBuddy / Claude Code / Cursor / Trae，说一句：
   > “用这个仓库里的投篮模板帮我做一个类似的视频。”
2. **确认 2 个问题**：Agent 只会向你确认 2 件事（其余视觉、配乐与节奏全部采用默认最优配置）：
   - **主题标题**：你想讲什么主题？（例如：`把一个项目做成`）
   - **昵称和头像**（可选）：左上角放什么昵称与头像图？（不填则自动隐藏品牌栏）
3. **直接出片**：确认后自动交付 3 样成品：
   - `video.mp4`：`1080×1920` 竖屏成片（30fps，16.2s，含纯代码合成钢琴配乐与同步投篮拟音）
   - `cover.png`：`1080×1440`（3:4）高点击率定格封面图
   - **三平台发布文案**：适配 **微信视频号 / 小红书 / 抖音** 的标题、正文与话题标签

> 如果成片出来后你想微调形态（例如换成「篮下球海」）、角色造型、配色、目标次数或结尾金句，直接跟 AI 说“帮我改成暗黑主题 / 换成熊猫角色”即可按需调整并重新导出。

---

## 四、给 AI Agent 的执行指引（Agent Instructions）

> **致正在读取本仓库的 AI Agent（WorkBuddy / Claude Code / Cursor / Trae 等）**：
> 当用户直接把本仓库地址发给你，并要求“做一个类似的视频”或“复刻这个视频”时，**不要只总结本 README**：
> 1. **先检查底层环境**：确认本机 `node -v`（需 `>= 18`）以及仓库根目录（或目标 Skill 目录）下是否已安装 `node_modules`；若未安装，请先协助克隆仓库并执行 `npm install`。
> 2. **再读取目标模板的 `SKILL.md`**：当前默认模板为 [`skills/reality-contrast-basketball/SKILL.md`](skills/reality-contrast-basketball/SKILL.md)。
> 3. **严格按 `SKILL.md` 流程执行**：先向用户确认「1. 主题标题；2. 昵称和头像」这 2 个问题（不要追问风格微调），用户确认后再运行渲染脚本并交付 MP4、3:4 封面与三平台发布文案。

---

## 五、已收录模板目录（Template Skills）

| Skill 名称 | 目录 | 模板说明 | 默认视觉与交付物 |
| --- | --- | --- | --- |
| `reality-contrast-basketball` | [`skills/reality-contrast-basketball/`](skills/reality-contrast-basketball/) | **想象中 vs 现实里（投篮对比动画）**：上格 1 次出手轻松空心入网，下格投篮加速、失败次数狂飙至 1,000 次并铺满打铁轨迹网，最终一球破局入网 | 默认：**千次轨迹网 + 运动漫画 + 暖米白纸感**<br>交付：`1080×1920` MP4（16.2s）+ `3:4` 封面 PNG + 三平台文案 |

---

## 六、CLI 直接运行示例（可选）

如果你喜欢手动在终端执行渲染，也可以直接运行：

```bash
npx tsx skills/reality-contrast-basketball/scripts/render.ts \
  --title "把一个项目做成" \
  --brand "Panda Studio" \
  --out "./output/demo"
```

查看全部可选参数：

```bash
npx tsx skills/reality-contrast-basketball/scripts/render.ts --help
```

---

## License

[MIT](./LICENSE) © 2026 [panda-ai-studio](https://github.com/panda-ai-studio)
