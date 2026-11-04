import {
  ENVIRONMENT_INITIALIZER,
  EnvironmentProviders,
  InjectionToken,
  makeEnvironmentProviders,
} from "@angular/core";
import { ApexGantt } from "apexgantt";

/**
 * Injection token holding the licence key given to `provideApexGanttLicense`.
 */
export const APEXGANTT_LICENSE_KEY = new InjectionToken<string>(
  "APEXGANTT_LICENSE_KEY"
);

/**
 * internal variable to store license key
 */
let licenseKey: string | null = null;

/**
 * Sets the ApexGantt licence key. Call it once at application start, before
 * bootstrapping, so the first chart renders without the trial watermark.
 *
 * @example
 * ```typescript
 * import { setApexGanttLicense } from 'ngx-apexgantt';
 *
 * setApexGanttLicense('your-license-key-here');
 *
 * bootstrapApplication(AppComponent, appConfig);
 * ```
 */
export function setApexGanttLicense(license: string): void {
  licenseKey = license;
  ApexGantt.setLicense(license);
}

/**
 * get the currently set license key
 */
export function getApexGanttLicense(): string | null {
  return licenseKey;
}

/**
 * Sets the ApexGantt licence key from the application's providers, as an
 * alternative to calling `setApexGanttLicense` before bootstrapping. The key
 * is applied when the injector is created, before any chart renders.
 *
 * @example
 * ```typescript
 * // standalone app (app.config.ts)
 * import { provideApexGanttLicense } from 'ngx-apexgantt';
 *
 * export const appConfig: ApplicationConfig = {
 *   providers: [
 *     provideApexGanttLicense('your-license-key-here'),
 *   ]
 * };
 *
 * // module-based app (app.module.ts)
 * @NgModule({
 *   providers: [
 *     provideApexGanttLicense('your-license-key-here'),
 *   ]
 * })
 * export class AppModule { }
 * ```
 */
export function provideApexGanttLicense(license: string): EnvironmentProviders {
  return makeEnvironmentProviders([
    { provide: APEXGANTT_LICENSE_KEY, useValue: license },
    {
      provide: ENVIRONMENT_INITIALIZER,
      multi: true,
      useValue: () => setApexGanttLicense(license),
    },
  ]);
}
