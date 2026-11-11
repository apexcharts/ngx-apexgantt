import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  EventEmitter,
  NgZone,
  PLATFORM_ID,
  ViewChild,
} from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  APEXGANTT_LICENSE_KEY,
  ApexGantt,
  GanttEvents,
  GanttUserOptions,
  NgxApexGanttComponent,
  TaskInput,
  ThemeMode,
  provideApexGanttLicense,
} from 'ngx-apexgantt';

const TASKS: TaskInput[] = [
  { id: 't1', name: 'One', startTime: '01-01-2024', endTime: '01-05-2024' },
  { id: 't2', name: 'Two', startTime: '01-06-2024', endTime: '01-09-2024' },
];

/** Event names the core dispatches on the chart element, bubbling. */
const BUBBLING_EVENTS = Object.values(GanttEvents).filter(
  (name) => name !== GanttEvents.DEPENDENCY_ARROW_UPDATE,
);

/**
 * Runs change detection on a test host after the test set its plain fields.
 * The hosts are OnPush in every supported major: Angular 22 made it the
 * default, and the eager strategy has no name valid in both 18 (`Default`)
 * and 22 (`Eager`, with `Default` deprecated). A plain field set does not mark
 * an OnPush view, so the host's own view is marked before the check.
 */
function detect(fixture: ComponentFixture<unknown>): void {
  fixture.componentRef.injector.get(ChangeDetectorRef).markForCheck();
  fixture.detectChanges();
}

@Component({
  standalone: true,
  imports: [NgxApexGanttComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="ancestor"
      style="width: 900px; height: 400px"
      (taskDragged)="ancestorCalls.push($event)"
      (selectionChange)="ancestorCalls.push($event)"
    >
      <ngx-apexgantt
        class="static-class"
        [tasks]="tasks"
        [options]="options"
        [width]="width"
        [height]="height"
        [pixelsPerDay]="pixelsPerDay"
        [theme]="theme"
        [className]="className"
        (taskUpdate)="record('taskUpdate', $event)"
        (taskValidationError)="record('taskValidationError', $event)"
        (taskUpdateSuccess)="record('taskUpdateSuccess', $event)"
        (taskUpdateError)="record('taskUpdateError', $event)"
        (taskAdded)="record('taskAdded', $event)"
        (taskDeleted)="record('taskDeleted', $event)"
        (taskMoved)="record('taskMoved', $event)"
        (dependencyAdded)="record('dependencyAdded', $event)"
        (dependencyRemoved)="record('dependencyRemoved', $event)"
        (taskDragged)="record('taskDragged', $event)"
        (taskResized)="record('taskResized', $event)"
        (taskProgressChanged)="record('taskProgressChanged', $event)"
        (selectionChange)="record('selectionChange', $event)"
        (dependencyArrowUpdate)="record('dependencyArrowUpdate', $event)"
        (historyChange)="record('historyChange', $event)"
        (sortChange)="record('sortChange', $event)"
        (filterChange)="record('filterChange', $event)"
        (groupChange)="record('groupChange', $event)"
        (columnResize)="record('columnResize', $event)"
        (columnReorder)="record('columnReorder', $event)"
      ></ngx-apexgantt>
    </div>
  `,
})
class HostComponent {
  @ViewChild(NgxApexGanttComponent) gantt!: NgxApexGanttComponent;
  tasks: TaskInput[] = TASKS;
  options?: Partial<GanttUserOptions> = { enableSelection: true };
  width?: string | number;
  height?: string | number = '300px';
  pixelsPerDay?: number = 25.7;
  theme?: ThemeMode = 'light';
  className?: string;

  calls: Array<{ name: string; payload: unknown }> = [];
  ancestorCalls: unknown[] = [];

  record(name: string, payload: unknown): void {
    this.calls.push({ name, payload });
  }
}

/** Bare component with no bindings, for the lifecycle tests. */
@Component({
  standalone: true,
  imports: [NgxApexGanttComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<ngx-apexgantt [tasks]="tasks"></ngx-apexgantt>`,
})
class BareHostComponent {
  @ViewChild(NgxApexGanttComponent) gantt!: NgxApexGanttComponent;
  tasks = TASKS;
}

function containerOf(fixture: ComponentFixture<unknown>): HTMLElement {
  return fixture.nativeElement.querySelector('.ngx-apexgantt-container');
}

function dispatchLikeCore(target: EventTarget, name: string, detail: unknown): void {
  target.dispatchEvent(
    new CustomEvent(name, { detail, bubbles: true, composed: true, cancelable: false }),
  );
}

describe('NgxApexGanttComponent', () => {
  let fixture: ComponentFixture<HostComponent>;
  let host: HostComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [HostComponent] }).compileComponents();
    fixture = TestBed.createComponent(HostComponent);
    host = fixture.componentInstance;
    detect(fixture);
  });

  afterEach(() => fixture.destroy());

  describe('Outputs', () => {
    it('has an Output for every core event', () => {
      const component = host.gantt as unknown as Record<string, unknown>;
      expect(Object.values(GanttEvents).length).toBe(20);
      for (const name of Object.values(GanttEvents)) {
        expect(component[name]).withContext(name).toEqual(jasmine.any(EventEmitter));
      }
    });

    it('reaches a bound handler once, with the detail, for every bubbling core event', () => {
      const container = containerOf(fixture);
      for (const name of BUBBLING_EVENTS) {
        host.calls = [];
        const detail = { probe: name };
        dispatchLikeCore(container, name, detail);
        expect(host.calls.length).withContext(name).toBe(1);
        expect(host.calls[0].payload).withContext(name).toBe(detail);
      }
    });

    it('fires once for a real core dispatch (selection)', () => {
      host.calls = [];
      host.gantt.getInstance()!.setSelectedTasks(['t1']);
      const selection = host.calls.filter((c) => c.name === 'selectionChange');
      expect(selection.length).toBe(1);
      expect(selection[0].payload).not.toEqual(jasmine.any(Event));
      expect((selection[0].payload as { selectedIds: string[] }).selectedIds).toEqual(['t1']);
    });

    it('fires once for a real core dispatch (sort)', () => {
      host.calls = [];
      host.gantt.getInstance()!.sort({ key: 'name', direction: 'desc' });
      const sorts = host.calls.filter((c) => c.name === 'sortChange');
      expect(sorts.length).toBe(1);
      expect(sorts[0].payload).not.toEqual(jasmine.any(Event));
    });

    it('stops the core event at the chart, so listeners above the component do not get it', () => {
      const documentListener = jasmine.createSpy('document listener');
      document.addEventListener(GanttEvents.TASK_DRAGGED, documentListener);
      try {
        dispatchLikeCore(containerOf(fixture), GanttEvents.TASK_DRAGGED, { taskId: 't1' });
        host.gantt.getInstance()!.setSelectedTasks(['t2']);
      } finally {
        document.removeEventListener(GanttEvents.TASK_DRAGGED, documentListener);
      }
      expect(host.ancestorCalls).toEqual([]);
      expect(documentListener).not.toHaveBeenCalled();
    });

    it('emits dependencyArrowUpdate from the document only for its own chart', () => {
      const instanceId = host.gantt.getInstance()!.getInstanceId();
      const own = { fromId: 't1', toId: 't2', type: 'FS', chartInstanceId: instanceId };
      const other = { ...own, chartInstanceId: 'another-chart' };

      host.calls = [];
      document.dispatchEvent(new CustomEvent('dependencyArrowUpdate', { detail: other }));
      document.dispatchEvent(new CustomEvent('dependencyArrowUpdate', { detail: own }));

      const arrows = host.calls.filter((c) => c.name === 'dependencyArrowUpdate');
      expect(arrows.length).toBe(1);
      expect(arrows[0].payload).toBe(own);
    });

    it('does not emit, or enter the Angular zone, for an Output nobody subscribes to', () => {
      const bare = TestBed.createComponent(BareHostComponent);
      detect(bare);
      const component = bare.componentInstance.gantt;
      const emit = spyOn(component.historyChange, 'emit');
      const zone = TestBed.inject(NgZone);
      const run = spyOn(zone, 'run').and.callThrough();

      dispatchLikeCore(containerOf(bare), GanttEvents.HISTORY_CHANGE, { kind: 'record' });

      expect(emit).not.toHaveBeenCalled();
      expect(run).not.toHaveBeenCalled();
      bare.destroy();
    });

    it('emits to a programmatic subscriber', () => {
      const bare = TestBed.createComponent(BareHostComponent);
      detect(bare);
      const received: unknown[] = [];
      const sub = bare.componentInstance.gantt.historyChange.subscribe((d) => received.push(d));
      const detail = { kind: 'record' };

      dispatchLikeCore(containerOf(bare), GanttEvents.HISTORY_CHANGE, detail);

      expect(received).toEqual([detail]);
      sub.unsubscribe();
      bare.destroy();
    });

    it('removes its listeners on destroy()', () => {
      const bare = TestBed.createComponent(BareHostComponent);
      detect(bare);
      const gantt = bare.componentInstance.gantt;
      const instanceId = gantt.getInstance()!.getInstanceId();
      const received: unknown[] = [];
      const subs = [
        gantt.taskDragged.subscribe((d) => received.push(d)),
        gantt.dependencyArrowUpdate.subscribe((d) => received.push(d)),
      ];

      gantt.destroy();
      gantt.destroy(); // safe to call twice
      dispatchLikeCore(containerOf(bare), GanttEvents.TASK_DRAGGED, { taskId: 't1' });
      document.dispatchEvent(
        new CustomEvent('dependencyArrowUpdate', { detail: { chartInstanceId: instanceId } }),
      );

      expect(received).toEqual([]);
      subs.forEach((s) => s.unsubscribe());
      bare.destroy();
    });
  });

  describe('getInstance()', () => {
    it('is null before the first render and after destroy()', () => {
      const own = TestBed.createComponent(NgxApexGanttComponent);
      own.componentRef.setInput('tasks', TASKS);
      expect(own.componentInstance.getInstance()).toBeNull();

      detect(own);
      expect(own.componentInstance.getInstance()).toEqual(jasmine.any(ApexGantt));

      own.componentInstance.destroy();
      expect(own.componentInstance.getInstance()).toBeNull();
      own.destroy();
    });
  });

  describe('inputs', () => {
    let update: jasmine.Spy;

    beforeEach(() => {
      update = spyOn(host.gantt.getInstance()!, 'update').and.callThrough();
    });

    it('sends only a changed shortcut input to update()', () => {
      host.theme = 'dark';
      detect(fixture);
      expect(update).toHaveBeenCalledOnceWith({ theme: 'dark' });
    });

    it('resends a custom theme colour from options with a theme toggle, so it survives', () => {
      host.options = { enableSelection: true, barBackgroundColor: '#c00000' };
      detect(fixture);
      update.calls.reset();

      host.theme = 'dark';
      detect(fixture);
      expect(update).toHaveBeenCalledOnceWith({ theme: 'dark', barBackgroundColor: '#c00000' });

      host.theme = 'light';
      detect(fixture);
      expect(update.calls.mostRecent().args[0]).toEqual({
        theme: 'light',
        barBackgroundColor: '#c00000',
      });
    });

    it('resends every theme colour set in options when options.theme changes', () => {
      const rowBackgroundColors = ['#ffffff', '#f4f4f4'];
      host.options = {
        enableSelection: true,
        theme: 'light',
        barBackgroundColor: '#c00000',
        rowBackgroundColors,
        rowHeight: 40,
      };
      detect(fixture);
      update.calls.reset();

      host.options = { ...host.options, theme: 'dark' };
      detect(fixture);
      expect(update).toHaveBeenCalledOnceWith({
        theme: 'dark',
        barBackgroundColor: '#c00000',
        rowBackgroundColors,
      });
    });

    it('sends a theme colour changed or removed with the theme as it now is', () => {
      host.options = { enableSelection: true, barBackgroundColor: '#c00000', arrowColor: '#333333' };
      detect(fixture);
      update.calls.reset();

      host.options = { enableSelection: true, barBackgroundColor: '#00a000' };
      host.theme = 'dark';
      detect(fixture);
      const delta = update.calls.mostRecent().args[0];
      expect(Object.keys(delta).sort()).toEqual(['arrowColor', 'barBackgroundColor', 'theme']);
      expect(delta.theme).toBe('dark');
      expect(delta.barBackgroundColor).toBe('#00a000');
      expect(delta.arrowColor).toBeUndefined();
    });

    it('does not resend theme colours when the theme stays the same', () => {
      host.options = { enableSelection: true, barBackgroundColor: '#c00000' };
      detect(fixture);
      update.calls.reset();

      host.pixelsPerDay = 80;
      detect(fixture);
      expect(update).toHaveBeenCalledOnceWith({ pixelsPerDay: 80 });
    });

    // The component keeps its own list of the colours a theme owns
    // (THEME_COLOR_KEYS), because the core's table of them is internal. This
    // checks that list against what the installed core actually resets on a
    // theme switch, so a theme colour added to the core fails here instead of
    // quietly going back to its default on every light/dark toggle.
    it('resends exactly the colours the core resets on a theme switch', () => {
      const instance = host.gantt.getInstance()!;
      const live = () => (instance as unknown as { options: Record<string, unknown> }).options;
      const isColour = (value: unknown) => typeof value === 'string' && /^(#|rgb|hsl)/i.test(value);

      // Every top-level option whose default is a colour or a list of colours,
      // each set to a value no theme uses. The values are light, because the
      // core reads the current mode from backgroundColor.
      const custom: Record<string, unknown> = {};
      Object.entries(live()).forEach(([key, value], index) => {
        const sentinel = `#fff${(index + 1).toString(16).padStart(3, '0')}`;
        if (isColour(value)) custom[key] = sentinel;
        else if (Array.isArray(value) && value.length > 0 && value.every(isColour)) custom[key] = [sentinel];
      });
      expect(Object.keys(custom).length).toBeGreaterThan(0);

      host.options = { enableSelection: true, ...custom } as Partial<GanttUserOptions>;
      detect(fixture);
      update.and.stub();
      update.calls.reset();

      // What the component resends with a theme toggle.
      host.theme = 'dark';
      detect(fixture);
      const resent = Object.keys(update.calls.mostRecent().args[0]).filter((key) => key !== 'theme');

      // What the core resets when a theme switch arrives with no colours.
      update.and.callThrough();
      instance.update({ theme: 'dark' });
      const reset = Object.keys(custom).filter(
        (key) => JSON.stringify(live()[key]) !== JSON.stringify(custom[key]),
      );

      expect(reset.length).toBeGreaterThan(0);
      expect(resent.sort()).toEqual(reset.sort());
    });

    it('sends a new tasks array as series', () => {
      const next = [...TASKS, { id: 't3', name: 'Three', startTime: '01-10-2024', endTime: '01-12-2024' }];
      host.tasks = next;
      detect(fixture);
      expect(update).toHaveBeenCalledOnceWith({ series: next });
    });

    it('does not see an array mutated in place', () => {
      host.tasks = [...TASKS];
      detect(fixture);
      update.calls.reset();

      host.tasks.push({ id: 't3', name: 'Three', startTime: '01-10-2024', endTime: '01-12-2024' });
      detect(fixture);
      expect(update).not.toHaveBeenCalled();
    });

    it('sends only the options keys that changed', () => {
      host.options = { ...host.options, enableTaskDrag: false };
      detect(fixture);
      expect(update).toHaveBeenCalledOnceWith({ enableTaskDrag: false });
    });

    it('does not resend series when a new options object carries the same series', () => {
      const series = [...TASKS];
      host.options = { enableSelection: true, series };
      detect(fixture);
      update.calls.reset();

      host.options = { enableSelection: true, series, rowHeight: 40 };
      detect(fixture);
      expect(update).toHaveBeenCalledOnceWith({ rowHeight: 40 });
    });

    it('sends a key removed from options as undefined, which resets it', () => {
      host.options = { enableSelection: true, rowHeight: 40 };
      detect(fixture);
      update.calls.reset();

      host.options = { enableSelection: true };
      detect(fixture);
      const delta = update.calls.mostRecent().args[0];
      expect(Object.keys(delta)).toEqual(['rowHeight']);
      expect(delta.rowHeight).toBeUndefined();
    });

    it('falls back to the shortcut input when options drops the key', () => {
      host.options = { enableSelection: true, theme: 'dark' };
      detect(fixture);
      update.calls.reset();

      host.options = { enableSelection: true };
      detect(fixture);
      expect(update).toHaveBeenCalledOnceWith({ theme: 'light' });
    });

    it('lets options win over a shortcut input', () => {
      host.options = { enableSelection: true, theme: 'dark' };
      detect(fixture);
      update.calls.reset();

      host.theme = 'light';
      detect(fixture);
      host.theme = 'dark';
      detect(fixture);
      expect(update).not.toHaveBeenCalled();
    });

    it('ignores tasks while options.series is set', () => {
      host.options = { enableSelection: true, series: TASKS };
      detect(fixture);
      update.calls.reset();

      host.tasks = [TASKS[0]];
      detect(fixture);
      expect(update).not.toHaveBeenCalled();
    });

    it('does not call update() for className', () => {
      host.className = 'tall';
      detect(fixture);
      expect(update).not.toHaveBeenCalled();
    });

    it('calls update() outside the Angular zone', () => {
      let inZone: boolean | undefined;
      update.and.callFake(() => {
        inZone = NgZone.isInAngularZone();
      });
      fixture.ngZone!.run(() => {
        host.pixelsPerDay = 80;
        detect(fixture);
      });
      expect(update).toHaveBeenCalledOnceWith({ pixelsPerDay: 80 });
      expect(inZone).toBeFalse();
    });
  });

  describe('init', () => {
    it('does not call update() for the first set of inputs', () => {
      const update = spyOn(ApexGantt.prototype, 'update').and.callThrough();
      const fresh = TestBed.createComponent(HostComponent);
      fresh.componentInstance.theme = 'dark';
      detect(fresh);
      expect(update).not.toHaveBeenCalled();
      fresh.destroy();
    });

    it('lets options win over shortcut inputs at init', () => {
      const fresh = TestBed.createComponent(HostComponent);
      fresh.componentInstance.options = { height: '250px', theme: 'dark' };
      fresh.componentInstance.height = '500px';
      fresh.componentInstance.theme = 'light';
      detect(fresh);
      const options = (fresh.componentInstance.gantt.getInstance() as unknown as {
        options: GanttUserOptions;
      }).options;
      expect(options.height).toBe('250px');
      expect(options.theme).toBe('dark');
      fresh.destroy();
    });

    // An unset theme must reach the core unset, or a design system's dark
    // variant (the apexgantt/ignite-ui add-on) could never win over it.
    it('leaves theme unset when neither the input nor options set it', () => {
      const bare = TestBed.createComponent(BareHostComponent);
      detect(bare);
      const gantt = bare.componentInstance.gantt;
      const options = (gantt.getInstance() as unknown as { options: GanttUserOptions }).options;
      expect(gantt.theme).toBeUndefined();
      expect(options.theme).toBeUndefined();
      bare.destroy();
    });

    it('passes a registered theme name through', () => {
      const fresh = TestBed.createComponent(HostComponent);
      (fresh.componentInstance as { theme?: string }).theme = 'dusk';
      detect(fresh);
      const options = (fresh.componentInstance.gantt.getInstance() as unknown as {
        options: { theme?: string };
      }).options;
      expect(options.theme).toBe('dusk');
      fresh.destroy();
    });

    it('sends no theme for an unrelated input change while theme is unset', () => {
      const fresh = TestBed.createComponent(HostComponent);
      fresh.componentInstance.theme = undefined;
      detect(fresh);
      const update = spyOn(fresh.componentInstance.gantt.getInstance()!, 'update').and.callThrough();
      fresh.componentInstance.width = '800px';
      detect(fresh);
      expect(update).toHaveBeenCalledOnceWith({ width: '800px' });
      fresh.destroy();
    });
  });

  describe('className', () => {
    it('applies to the host element and keeps its static classes', () => {
      const element: HTMLElement = fixture.nativeElement.querySelector('ngx-apexgantt');
      host.className = 'tall striped';
      detect(fixture);
      expect(element.classList).toContain('tall');
      expect(element.classList).toContain('striped');
      expect(element.classList).toContain('static-class');

      host.className = 'short';
      detect(fixture);
      expect(element.classList).not.toContain('tall');
      expect(element.classList).toContain('short');
      expect(element.classList).toContain('static-class');
    });
  });

  describe('methods', () => {
    it('update() passes a partial through outside the Angular zone', () => {
      let inZone: boolean | undefined;
      const update: jasmine.Spy = spyOn(host.gantt.getInstance()!, 'update').and.callFake(() => {
        inZone = NgZone.isInAngularZone();
      });
      fixture.ngZone!.run(() => host.gantt.update({ rowHeight: 36 }));
      expect(update).toHaveBeenCalledOnceWith({ rowHeight: 36 });
      expect(inZone).toBeFalse();
    });

    it('updateTask() passes the silent option through', () => {
      const updateTask: jasmine.Spy = spyOn(host.gantt.getInstance()!, 'updateTask');
      host.gantt.updateTask('t1', { progress: 50 }, { silent: true });
      expect(updateTask).toHaveBeenCalledOnceWith('t1', { progress: 50 }, { silent: true });
    });

    it('zoomIn() and zoomOut() reach the instance', () => {
      const instance = host.gantt.getInstance()!;
      const zoomIn = spyOn(instance, 'zoomIn');
      const zoomOut = spyOn(instance, 'zoomOut');
      host.gantt.zoomIn();
      host.gantt.zoomOut();
      expect(zoomIn).toHaveBeenCalledTimes(1);
      expect(zoomOut).toHaveBeenCalledTimes(1);
    });

    it('methods are no-ops after destroy()', () => {
      host.gantt.destroy();
      expect(() => {
        host.gantt.update({ rowHeight: 36 });
        host.gantt.updateTask('t1', { progress: 50 });
        host.gantt.zoomIn();
        host.gantt.zoomOut();
      }).not.toThrow();
    });
  });
});

describe('NgxApexGanttComponent platform guard', () => {
  const CORE_EVENTS: string[] = Object.values(GanttEvents);

  let fixture: ComponentFixture<HostComponent>;
  let host: HostComponent;
  let container: HTMLElement;
  let added: jasmine.Spy;
  let removed: jasmine.Spy;
  let core: Record<'render' | 'update' | 'updateTask' | 'zoomIn' | 'zoomOut' | 'destroy', jasmine.Spy>;

  async function create(platformId: 'browser' | 'server'): Promise<void> {
    core = {
      render: spyOn(ApexGantt.prototype, 'render').and.callThrough(),
      update: spyOn(ApexGantt.prototype, 'update').and.callThrough(),
      updateTask: spyOn(ApexGantt.prototype, 'updateTask').and.callThrough(),
      zoomIn: spyOn(ApexGantt.prototype, 'zoomIn').and.callThrough(),
      zoomOut: spyOn(ApexGantt.prototype, 'zoomOut').and.callThrough(),
      destroy: spyOn(ApexGantt.prototype, 'destroy').and.callThrough(),
    };
    added = spyOn(EventTarget.prototype, 'addEventListener').and.callThrough();
    removed = spyOn(EventTarget.prototype, 'removeEventListener').and.callThrough();

    await TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: [{ provide: PLATFORM_ID, useValue: platformId }],
    }).compileComponents();
    fixture = TestBed.createComponent(HostComponent);
    host = fixture.componentInstance;
    detect(fixture);
    container = containerOf(fixture);
  }

  /**
   * The core event names that got a listener on the chart element or the
   * document, the two places the component wires them. Angular's own
   * listeners for the template's event bindings sit on other elements and are
   * not counted. The core also listens to a few of its own events there, so
   * in the browser this holds more than the component's 20.
   */
  function coreListeners(spy: jasmine.Spy): string[] {
    return spy.calls
      .all()
      .filter(
        (call) =>
          (call.object === container || call.object === document) &&
          CORE_EVENTS.includes(call.args[0]),
      )
      .map((call) => call.args[0] as string);
  }

  afterEach(() => fixture.destroy());

  it('wires and unwires every core event in the browser (control for the server specs)', async () => {
    await create('browser');
    expect(host.gantt.getInstance()).toEqual(jasmine.any(ApexGantt));
    expect(core.render).toHaveBeenCalledTimes(1);
    expect(coreListeners(added)).toEqual(jasmine.arrayContaining(CORE_EVENTS));

    fixture.destroy();
    expect(core.destroy).toHaveBeenCalledTimes(1);
    expect(coreListeners(removed)).toEqual(jasmine.arrayContaining(CORE_EVENTS));
  });

  describe('on the server', () => {
    beforeEach(() => create('server'));

    it('renders the empty container and creates no chart', () => {
      expect(container).not.toBeNull();
      expect(container.childNodes.length).toBe(0);
      expect(host.gantt.getInstance()).toBeNull();
      expect(core.render).not.toHaveBeenCalled();
    });

    it('adds no event listener for any core event', () => {
      expect(coreListeners(added)).toEqual([]);
    });

    it('sends no input change to the chart', () => {
      host.theme = 'dark';
      host.tasks = [TASKS[0]];
      host.options = { enableSelection: false };
      detect(fixture);
      expect(core.update).not.toHaveBeenCalled();
      expect(host.gantt.getInstance()).toBeNull();
    });

    it('makes the public methods no-ops', () => {
      host.gantt.update({ rowHeight: 36 });
      host.gantt.updateTask('t1', { progress: 50 }, { silent: true });
      host.gantt.zoomIn();
      host.gantt.zoomOut();
      host.gantt.destroy();
      for (const [name, spy] of Object.entries(core)) {
        expect(spy).withContext(name).not.toHaveBeenCalled();
      }
    });

    it('destroys nothing and removes no listener when the component is destroyed', () => {
      fixture.destroy();
      expect(core.destroy).not.toHaveBeenCalled();
      expect(coreListeners(removed)).toEqual([]);
      expect(container.childNodes.length).toBe(0);
    });
  });
});

describe('provideApexGanttLicense', () => {
  it('sets the licence when the injector is created', () => {
    const setLicense = spyOn(ApexGantt, 'setLicense');
    TestBed.configureTestingModule({ providers: [provideApexGanttLicense('test-key')] });
    expect(TestBed.inject(APEXGANTT_LICENSE_KEY)).toBe('test-key');
    expect(setLicense).toHaveBeenCalledWith('test-key');
  });
});
