// GENERATED-BY: session-<UUID>（DSH agent，2026-12-02 18:45 +08:00）
// LAST-EDIT: DSH agent，2026-12-02 18:45 +08:00。
// PURPOSE: 0.2.0 的独立入口 URL。官方 setBundleEnabled/reconcile 重建 loader entry 时，用这个从未被导入过的 URL 绕开 Host ESM cache 里的 0.1.1 index.js。
// ORIGIN: @deepseek-ai/cordis-plugin-loader 的 Entry.init 以 import(name) 取模块；Node 对同一 URL 直接复用旧模块（本目录的 ESM cache 实测：同 URL 重导入即使磁盘已改仍返回旧模块）。
// CUMULATIVE-DELTA: 首版。只做带版本的再导出（index.js?v=0.2.0），不复制任何实现；index.js 内 core/usage-view 以同一版本 query 导入。
export * from './index.js?v=0.2.0';
