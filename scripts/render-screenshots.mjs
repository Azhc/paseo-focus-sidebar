import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, "../assets");

function findChromeBinary() {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) {
    return process.env.CHROME_PATH;
  }

  // Check Playwright's cached Chromium builds first
  const pwCacheDirs = [
    path.join(os.homedir(), ".cache", "ms-playwright"),
    path.join(os.homedir(), "Library", "Caches", "ms-playwright"),
  ];
  for (const cacheDir of pwCacheDirs) {
    if (!fs.existsSync(cacheDir)) continue;
    const entries = fs
      .readdirSync(cacheDir)
      .filter((name) => name.startsWith("chromium-"))
      .sort()
      .reverse();
    for (const entry of entries) {
      const candidates = [
        path.join(cacheDir, entry, "chrome-linux64", "chrome"),
        path.join(cacheDir, entry, "chrome-linux", "chrome"),
        path.join(cacheDir, entry, "chrome-mac", "Chromium.app", "Contents", "MacOS", "Chromium"),
        path.join(cacheDir, entry, "chrome-mac-arm64", "Google Chrome for Testing.app", "Contents", "MacOS", "Google Chrome for Testing"),
      ];
      for (const candidate of candidates) {
        if (fs.existsSync(candidate)) return candidate;
      }
    }
  }

  // Fall back to system Chrome / Chromium binaries
  const systemCandidates = [
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ];
  for (const candidate of systemCandidates) {
    if (fs.existsSync(candidate)) return candidate;
  }

  throw new Error(
    "Chrome/Chromium binary not found. Set CHROME_PATH=/path/to/chrome or install Playwright Chromium.",
  );
}

const CHROME = findChromeBinary();
fs.mkdirSync(OUT_DIR, { recursive: true });

// Minimal crisp Lucide-style SVGs matching Focus Sidebar's actual icons
const ICONS = {
  search: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>`,
  plus: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="M12 5v14"/></svg>`,
  clock: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>`,
  folder: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/></svg>`,
  sliders: `<svg width="13.5" height="13.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="21" x2="14" y1="4" y2="4"/><line x1="10" x2="3" y1="4" y2="4"/><line x1="21" x2="12" y1="12" y2="12"/><line x1="8" x2="3" y1="12" y2="12"/><line x1="21" x2="16" y1="20" y2="20"/><line x1="12" x2="3" y1="20" y2="20"/><line x1="14" x2="14" y1="2" y2="6"/><line x1="8" x2="8" y1="10" y2="14"/><line x1="16" x2="16" y1="18" y2="22"/></svg>`,
  panelLeft: `<svg width="13.5" height="13.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="3" rx="2"/><path d="M9 3v18"/></svg>`,
  chevDown: `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>`,
  chevRight: `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>`,
  pinOff: `<svg width="12.5" height="12.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 17v5"/><path d="M15 9.34V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H7.89"/><path d="m2 2 20 20"/><path d="M9 9v1.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h11"/></svg>`,
  pencil: `<svg width="12.5" height="12.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/></svg>`,
  archive: `<svg width="12.5" height="12.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="20" height="5" x="2" y="3" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8"/><path d="M10 12h4"/></svg>`,
  chevDownSm: `<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>`,
  chevRightSm: `<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>`,
};

const BASE_CSS = `
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 100%;
    height: 100%;
    background: #0d0f12;
    color: #e6e8ec;
    font-family: -apple-system, BlinkMacSystemFont, "Inter", "Noto Sans CJK SC", "PingFang SC", "Segoe UI", sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  .canvas {
    width: 100%;
    height: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 20px;
    background: radial-gradient(circle at 30% 10%, #151922 0%, #0d0f12 65%);
  }
  .frame {
    width: 100%;
    height: 100%;
    background: #14161a;
    border: 1px solid rgba(255,255,255,0.085);
    border-radius: 14px;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    box-shadow: 0 20px 50px rgba(0,0,0,0.45);
  }
  .topbar {
    padding: 12px 12px 10px;
    border-bottom: 1px solid rgba(255,255,255,0.08);
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .search-row {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .search-box {
    flex: 1;
    height: 32px;
    border-radius: 7px;
    border: 1px solid rgba(255,255,255,0.09);
    background: rgba(255,255,255,0.04);
    padding: 0 9px;
    display: flex;
    align-items: center;
    gap: 7px;
    color: #8b929e;
    font-size: 12.5px;
  }
  .top-btn {
    width: 32px;
    height: 32px;
    border-radius: 7px;
    border: 1px solid rgba(255,255,255,0.09);
    background: rgba(255,255,255,0.04);
    color: #8b929e;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .pill-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 5px;
  }
  .pill {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 3px 9px;
    border-radius: 99px;
    border: 1px solid rgba(255,255,255,0.09);
    font-size: 11px;
    color: rgba(154,162,175,0.85);
    background: transparent;
  }
  .pill.active {
    border-color: rgba(255,255,255,0.22);
    background: rgba(255,255,255,0.10);
    color: rgba(230,232,236,0.95);
    font-weight: 500;
  }
  .host-dot {
    width: 5.5px;
    height: 5.5px;
    border-radius: 99px;
    background: #22c55e;
    opacity: 0.85;
  }
  .host-dot.idle { background: #8b929e; opacity: 0.5; }
  .seg-track {
    display: flex;
    align-items: center;
    background: #1d2027;
    border-radius: 8px;
    padding: 2px;
    gap: 2px;
  }
  .seg-item {
    flex: 1;
    height: 26px;
    border-radius: 6px;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
    font-size: 11.5px;
    color: rgba(154,162,175,0.82);
    border: 1px solid transparent;
  }
  .seg-item.active {
    background: #111317;
    border-color: rgba(255,255,255,0.1);
    color: rgba(230,232,236,0.95);
    font-weight: 500;
    box-shadow: 0 1px 2px rgba(0,0,0,0.28);
  }
  .scroll-body {
    flex: 1;
    padding: 8px 0 12px;
    display: flex;
    flex-direction: column;
    gap: 8px;
    overflow: hidden;
  }
  .sec-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 4px 14px;
    color: rgba(154,162,175,0.76);
    font-size: 11px;
    font-weight: 500;
    letter-spacing: 0.02em;
  }
  .sec-left {
    display: inline-flex;
    align-items: center;
    gap: 5px;
  }
  .cleanup-btn {
    font-size: 10.5px;
    padding: 2px 7px;
    border-radius: 5px;
    border: 1px solid rgba(255,255,255,0.1);
    color: rgba(154,162,175,0.85);
  }
  .ws-row {
    min-height: 48px;
    padding: 7px 11px;
    margin: 0 7px 1px;
    border-radius: 7px;
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 3px;
  }
  .ws-row.selected { background: rgba(255,255,255,0.085); }
  .ws-row.hovered { background: rgba(255,255,255,0.05); }
  .line1 {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .dot-wrap {
    width: 12px;
    height: 12px;
    border-radius: 99px;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }
  .dot-wrap.running { background: rgba(59,130,246,0.22); }
  .dot-wrap.needs_input { background: rgba(245,158,11,0.22); }
  .dot-wrap.failed { background: rgba(239,68,68,0.22); }
  .dot-wrap.attention { background: rgba(16,185,129,0.20); }
  .dot {
    width: 6.5px;
    height: 6.5px;
    border-radius: 99px;
  }
  .dot.running { background: #3b82f6; }
  .dot.needs_input { background: #f59e0b; }
  .dot.failed { background: #ef4444; }
  .dot.attention { background: #10b981; }
  .dot.done { background: #8b929e; opacity: 0.30; }
  .ws-title {
    flex: 1;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    font-size: 13px;
    font-weight: 400;
    color: rgba(230,232,236,0.76);
  }
  .ws-row.selected .ws-title, .ws-row.hovered .ws-title {
    color: rgba(230,232,236,0.96);
    font-weight: 500;
  }
  .rel-time {
    font-size: 11px;
    color: rgba(154,162,175,0.78);
    flex-shrink: 0;
  }
  .hover-actions {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    color: #9aa2af;
    flex-shrink: 0;
  }
  .hover-actions .pin-active { color: #f59e0b; }
  .line2 {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding-left: 20px;
    gap: 8px;
  }
  .meta-left {
    display: flex;
    align-items: center;
    gap: 5px;
    min-width: 0;
    overflow: hidden;
  }
  .chip {
    font-size: 10.5px;
    padding: 1px 6px;
    border-radius: 4px;
    background: rgba(255,255,255,0.06);
    color: rgba(154,162,175,0.84);
    flex-shrink: 0;
  }
  .proj {
    font-size: 11.5px;
    color: rgba(154,162,175,0.8);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .agent-pill {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 2px 6px;
    border-radius: 99px;
    background: rgba(255,255,255,0.065);
    color: rgba(154,162,175,0.84);
    font-size: 10.5px;
    flex-shrink: 0;
  }
  .agent-pill.expanded { background: rgba(255,255,255,0.11); }
  .adot {
    width: 5px;
    height: 5px;
    border-radius: 99px;
    display: inline-block;
  }
  .adot.running { background: #3b82f6; }
  .adot.needs_input { background: #f59e0b; }
  .adot.failed { background: #ef4444; }
  .adot.idle { background: #8b929e; opacity: 0.4; }
  .sub-list {
    padding: 2px 0 3px;
    display: flex;
    flex-direction: column;
    gap: 1px;
  }
  .sub-row {
    height: 27px;
    margin: 0 9px;
    padding: 0 10px 0 26px;
    border-radius: 6px;
    display: flex;
    align-items: center;
    gap: 7px;
    font-size: 11.5px;
    color: rgba(154,162,175,0.82);
  }
  .sub-row.active {
    background: rgba(255,255,255,0.07);
    color: rgba(230,232,236,0.92);
    font-weight: 500;
  }
  .sub-title {
    flex: 1;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .sub-meta {
    font-size: 10.5px;
    color: rgba(154,162,175,0.75);
  }
  .sub-meta.running { color: #60a5fa; }
`;

function renderSidebarHtml(locale) {
  const zh = locale === "zh-CN";
  const t = zh
    ? {
        search: "过滤标题 / 项目 / 标签...",
        allHosts: "全部主机",
        allLabels: "全部标签",
        byTime: "按时间",
        byProject: "按项目",
        labels: ["发版", "性能", "前端"],
        secLive: "需关注 / 进行中",
        secPinned: "置顶工作台",
        secToday: "今天",
        secWeek: "近 7 天",
        secOlder: "更早",
        cleanup: "批量清理",
        now: "刚刚",
        running: "运行中",
        rows: {
          r1: { title: "重构流式重试队列与退避策略", proj: "api-gateway", label: "性能", sub1: "主会话 · 退避逻辑实现", sub2: "单测回归验证" },
          r2: { title: "确认生产数据库迁移脚本权限", proj: "billing-svc", label: "发版" },
          r3: { title: "排查后台 Worker 内存峰值告警", proj: "search-index", label: "性能" },
          r4: { title: "高密度工作树侧边栏布局打磨", proj: "acme-web", label: "前端" },
          r5: { title: "Windows 本地构建路径兼容适配", proj: "acme-cli", label: "" },
          r6: { title: "更新 OpenAPI 响应模型与校验", proj: "api-gateway", label: "" },
          r7: { title: "优化键盘导航焦点样式与快捷键", proj: "acme-web", label: "前端" },
          r8: { title: "核查 Webhook 重试幂等性边界", proj: "billing-svc", label: "" },
          r9: { title: "整理 v1.4 发布变更日志", proj: "docs-site", label: "发版" },
        },
      }
    : {
        search: "Filter title, project, label...",
        allHosts: "All hosts",
        allLabels: "All",
        byTime: "By Time",
        byProject: "By Project",
        labels: ["release", "perf", "frontend"],
        secLive: "Live / Attention",
        secPinned: "Pinned",
        secToday: "Today",
        secWeek: "Last 7 Days",
        secOlder: "Older",
        cleanup: "Clean up",
        now: "now",
        running: "Running",
        rows: {
          r1: { title: "Refactor streaming retry queue & backoff", proj: "api-gateway", label: "perf", sub1: "Main session · Backoff logic", sub2: "Unit test verification" },
          r2: { title: "Approve database migration script", proj: "billing-svc", label: "release" },
          r3: { title: "Investigate worker memory spike", proj: "search-index", label: "perf" },
          r4: { title: "Polish high-density sidebar layout", proj: "acme-web", label: "frontend" },
          r5: { title: "Windows build path compatibility", proj: "acme-cli", label: "" },
          r6: { title: "Update OpenAPI response schemas", proj: "api-gateway", label: "" },
          r7: { title: "Refine keyboard navigation focus ring", proj: "acme-web", label: "frontend" },
          r8: { title: "Audit webhook retry idempotency", proj: "billing-svc", label: "" },
          r9: { title: "Draft v1.4 release changelog", proj: "docs-site", label: "release" },
        },
      };

  const row = ({ status, title, time, host, proj, label, dots, expanded, selected, hovered, subHtml }) => `
    <div class="ws-row ${selected ? "selected" : ""} ${hovered ? "hovered" : ""}">
      <div class="line1">
        <span class="dot-wrap ${status}"><span class="dot ${status}"></span></span>
        <span class="ws-title">${title}</span>
        ${
          hovered
            ? `<span class="hover-actions"><span class="pin-active">${ICONS.pinOff}</span><span>${ICONS.pencil}</span><span>${ICONS.archive}</span></span>`
            : `<span class="rel-time">${time}</span>`
        }
      </div>
      <div class="line2">
        <div class="meta-left">
          <span class="chip">${host}</span>
          <span class="proj">${proj}</span>
          ${label ? `<span class="chip">${label}</span>` : ""}
        </div>
        <span class="agent-pill ${expanded ? "expanded" : ""}">
          ${dots.map((d) => `<span class="adot ${d}"></span>`).join("")}
          ${dots.length > 1 ? `<span>${dots.length}</span>` : ""}
          ${expanded ? ICONS.chevDownSm : ICONS.chevRightSm}
        </span>
      </div>
    </div>
    ${subHtml || ""}
  `;

  return `<!doctype html>
<html>
<head><meta charset="utf-8" /><style>${BASE_CSS}</style></head>
<body>
  <div class="canvas">
    <div class="frame">
      <div class="topbar">
        <div class="search-row">
          <div class="search-box">${ICONS.search}<span>${t.search}</span></div>
          <div class="top-btn">${ICONS.plus}</div>
          <div class="top-btn">${ICONS.sliders}</div>
          <div class="top-btn">${ICONS.panelLeft}</div>
        </div>
        <div class="pill-row">
          <span class="pill active">${t.allHosts}</span>
          <span class="pill"><span class="host-dot"></span>prod-eu</span>
          <span class="pill"><span class="host-dot"></span>mac-studio</span>
          <span class="pill"><span class="host-dot idle"></span>dev-win</span>
        </div>
        <div class="pill-row">
          <span class="pill active">${t.allLabels}</span>
          ${t.labels.map((l) => `<span class="pill">${l}</span>`).join("")}
        </div>
        <div class="seg-track">
          <div class="seg-item active">${ICONS.clock}<span>${t.byTime}</span></div>
          <div class="seg-item">${ICONS.folder}<span>${t.byProject}</span></div>
        </div>
      </div>

      <div class="scroll-body">
        <div>
          <div class="sec-head"><span class="sec-left">${ICONS.chevDown} ${t.secLive} · 3</span></div>
          ${row({
            status: "running",
            title: t.rows.r1.title,
            time: t.now,
            host: "prod-eu",
            proj: t.rows.r1.proj,
            label: t.rows.r1.label,
            dots: ["running", "idle"],
            expanded: true,
            subHtml: `
              <div class="sub-list">
                <div class="sub-row active">
                  <span class="adot running"></span>
                  <span class="sub-title">${t.rows.r1.sub1}</span>
                  <span class="sub-meta running">${t.running} · ${t.now}</span>
                </div>
                <div class="sub-row">
                  <span class="adot idle"></span>
                  <span class="sub-title">${t.rows.r1.sub2}</span>
                  <span class="sub-meta">4m</span>
                </div>
              </div>
            `,
          })}
          ${row({ status: "needs_input", title: t.rows.r2.title, time: "3m", host: "mac-studio", proj: t.rows.r2.proj, label: t.rows.r2.label, dots: ["needs_input"] })}
          ${row({ status: "failed", title: t.rows.r3.title, time: "14m", host: "prod-eu", proj: t.rows.r3.proj, label: t.rows.r3.label, dots: ["failed", "idle", "idle"] })}
        </div>

        <div>
          <div class="sec-head"><span class="sec-left">${ICONS.chevDown} ${t.secPinned} · 2</span></div>
          ${row({ status: "attention", title: t.rows.r4.title, time: "25m", host: "mac-studio", proj: t.rows.r4.proj, label: t.rows.r4.label, dots: ["idle"], selected: true, hovered: true })}
          ${row({ status: "done", title: t.rows.r5.title, time: "1h", host: "dev-win", proj: t.rows.r5.proj, label: "", dots: ["idle"] })}
        </div>

        <div>
          <div class="sec-head"><span class="sec-left">${ICONS.chevDown} ${t.secToday} · 2</span></div>
          ${row({ status: "done", title: t.rows.r6.title, time: "2h", host: "mac-studio", proj: t.rows.r6.proj, label: "", dots: ["idle"] })}
          ${row({ status: "done", title: t.rows.r7.title, time: "4h", host: "mac-studio", proj: t.rows.r7.proj, label: t.rows.r7.label, dots: ["idle"] })}
        </div>

        <div>
          <div class="sec-head"><span class="sec-left">${ICONS.chevDown} ${t.secWeek} · 4</span></div>
          ${row({ status: "done", title: t.rows.r8.title, time: "2d", host: "prod-eu", proj: t.rows.r8.proj, label: "", dots: ["idle", "idle"] })}
        </div>

        <div>
          <div class="sec-head">
            <span class="sec-left">${ICONS.chevRight} ${t.secOlder} · 64</span>
            <span class="cleanup-btn">${t.cleanup}</span>
          </div>
        </div>
      </div>
    </div>
  </div>
</body>
</html>`;
}

function renderSettingsHtml(locale) {
  const zh = locale === "zh-CN";
  const t = zh
    ? {
        modalTitle: "外观与字体设置",
        secTitle: "外观与字体",
        rows: [
          { label: "行距与宽松度", hint: "调整每条工作区的高度与留白（侧边栏总宽度可直接拖动右侧分隔线拉宽）。", value: "适中（推荐）" },
          { label: "字体", hint: "默认跟随 Paseo 原生字体，也可以切换或指定自定义字体。", value: "跟随 Paseo 默认" },
          { label: "字号", hint: "「跟随 Paseo」会随 Paseo 外观界面字号自动缩放。", value: "跟随 Paseo" },
          { label: "文字柔和度", hint: "默认与 Paseo 原版侧边栏一致（0.76 柔白），不刺眼。", value: "Paseo 原版（推荐）" },
          { label: "标签配色", hint: "保持侧边栏柔和视觉，或按标签名轻度彩色区分。", value: "柔和中性（与原版一致）" },
          { label: "时间与分桶依据", hint: "默认按你最后一次发消息的时间计算，避免点开旧会话或后台关闭导致时间漂移。", value: "最后发消息时间（推荐）" },
        ],
        reset: "恢复默认",
      }
    : {
        modalTitle: "Display & Font Settings",
        secTitle: "Display & Typography",
        rows: [
          { label: "Row spacing", hint: "Controls vertical height and padding of each workspace row.", value: "Comfortable (Recommended)" },
          { label: "Font family", hint: "Inherit Paseo's font or choose a custom typeface.", value: "Follow Paseo" },
          { label: "Title font size", hint: "Auto scales with Paseo Settings -> Appearance -> Interface size.", value: "Follow Paseo" },
          { label: "Text softness", hint: "Matches Paseo's native soft sidebar contrast by default.", value: "Paseo native (Recommended)" },
          { label: "Label chips", hint: "Keep muted native chips or subtle color-coded labels.", value: "Muted neutral (Paseo style)" },
          { label: "Timestamp & bucket basis", hint: "Last prompt uses when you last sent a message, avoiding drift from reopen/close events.", value: "Last prompt (Recommended)" },
        ],
        reset: "Reset defaults",
      };

  const css = `
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: 100%; height: 100%; background: #0d0f12; color: #e6e8ec;
      font-family: -apple-system, BlinkMacSystemFont, "Inter", "Noto Sans CJK SC", "PingFang SC", "Segoe UI", sans-serif;
      -webkit-font-smoothing: antialiased;
    }
    .canvas {
      width: 100%; height: 100%; display: flex; align-items: center; justify-content: center;
      padding: 24px; background: radial-gradient(circle at 30% 10%, #151922 0%, #0d0f12 65%);
    }
    .modal {
      width: 100%; background: #16181d; border: 1px solid rgba(255,255,255,0.09);
      border-radius: 14px; overflow: hidden; box-shadow: 0 22px 54px rgba(0,0,0,0.5);
    }
    .modal-head {
      padding: 15px 18px; border-bottom: 1px solid rgba(255,255,255,0.08);
      display: flex; align-items: center; justify-content: space-between;
      font-size: 14.5px; font-weight: 600; color: rgba(230,232,236,0.95);
    }
    .modal-body { padding: 16px 18px 18px; display: flex; flex-direction: column; gap: 14px; }
    .sec-title { font-size: 12px; font-weight: 600; color: #8b929e; letter-spacing: 0.02em; }
    .card {
      background: #1b1e25; border: 1px solid rgba(255,255,255,0.08); border-radius: 11px;
      overflow: hidden;
    }
    .srow {
      padding: 13px 15px; display: flex; align-items: center; justify-content: space-between; gap: 14px;
      border-bottom: 1px solid rgba(255,255,255,0.06);
    }
    .srow:last-child { border-bottom: none; }
    .sleft { flex: 1; display: flex; flex-direction: column; gap: 3px; }
    .slabel { font-size: 13px; font-weight: 500; color: rgba(230,232,236,0.9); }
    .shint { font-size: 11.5px; line-height: 1.45; color: #8b929e; }
    .select {
      flex-shrink: 0; min-width: 175px; height: 32px; padding: 0 10px; border-radius: 8px;
      border: 1px solid rgba(255,255,255,0.11); background: #14161a;
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
      font-size: 12px; color: rgba(230,232,236,0.88);
    }
    .footer { display: flex; justify-content: flex-end; }
    .reset-btn {
      padding: 6px 13px; border-radius: 7px; border: 1px solid rgba(255,255,255,0.1);
      font-size: 12px; color: #9aa2af;
    }
  `;

  return `<!doctype html>
<html>
<head><meta charset="utf-8" /><style>${css}</style></head>
<body>
  <div class="canvas">
    <div class="modal">
      <div class="modal-head">
        <span>${t.modalTitle}</span>
        <span style="color:#8b929e;font-size:16px">×</span>
      </div>
      <div class="modal-body">
        <div class="sec-title">${t.secTitle}</div>
        <div class="card">
          ${t.rows
            .map(
              (r) => `
            <div class="srow">
              <div class="sleft">
                <div class="slabel">${r.label}</div>
                <div class="shint">${r.hint}</div>
              </div>
              <div class="select">
                <span>${r.value}</span>
                <span style="color:#8b929e">${ICONS.chevDownSm}</span>
              </div>
            </div>
          `,
            )
            .join("")}
        </div>
        <div class="footer"><span class="reset-btn">${t.reset}</span></div>
      </div>
    </div>
  </div>
</body>
</html>`;
}

function capture(tmpDir, html, outFile, width, height) {
  const htmlPath = path.join(tmpDir, `${path.basename(outFile, ".png")}.html`);
  fs.writeFileSync(htmlPath, html, "utf8");
  execFileSync(
    CHROME,
    [
      "--headless=new",
      "--no-sandbox",
      "--disable-gpu",
      "--hide-scrollbars",
      "--force-device-scale-factor=2",
      `--window-size=${width},${height}`,
      `--screenshot=${outFile}`,
      pathToFileURL(htmlPath).href,
    ],
    { stdio: "pipe" },
  );
}

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "paseo-focus-sidebar-shots-"));
try {
  capture(tmpDir, renderSidebarHtml("en"), path.join(OUT_DIR, "screenshot-en.png"), 460, 895);
  capture(tmpDir, renderSidebarHtml("zh-CN"), path.join(OUT_DIR, "screenshot-zh-CN.png"), 460, 895);
  capture(tmpDir, renderSettingsHtml("en"), path.join(OUT_DIR, "screenshot-settings-en.png"), 580, 710);
  capture(tmpDir, renderSettingsHtml("zh-CN"), path.join(OUT_DIR, "screenshot-settings-zh-CN.png"), 580, 710);
  console.log(`Generated 4 screenshots in ${OUT_DIR} using ${CHROME}`);
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
