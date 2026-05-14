import { Component, ChangeDetectionStrategy } from '@angular/core';
import { WrapperComponent } from './wrapper.component';

/**
 * Lazy-loaded component that uses content projection (<ng-content>).
 *
 * The lazy route forces this code chunk to load AFTER the app has bootstrapped
 * (one Angular instance "won" the race). When this chunk is fetched, it pulls
 * @angular/core through the federation runtime (loadShare), which can return
 * a SECOND Angular instance whose internal definition arrays don't match the
 * first instance. The mismatched ɵɵprojection() then reads index 15 of a
 * null DEFINITION array → "Cannot read properties of null (reading '15')".
 */
@Component({
  selector: 'app-lazy',
  standalone: true,
  imports: [WrapperComponent],
  template: `
    <app-wrapper>
      <h2>Lazy loaded with projection</h2>
      <p>If you see this paragraph, ɵɵprojection worked.</p>
      <p>If the page is blank, the rolldown async-wrapper bug crashed Angular.</p>
    </app-wrapper>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LazyComponent {}
