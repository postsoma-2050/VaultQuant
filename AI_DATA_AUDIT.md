# AI 报告数据链路审查与离线验证

## 范围与约束

审查报告生成、追问、行情读取、策略上下文、报告保存/列表/重新打开的完整数据传递过程。
所有运行验证均使用合成交易、内存 action/数据库替身、fetch 与 Anthropic SDK mock；浏览器仅连接隔离测试的本机 HTTP 服务。
未打开真实数据库，未加载 `.env`，未发起真实 AI/行情请求，未执行 git 操作；未启动项目 Next 应用。

## 数据流程与修复

1. **交易与策略读取**：静态追踪 `private/layout.tsx` → `getAllTradeRecords` / `getAllStrategies` → Redux 初始化 → 报告页面。新增 `buildAIContext`，保存原交易 metadata、notes、策略 ID、已应用规则、事件账本、策略定义及 `capturedAt`。策略定义与交易当时记录的规则满足状态分别提供，提示模型不要推断缺失证据。
2. **有效持仓**：提取并复用 `aggregateOpenPositions` 的 `isActiveOpenTrade` 条件：无 closeDate、isActiveTrade !== false、有限且大于零的剩余 quantity。支持旧记录缺少 active 标志。symbol 匹配统一 trim/uppercase，原交易 symbol 不重写。
3. **多事件口径**：剩余数量与 VWAP 直接使用账本结果，不重复扣减。已实现结果使用 `getAnalyticsCloses`，包含未完全平仓交易的减仓事件；排除加仓与未知盈亏，保留真实零盈亏；有事件账本时不再累加父交易汇总。本地品种分析也改用相同已实现事件。
4. **缺失行情**：无行情、非有限数、非正数、无有效成本均保持未知。任何持仓无法估值时组合总额/P&L/百分比为 null，并记录 unpricedPositions；空组合仍为真实零。界面与历史列表不再将未知金额转换成零。
5. **行情 hook**：按接口 20-symbol 上限分批，处理大小写/空格匹配，标记部分缺失，失败刷新不保留陈旧报价；取消旧 symbol 请求并隔离旧响应。服务端仅缓存有效正价格。
6. **报告快照与追问**：首次生成固定同一份交易、价格与策略快照。行情刷新不替换已生成分析或已保存上下文。追问直接使用该快照，不再额外取价或将当前 Redux 交易当作历史报告数据。旧报告无 aiContext 时仅使用原先保存的持仓、汇总和对话，不补造历史交易/策略，显式空数组保持为空。
7. **API/provider**：两个实际 POST 路由共用请求解析、JSON 清理和响应结构校验。初始接口继续返回 claudeComments/liveExposureChecklist；追问继续返回 content[0].text 内的 answer JSON。OpenAI-compatible 与 Anthropic 均统一处理文本和 markdown fence；Anthropic 非文本块不再被误读为第一段回答。无效请求返回 400；provider/响应结构错误返回 502。模型提示明确事件、快照和 null 的含义。
8. **保存与恢复**：ReportType 增加可选 aiContext，无数据库迁移。现有 saveReport/getReportById 保存并恢复 JSON 快照；getReports 保留未知 exposure 为 null。AI 重试保留已有分类对话；追问答案写回提交时的分类，并防止该分类重复提交。

## 已运行验证

- `src/features/ai/buildAIContext.test.ts`：10 项；多空 P/L、剩余数量、事件去重、旧式平仓、零/未知盈亏、缺失/非法/部分行情、无效持仓与 legacy active 标志、symbol 大小写/空格、策略快照脱离原对象、JSON 往返、旧报告空数据、本地品种统计。
- `src/features/ai/apiFlow.test.ts`：直接调用两个实际 POST 和行情 GET。mock OpenAI-compatible fetch 与 Anthropic messages.create，分别验证初始和追问响应契约、上下文透传、Anthropic 非文本块及 fenced JSON；覆盖旧初始数组请求、旧追问 trades fallback、非法请求、空/错误 JSON、结构错误、provider HTTP 失败、缺 key、行情规范化/无效值/失败/缓存。
- `src/server/actions/archive.ai.test.ts`：执行实际 saveReport/getReportById/getReports，底层完全为内存替身；验证快照保存/读取/更新不重复插入、未知 exposure、消息数、原历史报告结构及不存在 ID。
- `src/components/tradeAI/aiReportFlow.test.ts`：headless Chrome 中运行实际新报告页、历史页、ReportPage、GeneratedReport 与行情 hook。验证生成→保存→重新打开→追问→更新；当前账户改变不污染历史；原历史报告缺快照仍可追问；错误恢复、错误回答、AI 重试不丢对话、等待时切分类；23 品种分批、大小写匹配、行情刷新、失败清空、旧响应隔离、空 symbols 清空。
- 回归：`getClosedTradesForDay.test.ts`、`getDataForSummary.test.ts`、`campaignEngine.test.ts`，验证事件读取和导入账本口径。
- 全仓：`node_modules/.bin/tsc --noEmit --incremental false`。
- 本次所涉 TS/TSX：定向 ESLint 与独立空白/EOF 检查。

## 未覆盖与边界

- 未运行真实 SQLite/Drizzle 集成、真实用户数据读取或迁移；数据库持久性、事务、查询行为仅静态审查，保存/读取由内存替身验证。
- 未验证真实 provider 鉴权、网络协议、模型可用性/输出质量、真实行情准确性或服务限流；SDK 方法被替换，未测试 SDK 内部 HTTP/重试实现。
- 未运行 Next 生产 build、真实 server actions 传输/路由打包或完整站点 E2E，也未运行会触及真实数据库的仓库 QA 脚本。
- 旧报告未保存过的交易/策略无法还原；历史标价若当初已保存为零或过期价格，不能据现有 JSON 可靠修复。
- 报告及追问采用生成时快照；获取新账户/价格分析需重新生成报告。未实现模型 token 分块、大账户上下文裁剪、所有第三方 provider 的特有扩展格式。
- 这是数据正确性与兼容性审查，不是完整安全审计、金融建议正确性验证或全仓功能测试。
