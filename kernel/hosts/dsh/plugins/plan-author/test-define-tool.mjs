// PORTING: plan-author 离线测试用的 **defineTool 替身**（不是宿主实现，不随插件加载）。
// PURPOSE: 本仓库里没有 `@deepseek-ai/dsh-tools`（那是宿主 profile 在运行期解析的官方包）。
//          离线测试要验证的是「插件交给宿主的工具定义 + 插件的 execute 逻辑」，所以这里只实现
//          宿主已声明的**参数 schema 校验子集**：对象/数组/字符串/枚举、`required: true` 属性、
//          `additionalProperties: false` 的拒额外键、`type: 'json'` 放行。
//          ⛔ 它不实现宿主的其它行为（输出渲染、并发调度、超时、权限、surface 校验）。
//          ⛔ 不要把它当成「插件已能在真实宿主加载」的证据；真实加载见 README「未验证」一节。
// ORIGIN: index.mjs 里 defineTool({...}) 的调用形状 + 宿主 schema 校验的公开语义。

/** schema 校验失败：错误消息里带 invalid arguments / additional property 字样，便于测试断言。 */
class SchemaError extends Error {
  constructor(path, message) {
    super(`invalid arguments: ${path === '' ? '(根)' : path} ${message}`);
    this.name = 'SchemaError';
    this.path = path;
  }
}

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);

/**
 * 按声明式 schema 校验一个值。
 * @param {unknown} value - 待校验值。
 * @param {object} schema - 属性描述（含 type / required / enum / items / properties / additionalProperties）。
 * @param {string} path - 当前路径（报错定位用）。
 * @param {string} label - 字段名（根级报错用）。
 */
function check(value, schema, path, label) {
  if (schema === undefined) return;
  const where = path === '' ? label : path;
  if (value === undefined) {
    if (schema.required === true) throw new SchemaError(where, '是必填项');
    return;
  }
  if (Array.isArray(schema.enum) && !schema.enum.includes(value)) {
    throw new SchemaError(where, `必须是 ${schema.enum.join(' / ')} 之一（实际 ${JSON.stringify(value)}）`);
  }
  switch (schema.type) {
    case 'json':
      return;
    case 'string':
      if (typeof value !== 'string') throw new SchemaError(where, '必须是字符串');
      return;
    case 'number':
      if (typeof value !== 'number') throw new SchemaError(where, '必须是数字');
      return;
    case 'boolean':
      if (typeof value !== 'boolean') throw new SchemaError(where, '必须是布尔值');
      return;
    case 'array':
      if (!Array.isArray(value)) throw new SchemaError(where, '必须是数组');
      value.forEach((item, index) => check(item, schema.items, `${where}[${index}]`, label));
      return;
    case 'object': {
      if (!isObject(value)) throw new SchemaError(where, '必须是对象');
      const properties = schema.properties ?? {};
      if (schema.additionalProperties === false) {
        for (const key of Object.keys(value)) {
          if (!Object.hasOwn(properties, key)) throw new SchemaError(where, `含未声明的属性 ${key}（additional property; additionalProperties: false）`);
        }
      }
      for (const [key, child] of Object.entries(properties)) {
        check(value[key], child, where === label && path === '' ? key : `${where}.${key}`, label);
      }
      return;
    }
    default:
      return;
  }
}

/**
 * 造一个工具定义（与 `@deepseek-ai/dsh-tools` 的 defineTool 同调用形状）。
 * @param {object} definition - 工具定义。
 * @returns {object} 可直接注册到 ctx.tools 的工具对象。
 */
export function defineTool(definition) {
  if (!isObject(definition) || typeof definition.name !== 'string' || definition.name === '') {
    throw new Error('defineTool 需要带 name 的定义对象。');
  }
  if (typeof definition.execute !== 'function') throw new Error(`defineTool(${definition.name}) 缺少 execute。`);
  const { parameters, execute } = definition;
  return {
    ...definition,
    /** 校验参数后再转给插件的 execute；校验失败时不会碰到插件逻辑。 */
    async execute(args, exec) {
      const root = isObject(args) ? args : {};
      for (const [key, schema] of Object.entries(parameters ?? {})) check(root[key], schema, '', key);
      return execute(root, exec);
    },
  };
}

export default defineTool;
