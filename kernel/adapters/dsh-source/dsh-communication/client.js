// GENERATED-BY: session-<UUID>（DSH agent，2026-12-02 17:58 +08:00）
// LAST-EDIT: DSH agent，2026-12-02 18:59 +08:00（0.2.0：客户端显式要求 wire schema=2 且 topicBound=true，不再把旧 v1 的 eligible=true 当绑定证明）。
// PURPOSE: 在聊天本轮结尾折叠显示「沟通插件用量」；复用原生 turn-tail 的原生 tokenUsage（经标准 useChat），不改原生注册、不发模型请求。
// ORIGIN: dsh-client-ui-chat 的 turn-tail 子插槽 conversation.chat.turnTail（ui-chat:6854-6863 声明，:6580 renderSlot）；标准钩子 useChat（ui-chat:12317-12319 uiSession.provide）与 useProjection（ui-session:121-130）。
// CUMULATIVE-DELTA: 第四版（0.2.0）。显示门显式要求 wire schema===2 且 topicBound===true，再叠加 eligible/injected/轮次；旧 v1 视图（无 topicBound）与 topicBound=false 一律隐藏，避免更新期间残留旧 wire 误显示。v2 重放投影会保留 0.1.1 历史，不回退到无绑定信息的 v1。此前第二版只追加子插槽条目，不覆盖原生 turn-tail；第三版只加了 wire v2 说明。
window.__ModuleLoader__.load({
  id: '@local/dsh-communication',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    /** 与 usage-view.mjs 共用同一个投影 key（客户端是纯浏览器模块，不能 import 宿主文件）。 */
    const PROJECTION_KEY = 'communicationUsage';
    /** 与 usage-view.mjs 的 PROJECTION_SCHEMA 同步：v2 才有 topicBound，v1 的 eligible 不能当绑定证明。 */
    const PROJECTION_SCHEMA = 2;
    const UNKNOWN = '未知';
    const DETAIL_ATTR = 'data-dsh-communication-usage';
    const SUMMARY_TEXT = '沟通插件用量';

    const isCount = value => typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
    const isSeq = value => Number.isSafeInteger(value) && value >= 0;
    /** 缺数据写未知；真实 0 原样保留为 0。 */
    const countText = value => (isCount(value) === null ? UNKNOWN : String(value));

    /**
     * 取某一轮的投影行；只接受 0.2.0 的 v2 视图（schema=2 且 topicBound=true），
     * 旧 v1 视图的 eligible 不能当绑定证明；未绑定、未注入、轮次早于注入轮都不显示。
     * @param {object|null} view useProjection('communicationUsage') 的 wire 视图。
     * @param {unknown} turn 本轮轮号。
     * @returns {{turn: number, responses: number, steps: number, retries: number}|null} 行或 null。
     */
    function turnRow(view, turn) {
      if (view === null || typeof view !== 'object') return null;
      // 显式要求 v2 与 topicBound：更新期间残留的旧 wire（无 topicBound）不得展示。
      if (view.schema !== PROJECTION_SCHEMA) return null;
      if (view.topicBound !== true) return null;
      if (view.eligible !== true || view.injected !== true) return null;
      if (!isSeq(turn)) return null;
      if (isSeq(view.injectedFromTurn) && turn < view.injectedFromTurn) return null;
      const rows = Array.isArray(view.turns) ? view.turns : [];
      return rows.find(row => row !== null && typeof row === 'object' && row.turn === turn) ?? null;
    }

    /** provider 上报的三桶输入合计；任一缺失即未知（不拿其它项推算补齐）。 */
    function billedInput(usage) {
      if (usage === null || typeof usage !== 'object') return null;
      const uncached = isCount(usage.uncachedInputTokens);
      const cacheRead = isCount(usage.cacheReadTokens);
      const cacheWrite = isCount(usage.cacheWriteTokens);
      if (uncached === null || cacheRead === null || cacheWrite === null) return null;
      return uncached + cacheRead + cacheWrite;
    }

    /**
     * 组织折叠块里的文本行：估算、可确认响应数、日志步骤数、原生计量分开说。
     * @param {object|null} view 投影视图。
     * @param {unknown} turn 本轮轮号。
     * @param {object|null|undefined} nativeUsage 原生 turn-tail 的 data.tokenUsage（deriveTurnTokenUsage 的严格聚合）。
     * @returns {string[]|null} 文本行；不该显示时为 null。
     */
    function usageLines(view, turn, nativeUsage) {
      const row = turnRow(view, turn);
      if (row === null) return null;
      const estimate = view.estimate !== null && typeof view.estimate === 'object' ? view.estimate : {};
      const perRequest = isCount(estimate.tokensPerRequest);
      const responses = isCount(row.responses) ?? 0;
      const steps = isCount(row.steps) ?? 0;
      const retries = isCount(row.retries) ?? 0;
      const lowerBound = turn === view.injectedFromTurn;
      const usage = nativeUsage !== null && typeof nativeUsage === 'object' ? nativeUsage : null;
      const lines = [];
      lines.push(perRequest === null
        ? '注入指令文本估算：未知（没有可用的注入文本估算方法）'
        : `注入指令文本估算：每次约 ${perRequest} token（估算：按 4 字符≈1 token 的启发式，未用真实 tokenizer；不按请求次数求和，不是账单增量）`);
      lines.push(`本轮可确认含指令的已完成模型响应：${responses} 次（证据：注入之后的 assistant/message${lowerBound ? '；注入证据之前的响应未计入，是本轮下界' : ''}）`);
      lines.push(`本轮注入后的日志步骤数：${steps} 次；显式重试：${retries} 次（日志里的 step/start 与重试数量，不等于请求数，也不能当计费下界）`);
      lines.push('额外模型调用：0 次（设计默认：本插件不另发模型请求）');
      lines.push('本轮相关请求原生计量（provider 上报、按轮聚合；不是插件增量）：');
      lines.push(`  未缓存输入：${countText(usage?.uncachedInputTokens)}`);
      lines.push(`  输出：${countText(usage?.outputTokens)}`);
      lines.push(`  缓存读：${countText(usage?.cacheReadTokens)}`);
      lines.push(`  缓存写：${countText(usage?.cacheWriteTokens)}`);
      lines.push(`  推理：${countText(usage?.reasoningTokens)}`);
      const billed = billedInput(usage);
      lines.push(`  计费输入（三桶合计）：${billed === null ? UNKNOWN : String(billed)}`);
      lines.push('金额：未知（缺可靠当前模型价格与缓存计费口径）');
      lines.push('口径：注入是否发生只认 system/message 里出现完整提示词正文；provider usage 来自本轮原生 tokenUsage，两者都不能当作插件带来的账单增量。');
      return lines;
    }

    /** 折叠块本体（纯展示；默认收起，不进研究正文）。 */
    function usageDetails(lines, key) {
      return h('details', {
        key,
        [DETAIL_ATTR]: '',
        style: { marginTop: '4px' },
      },
      h('summary', {
        style: { color: 'var(--dsw-alias-text-secondary)', cursor: 'pointer', fontSize: '12px' },
      }, SUMMARY_TEXT),
      h('div', {
        style: {
          color: 'var(--dsw-alias-text-secondary)',
          fontSize: '12px',
          lineHeight: '1.6',
          paddingLeft: '8px',
        },
      }, lines.map((text, index) => h('div', { key: index }, text))));
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        // 只贡献原生 turn-tail 自己声明的子插槽；原生 entry 的 inject/locale/children 保持原样。
        ctx.slots.inject('conversation.chat.turnTail', () => ctx.slots.register({
          name: 'conversation.chat.turnTail',
          id: 'communication-usage',
          order: 50,
        }, CommunicationUsageTail));

        /**
         * 原生 turn-tail 尾巴里的一条列表项：拿 owner props 的 turn，用标准 useProjection
         * 读本插件投影、用标准 useChat 读本轮原生 tokenUsage。任何读取路径缺失都只隐藏自己。
         *
         * 实测（temp/communication_usage_probe.json，2026-12-02 GUI fiber）：owner props 的
         * `turn` 不是数字，而是 Turn 对象 `{ turn: 18, start, end, status, steps, data }`。
         * 必须取 `.turn`，否则轮号判定失败、整块静默不渲染。
         */
        function CommunicationUsageTail(props) {
          const ownerTurn = props?.turn;
          const turn = isSeq(ownerTurn) ? ownerTurn : (isSeq(ownerTurn?.turn) ? ownerTurn.turn : null);
          const useProjection = typeof props?.useProjection === 'function' ? props.useProjection : null;
          const original = useProjection === null ? null : useProjection(PROJECTION_KEY, value => value ?? null);
          const workspace = useProjection === null ? null : useProjection('workspaceCommunicationUsage', value => value ?? null);
          const view = workspace?.eligible === true ? (original?.eligible === true ? null : workspace) : original;
          const useChat = typeof props?.useChat === 'function' ? props.useChat : null;
          const nativeUsage = useChat === null || !isSeq(turn) ? null : useChat(snapshot => {
            const keys = snapshot?.locations?.getTurn?.(turn);
            if (!Array.isArray(keys)) return null;
            for (const key of keys) {
              const node = snapshot.nodes?.get?.(key);
              if (node?.kind === 'turn-tail') return node.data?.tokenUsage ?? null;
            }
            return null;
          });
          const lines = usageLines(view, turn, nativeUsage);
          if (lines === null) return null;
          return usageDetails(lines, 'communication-usage');
        }
      },
    };
  },
});
