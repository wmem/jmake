import type {Rule} from './types.js';

// 内置模块可提供可核对的历史规则；不进入公开配置/查询结果，也不执行历史命令。
export const legacyProducers = new WeakMap<Rule,()=>Promise<Rule|undefined>>();
