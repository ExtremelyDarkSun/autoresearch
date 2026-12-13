// GENERATED-BY: DSH agent（r98-status-publication，2026-12-10 +08:00）
// LAST-EDIT: 首版。把「公开宿主版续接池」适配成 status-review 现有 index/focus-hook 需要的形状。
// PURPOSE: 只做形状适配，不复制、不改写池本体：
//            · `has(key)`      —— 在案或挂起的身份是否存在（原池只有 entries/durable，没有 has）。
//            · `retain(p,keys)` —— 原池 `retain` 返回 void；这里补 `{unconfirmed}`，用池自己导出的
//                                  `pendingStops` 里属于本次保留键的未确认停止项，⛔ 不新造台账、⛔ 不伪造已停。
//            · 其余 run/disposeParent/dispose/entries 原样转发。
// ORIGIN: kernel/hosts/dsh/plugins/framework-repair/continuable.mjs（公开宿主版池，唯一实现）；
//          kernel/adapters/dsh-source/dsh-status-review/{index.mjs,focus-hook.mjs} 对池的调用形状
//          （`has(key)`、`retain(...).unconfirmed`）。本文件不实现任何子会话逻辑。
// CUMULATIVE-DELTA: 首版。⛔ 不联网、不写盘、不读 profile；适配层不改变池的错误码与停止语义。

/**
 * 适配公开宿主版续接池。
 * @param {object} pool - `createContinuationPool()` 的返回值。
 * @returns {{has: (key: string) => boolean, retain: (parent: object, keys: string[]) => Promise<{unconfirmed: string[]}>, run: Function, disposeParent: Function, dispose: Function, entries: Map}}
 */
export function adaptPool(pool) {
  if (!pool || typeof pool.run !== 'function' || typeof pool.retain !== 'function') {
    throw new TypeError('pool-adapter：需要一个带 run/retain 的续接池（未适配、未回退）。')
  }
  const entriesOf = () => (pool.entries instanceof Map ? pool.entries : new Map())
  const durableOf = () => (pool.durable instanceof Map ? pool.durable : new Map())
  /**
   * 未确认停止的键：只取「池自己记在 pendingStops 且属于本条身份空间」的项目。
   * ⛔ 不把 timeout/取消/路由变化推断成「已停」，也⛔ 不新建任何持久记录。
   * @param {string[]} keys - 本次要求保留的身份键。
   * @returns {string[]} 仍未确认停止的键。
   */
  const unconfirmedOf = keys => {
    const stops = pool.pendingStops instanceof Map ? [...pool.pendingStops.keys()] : []
    return stops.filter(key => keys.includes(key))
  }
  return {
    has(key) {
      return entriesOf().has(key) || durableOf().has(key)
    },
    async retain(parent, keys) {
      const list = Array.isArray(keys) ? keys : []
      await pool.retain(parent, list)
      return { unconfirmed: unconfirmedOf(list) }
    },
    run: (...args) => pool.run(...args),
    disposeParent: parent => pool.disposeParent(parent),
    dispose: () => pool.dispose(),
    entries: entriesOf(),
  }
}
