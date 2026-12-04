export {
  CHART_KINDS,
  PLAN_GROUPINGS,
  chartSchema,
  measureKeys,
  parseChart,
  type ChartAxis,
  type ChartFormat,
  type ChartKind,
  type ChartSeries,
  type ChartSpec,
  type ParseResult,
  type PlanSource,
  type Row,
  type TableSource,
} from './spec.js';
export {
  markdownTables,
  planCounts,
  tableRows,
  toNumber,
  withPlanDefaults,
  type PlanPart,
} from './data.js';
export { fitText, numberFormat, textWidth } from './format.js';
export {
  DARK_THEME,
  NEUTRAL_THEME,
  layoutChart,
  type Entrance,
  type Layer,
  type Mark,
  type Reveal,
  type Scene,
  type SceneOptions,
  type Theme,
} from './scene.js';
export { escapeXml, sceneToSvg } from './svg.js';
export { chartFences, CHART_GRAMMAR, type ChartFence } from './fences.js';
