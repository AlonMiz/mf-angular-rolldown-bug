import { Component, ChangeDetectionStrategy } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterLink, RouterOutlet],
  template: `
    <h1>MF Angular Rolldown Repro</h1>
    <nav style="display: flex; gap: 12px; margin-bottom: 16px;">
      <a routerLink="/">Home</a>
      <a routerLink="/lazy">Go to lazy</a>
    </nav>
    <router-outlet />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppComponent {
  title = 'mf-angular-rolldown-repro';
}
