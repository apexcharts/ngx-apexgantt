/*
 * Public API Surface of ngx-apexgantt
 */

// Type-only re-exports from apexgantt (zero runtime cost)
export type {
  // Options (the `options` input and update() take Partial<GanttUserOptions>)
  GanttUserOptions,
  GanttTheme,
  ThemeMode,

  // Task model
  TaskInput,
  Task,
  TaskDependency,
  DependencyType,
  BaselineInput,
  BaselineOptions,
  ParsingConfig,
  ParsingValue,

  // Annotations
  Annotation,
  Orientation,

  // Toolbar
  ToolbarItem,
  ToolbarButton,
  ToolbarSelect,
  ToolbarSeparator,
  ToolbarContext,
  ColumnListItem,

  // Typed event map and the detail of every event (one per Output)
  GanttEventMap,
  TaskUpdateEventDetail,
  TaskValidationErrorEventDetail,
  TaskUpdateSuccessEventDetail,
  TaskUpdateErrorEventDetail,
  TaskAddedEventDetail,
  TaskDeletedEventDetail,
  TaskMovedEventDetail,
  DependencyChangeEventDetail,
  TaskDraggedEventDetail,
  TaskResizedEventDetail,
  TaskProgressChangedEventDetail,
  SelectionChangeEventDetail,
  DependencyArrowUpdateDetail,
  HistoryChangeEventDetail,
  SortChangeEventDetail,
  FilterChangeEventDetail,
  GroupChangeEventDetail,
  ColumnResizeEventDetail,
  ColumnReorderEventDetail,

  // apexgantt 3.20: method options, update sources, dependency links, tooltips
  DependencyLink,
  TaskUpdateSource,
  GanttUpdateOptions,
  ScrollToTaskOptions,
  UpdateTaskOptions,
  TooltipTemplate,
  TooltipTemplateContext,
} from "apexgantt";

// `GanttOptions` is the name earlier docs used; it is the same type.
export type { GanttUserOptions as GanttOptions } from "apexgantt";

// Value re-exports (needed at runtime)
export {
  ApexGantt,
  TaskType,
  ColumnKey,
  ColumnList,
  GanttEvents,
  LightTheme,
  DarkTheme,
  getTheme,
  DataParser,
} from "apexgantt";

// Angular wrapper components and services
export { NgxApexGanttComponent } from "./lib/ngx-apexgantt.component";
export { NgxApexGanttModule } from "./lib/ngx-apexgantt.module";
export {
  APEXGANTT_LICENSE_KEY,
  setApexGanttLicense,
  provideApexGanttLicense,
} from "./lib/ngx-apexgantt.license";
