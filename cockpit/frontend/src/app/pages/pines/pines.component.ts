import { Component, ChangeDetectionStrategy, signal, computed, inject, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatChipsModule } from '@angular/material/chips';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatButtonModule } from '@angular/material/button';
import { MatTooltipModule } from '@angular/material/tooltip';
import { ApiService } from '../../core/api.service';
import { PineFileInfo } from './models/pine.models';

interface PineGroup {
  label: string;
  pines: PineFileInfo[];
}

@Component({
  selector: 'app-pines',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    MatCardModule,
    MatIconModule,
    MatChipsModule,
    MatProgressBarModule,
    MatButtonModule,
    MatTooltipModule,
  ],
  styleUrl: './pines.component.scss',
  template: `
    <div class="page-header">
      <h1>Pine Scripts</h1>
      <p class="subtitle">Manage your TradingView indicators and strategies</p>
    </div>

    @if (loading()) {
      <mat-progress-bar mode="indeterminate" />
    }

    @if (error(); as err) {
      <div class="error-banner">
        <mat-icon>error</mat-icon>
        {{ err }}
      </div>
    }

    @if (!loading() && !error()) {
      @for (group of groups(); track group.label) {
        @if (group.label) {
          <h2 class="section-title">{{ group.label }}</h2>
        }
        <div class="pine-grid">
          @for (pine of group.pines; track pine.filename) {
            <mat-card class="pine-card" [routerLink]="pineRoute(pine)" tabindex="0">
              <mat-card-header>
                <mat-icon mat-card-avatar class="kind-icon" [class.strategy]="pine.kind === 'strategy'" [class.library]="pine.kind === 'library'">
                  {{ pine.kind === 'strategy' ? 'trending_up' : pine.kind === 'library' ? 'menu_book' : 'show_chart' }}
                </mat-icon>
                <mat-card-title>{{ pine.name }}</mat-card-title>
                <mat-card-subtitle>{{ pine.filename }}</mat-card-subtitle>
              </mat-card-header>

              <mat-card-content>
                <div class="meta-row">
                  <span class="meta-item">
                    <mat-icon>tune</mat-icon>
                    {{ pine.input_count }} inputs
                  </span>
                  <span class="meta-item">
                    <mat-icon>folder</mat-icon>
                    {{ pine.group_count }} groups
                  </span>
                </div>

                <div class="variant-chips">
                  <span class="variant-chip pine">.pine</span>
                  @if (pine.variants?.['ts']) {
                    <span class="variant-chip ts" matTooltip="TypeScript transpilation available">.ts</span>
                  }
                  @if (pine.variants?.['js']) {
                    <span class="variant-chip js" matTooltip="JavaScript transpilation available">.js</span>
                  }
                  @if (pine.variants?.['mq5']) {
                    <span class="variant-chip mq5" matTooltip="MQL5 transpilation available">.mq5</span>
                  }
                </div>
              </mat-card-content>

              <div class="kind-badge" [class.strategy]="pine.kind === 'strategy'" [class.library]="pine.kind === 'library'">
                {{ pine.kind }}
              </div>
            </mat-card>
          }
        </div>
      } @empty {
        <div class="empty-state">
          <mat-icon>forest</mat-icon>
          <p>No .pine files found in <code>scripts/pines/pine/</code></p>
        </div>
      }
    }
  `,
})
export class PinesComponent implements OnInit {
  private readonly api = inject(ApiService);

  protected loading = signal(true);
  protected error = signal<string | null>(null);
  protected pines = signal<PineFileInfo[]>([]);

  protected readonly groups = computed<PineGroup[]>(() => {
    const all = this.pines();
    const strategies = all.filter(p => p.kind === 'strategy');
    const libraries = all.filter(p => p.kind === 'library');
    const indicators = all.filter(p => p.kind !== 'strategy' && p.kind !== 'library');

    const result: PineGroup[] = [];

    if (strategies.length) {
      result.push({ label: 'Strategies', pines: strategies.sort((a, b) => a.name.localeCompare(b.name)) });
    }
    if (indicators.length) {
      result.push({ label: 'Indicators', pines: indicators.sort((a, b) => a.name.localeCompare(b.name)) });
    }
    if (libraries.length) {
      result.push({ label: 'Libraries', pines: libraries.sort((a, b) => a.name.localeCompare(b.name)) });
    }

    return result;
  });

  protected pineRoute(pine: PineFileInfo): string[] {
    const file = pine.filename || pine.path;
    if (pine.subfolder) {
      return ['/pines', pine.subfolder, file];
    }
    return ['/pines', file];
  }

  ngOnInit(): void {
    this.api.getPines().subscribe({
      next: data => {
        this.pines.set(data);
        this.loading.set(false);
      },
      error: err => {
        this.error.set(err.message || 'Failed to load pine files');
        this.loading.set(false);
      },
    });
  }
}
