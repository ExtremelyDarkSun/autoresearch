// GENERATED-BY: DSH 子 agent，2026-12-04 +08:00。
// LAST-EDIT: DSH 子 agent，2026-12-04 +08:00。
// PURPOSE: 0.3.0 的独立入口 URL。官方 setBundleEnabled/reconcile 重建 loader entry 时，用这个从未被导入过的 URL 绕开 Host ESM cache 里的旧模块。
// ORIGIN: @deepseek-ai/cordis-plugin-loader 的 Entry.init 以 import(name) 取模块；Node 对同一 URL 直接复用旧模块。
// CUMULATIVE-DELTA: 首版。只做带版本的再导出（index.js?v=0.3.0），不复制任何实现；index.js 内 core/usage-view/question-bridge 以同一版本 query 导入。
export * from './index.js?v=0.3.0';
