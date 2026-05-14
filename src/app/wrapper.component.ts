import { Component, ChangeDetectionStrategy } from '@angular/core';

/**
 * A simple wrapper component that uses <ng-content> (content projection).
 * This triggers Angular's ɵɵprojection() instruction, which is the one
 * that crashes when @angular/core is loaded asynchronously via loadShare().
 *
 * The crash happens because the async loading causes Angular's internal
 * DEFINITION arrays (projectionDef slots) to be null at the time
 * ɵɵprojection() tries to read them.
 */
@Component({
  selector: 'app-wrapper',
  standalone: true,
  template: `
    <div class="wrapper" style="border: 2px solid #4CAF50; padding: 16px; border-radius: 8px;">
      <h2>Wrapper Component (uses ng-content)</h2>
      <ng-content />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WrapperComponent {}
