import {
  Component,
  ElementRef,
  Input,
  OnChanges,
  OnDestroy,
  AfterViewInit,
  SimpleChanges,
  ViewChild,
  NgZone,
  ChangeDetectorRef,
  Output,
  EventEmitter,
  PLATFORM_ID,
  inject,
} from "@angular/core";
import { isPlatformBrowser } from "@angular/common";

import { ApexGantt } from "apexgantt";

import type {
  TaskInput,
  Task,
  GanttUserOptions,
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
} from "apexgantt";

type GanttEventName = keyof GanttEventMap;
type GanttEventDetail<K extends GanttEventName> = GanttEventMap[K]["detail"];

/**
 * Where the core dispatches an event.
 * - `chart`: on the chart element (the wrapper's inner container), bubbling.
 * - `root`: on the chart's document or shadow root, not bubbling, with the
 *   chart's instance id in the detail.
 */
type EventScope = "chart" | "root";

/**
 * Every core event, each re-emitted by the Output of the same name. The mapped
 * type makes a core event with no entry here a compile error.
 */
const GANTT_EVENTS: { readonly [K in GanttEventName]: EventScope } = {
  taskUpdate: "chart",
  taskValidationError: "chart",
  taskUpdateSuccess: "chart",
  taskUpdateError: "chart",
  taskAdded: "chart",
  taskDeleted: "chart",
  taskMoved: "chart",
  dependencyAdded: "chart",
  dependencyRemoved: "chart",
  taskDragged: "chart",
  taskResized: "chart",
  taskProgressChanged: "chart",
  selectionChange: "chart",
  dependencyArrowUpdate: "root",
  historyChange: "chart",
  sortChange: "chart",
  filterChange: "chart",
  groupChange: "chart",
  columnResize: "chart",
  columnReorder: "chart",
};

/**
 * What `theme` takes, read from the installed core so a registered theme name
 * is accepted from apexgantt 3.21.0 on.
 */
type ThemeInput = NonNullable<GanttUserOptions["theme"]>;

/** The inputs that feed the chart options. */
interface OptionInputs {
  options?: Partial<GanttUserOptions>;
  tasks: TaskInput[];
  width?: string | number;
  height?: string | number;
  pixelsPerDay?: number;
  theme?: ThemeInput;
}

const OPTION_INPUTS: ReadonlyArray<keyof OptionInputs> = [
  "options",
  "tasks",
  "width",
  "height",
  "pixelsPerDay",
  "theme",
];

/**
 * Merges the `options` input with the shortcut inputs. A key set in `options`
 * wins over the shortcut input for it. Used both at init and to work out what
 * an input change means, so the precedence is the same in both places.
 */
function resolveOptions(inputs: OptionInputs): GanttUserOptions {
  const { options } = inputs;
  return {
    ...options,
    series: options?.series || inputs.tasks,
    width: options?.width || inputs.width,
    height: options?.height || inputs.height,
    pixelsPerDay: options?.pixelsPerDay ?? inputs.pixelsPerDay,
    theme: options?.theme || inputs.theme,
  };
}

/**
 * The keys whose value differs (by reference) between two resolved option
 * objects. A key that disappeared is included as `undefined`, which `update()`
 * reads as "reset to the default".
 */
function diffOptions(
  previous: GanttUserOptions,
  next: GanttUserOptions,
): Partial<GanttUserOptions> {
  const before = previous as unknown as Record<string, unknown>;
  const after = next as unknown as Record<string, unknown>;
  const delta: Record<string, unknown> = {};
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (before[key] !== after[key]) {
      delta[key] = after[key];
    }
  }
  return delta as Partial<GanttUserOptions>;
}

/**
 * The colour options a theme owns. When `update()` switches the theme
 * (apexgantt 3.20.0 and later), each of these that the same call does not
 * pass goes back to the new theme's default. A copy of the core's theme
 * defaults table, which apexgantt does not export: the spec "resends exactly
 * the colours the core resets on a theme switch" fails when the two differ.
 */
const THEME_COLOR_KEYS = [
  "annotationBgColor",
  "annotationBorderColor",
  "arrowColor",
  "backgroundColor",
  "barBackgroundColor",
  "barTextColor",
  "borderColor",
  "cellBorderColor",
  "criticalArrowColor",
  "criticalBarColor",
  "crosshairColor",
  "fontColor",
  "headerBackground",
  "milestoneColor",
  "rowBackgroundColors",
  "summaryBarColor",
  "tooltipBGColor",
  "tooltipBorderColor",
] as const satisfies ReadonlyArray<keyof GanttUserOptions>;

/**
 * When `delta` switches the theme, adds the current value of every theme
 * colour set in `options`, so a custom colour survives a light/dark toggle
 * instead of going back to the theme default. A colour already in `delta`
 * (changed or removed by the same change) is left as it is.
 */
function withThemeColors(
  delta: Partial<GanttUserOptions>,
  next: GanttUserOptions,
): Partial<GanttUserOptions> {
  if (!("theme" in delta)) {
    return delta;
  }
  const result = { ...delta } as Record<string, unknown>;
  const current = next as unknown as Record<string, unknown>;
  for (const key of THEME_COLOR_KEYS) {
    if (!(key in result) && current[key] !== undefined) {
      result[key] = current[key];
    }
  }
  return result as Partial<GanttUserOptions>;
}

@Component({
  selector: "ngx-apexgantt",
  standalone: true,
  template: "<div #ganttContainer class='ngx-apexgantt-container'></div>",
  host: { "[class]": "className" },
  styles: [
    `
      :host {
        display: block;
        width: 100%;
        height: 100%;
      }
      .ngx-apexgantt-container {
        width: 100%;
        height: 100%;
      }
    `,
  ],
})
export class NgxApexGanttComponent
  implements OnChanges, AfterViewInit, OnDestroy
{
  @ViewChild("ganttContainer", { static: true }) ganttContainer!: ElementRef;

  // inputs
  //
  // Inputs compare by reference. After the chart renders, a changed input is
  // sent to `update()` as only the keys that changed, so replace an array or
  // object to update it: mutating it in place is not seen.

  /** Tasks to render. Shortcut for `options.series`; `options.series` wins when both are set. */
  @Input() tasks: TaskInput[] = [];
  /**
   * Any ApexGantt options. Keys set here win over the shortcut inputs
   * (`tasks`, `width`, `height`, `pixelsPerDay`, `theme`). After the first
   * render only the keys whose value changed are sent to `update()`; a key
   * removed from the object resets to its default.
   */
  @Input() options?: Partial<GanttUserOptions>;
  /** Chart width. Shortcut for `options.width`. */
  @Input() width?: string | number;
  /** Chart height. Shortcut for `options.height`. */
  @Input() height?: string | number;
  /**
   * Continuous zoom level, in pixels-per-day. The header tier
   * (year/quarter/month/week/day/hour/minute) is auto-picked from this value.
   * Reference points: `0.5` year, `1.6` quarter, `4.9` month,
   * `25.7` week, `80` day. Shortcut for `options.pixelsPerDay`.
   */
  @Input() pixelsPerDay?: number;
  /**
   * Colour theme: `'light'`, `'dark'`, or the name of a theme registered on
   * the family registry (apexgantt 3.21.0 and later). Leave it out and the
   * chart is light, or follows the dark variant of a design system loaded on
   * the page (the `apexgantt/ignite-ui` add-on). Shortcut for `options.theme`.
   */
  @Input() theme?: ThemeInput;
  /** CSS class(es) added to the `<ngx-apexgantt>` host element. */
  @Input() className?: string;

  // outputs: one per core event, each emitting the event's `detail`

  /** A task update was submitted. */
  @Output() taskUpdate = new EventEmitter<TaskUpdateEventDetail>();
  /** The task form failed validation. */
  @Output() taskValidationError =
    new EventEmitter<TaskValidationErrorEventDetail>();
  /** A task update completed. */
  @Output() taskUpdateSuccess =
    new EventEmitter<TaskUpdateSuccessEventDetail>();
  /** A task update failed. */
  @Output() taskUpdateError = new EventEmitter<TaskUpdateErrorEventDetail>();
  /** A task was added with `addTask()`. */
  @Output() taskAdded = new EventEmitter<TaskAddedEventDetail>();
  /** A task was removed with `deleteTask()`. */
  @Output() taskDeleted = new EventEmitter<TaskDeletedEventDetail>();
  /** A task was re-parented with `moveTask()`. */
  @Output() taskMoved = new EventEmitter<TaskMovedEventDetail>();
  /** A dependency was created. */
  @Output() dependencyAdded = new EventEmitter<DependencyChangeEventDetail>();
  /** A dependency was removed. */
  @Output() dependencyRemoved =
    new EventEmitter<DependencyChangeEventDetail>();
  /** A task bar was dragged to a new position. */
  @Output() taskDragged = new EventEmitter<TaskDraggedEventDetail>();
  /** A task bar was resized. */
  @Output() taskResized = new EventEmitter<TaskResizedEventDetail>();
  /** A task's progress handle was dragged. */
  @Output() taskProgressChanged =
    new EventEmitter<TaskProgressChangedEventDetail>();
  /** The set of selected tasks changed. */
  @Output() selectionChange = new EventEmitter<SelectionChangeEventDetail>();
  /** A dependency arrow was redrawn because a linked task moved. */
  @Output() dependencyArrowUpdate =
    new EventEmitter<DependencyArrowUpdateDetail>();
  /** The undo/redo history changed. */
  @Output() historyChange = new EventEmitter<HistoryChangeEventDetail>();
  /** The active sort changed. */
  @Output() sortChange = new EventEmitter<SortChangeEventDetail>();
  /** The active filter changed. */
  @Output() filterChange = new EventEmitter<FilterChangeEventDetail>();
  /** The active grouping changed. */
  @Output() groupChange = new EventEmitter<GroupChangeEventDetail>();
  /** A task-list column was resized. */
  @Output() columnResize = new EventEmitter<ColumnResizeEventDetail>();
  /** Task-list columns were reordered. */
  @Output() columnReorder = new EventEmitter<ColumnReorderEventDetail>();

  private ganttInstance: ApexGantt | null = null;
  private readonly removeListeners: Array<() => void> = [];

  /**
   * False during server rendering. The chart draws into the DOM, so on the
   * server the component renders its empty container and stops there: no
   * chart, no listeners, nothing to destroy. The browser creates the chart
   * when it renders (or hydrates) the component.
   */
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  constructor(
    private readonly ngZone: NgZone,
    private readonly cdr: ChangeDetectorRef,
  ) {}

  ngOnChanges(changes: SimpleChanges): void {
    // Before the first render there is nothing to update: ngAfterViewInit
    // builds the chart from the inputs as they are then. On the server there
    // is never a chart, so this always returns here.
    const instance = this.ganttInstance;
    if (!instance) {
      return;
    }

    const next = this.optionInputs();
    const previous: { [K in keyof OptionInputs]?: unknown } = { ...next };
    for (const key of OPTION_INPUTS) {
      if (changes[key]) {
        previous[key] = changes[key].previousValue;
      }
    }

    const resolved = resolveOptions(next);
    const delta = withThemeColors(
      diffOptions(resolveOptions(previous as OptionInputs), resolved),
      resolved,
    );
    if (Object.keys(delta).length > 0) {
      this.ngZone.runOutsideAngular(() =>
        instance.update(delta as GanttUserOptions),
      );
    }
  }

  ngAfterViewInit(): void {
    this.initializeGantt();
  }

  ngOnDestroy(): void {
    this.destroyGantt();
  }

  private optionInputs(): OptionInputs {
    return {
      options: this.options,
      tasks: this.tasks,
      width: this.width,
      height: this.height,
      pixelsPerDay: this.pixelsPerDay,
      theme: this.theme,
    };
  }

  private initializeGantt(): void {
    // Creating the chart and wiring its listeners both touch the DOM.
    if (!this.isBrowser) {
      return;
    }
    const container: HTMLElement = this.ganttContainer.nativeElement;

    this.ngZone.runOutsideAngular(() => {
      const instance = new ApexGantt(
        container,
        resolveOptions(this.optionInputs()),
      );
      this.ganttInstance = instance;

      // Listen before the first render so events it fires are not missed.
      this.addEventListeners(container, instance);
      instance.render();
    });
  }

  /**
   * Bridges every core event to its Output. Runs outside the Angular zone and
   * re-enters it only for an Output that has a subscriber, so events nobody
   * listens to (some fire on every pointer move of a drag) cost no change
   * detection.
   */
  private addEventListeners(container: HTMLElement, instance: ApexGantt): void {
    // Compile-time check that every core event has an Output of the same name.
    const outputs: {
      readonly [K in GanttEventName]: EventEmitter<GanttEventDetail<K>>;
    } = this;

    // The core dispatches its `root` events on the shadow root when the chart
    // is inside one, otherwise on the document.
    const rootNode = container.getRootNode();
    const root: EventTarget =
      typeof ShadowRoot !== "undefined" && rootNode instanceof ShadowRoot
        ? rootNode
        : container.ownerDocument;

    for (const name of Object.keys(GANTT_EVENTS) as GanttEventName[]) {
      const scope = GANTT_EVENTS[name];
      const emitter: Pick<EventEmitter<unknown>, "emit" | "observed"> =
        outputs[name];
      const target = scope === "chart" ? container : root;

      const listener = (event: Event): void => {
        const detail = (event as CustomEvent<unknown>).detail;
        if (scope === "chart") {
          // Angular registers a native DOM listener on the host element for
          // every event binding, Outputs included. Left to bubble, the core
          // event would reach `(taskUpdate)="..."` a second time as the raw
          // CustomEvent. Stopping it here leaves the Output as the only path.
          event.stopPropagation();
        } else if (
          (detail as DependencyArrowUpdateDetail | undefined)
            ?.chartInstanceId !== instance.getInstanceId()
        ) {
          // Another chart on the same page.
          return;
        }

        // `observed` is undefined on RxJS 6, where every event is emitted.
        if (emitter.observed === false) {
          return;
        }
        this.ngZone.run(() => {
          emitter.emit(detail);
          this.cdr.markForCheck();
        });
      };

      target.addEventListener(name, listener);
      this.removeListeners.push(() =>
        target.removeEventListener(name, listener),
      );
    }
  }

  // public methods

  /**
   * The underlying ApexGantt instance, for any core method the wrapper does
   * not mirror. `null` before the chart renders and after `destroy()`.
   */
  public getInstance(): ApexGantt | null {
    return this.ganttInstance;
  }

  /**
   * Updates the chart with only the options passed; the rest keep their
   * current values. Passing `series` replaces the task data.
   */
  public update(options: Partial<GanttUserOptions>): void {
    const instance = this.ganttInstance;
    if (instance) {
      this.ngZone.runOutsideAngular(() =>
        instance.update(options as GanttUserOptions),
      );
    }
  }

  /**
   * Updates one task in place. `options.silent` (apexgantt 3.20.0 and later)
   * suppresses the `taskUpdate` and `taskUpdateSuccess` events, for applying
   * server echoes or rollbacks without re-triggering a save.
   */
  public updateTask(
    taskId: string,
    taskData: Partial<TaskInput>,
    options?: { silent?: boolean },
  ): void {
    const instance = this.ganttInstance;
    if (!instance) {
      return;
    }
    // Typed against the 3.20 signature so `options` passes through; an older
    // core ignores the extra argument.
    const updateTask: (
      id: string,
      updates: Partial<Task>,
      updateOptions?: { silent?: boolean },
    ) => void = instance.updateTask.bind(instance);
    this.ngZone.runOutsideAngular(() =>
      updateTask(taskId, taskData as Partial<Task>, options),
    );
  }

  public zoomIn(): void {
    const instance = this.ganttInstance;
    if (instance) {
      this.ngZone.runOutsideAngular(() => instance.zoomIn());
    }
  }

  public zoomOut(): void {
    const instance = this.ganttInstance;
    if (instance) {
      this.ngZone.runOutsideAngular(() => instance.zoomOut());
    }
  }

  /** Destroys the chart and removes its event listeners. Safe to call twice. */
  public destroy(): void {
    this.destroyGantt();
  }

  private destroyGantt(): void {
    if (!this.isBrowser) {
      return;
    }
    for (const remove of this.removeListeners.splice(0)) {
      remove();
    }
    if (this.ganttInstance) {
      this.ganttInstance.destroy();
      this.ganttInstance = null;
    }
  }
}
