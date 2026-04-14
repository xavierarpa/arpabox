import { Component, ChangeDetectionStrategy, signal, computed } from '@angular/core';
import { RouterOutlet, RouterLink, RouterLinkActive } from '@angular/router';
import { MatSidenavModule } from '@angular/material/sidenav';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatListModule } from '@angular/material/list';
import { MatTooltipModule } from '@angular/material/tooltip';

interface NavItem {
  icon: string;
  label: string;
  route: string;
  disabled: boolean;
  badge?: string;
}

@Component({
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    MatSidenavModule,
    MatToolbarModule,
    MatIconModule,
    MatButtonModule,
    MatListModule,
    MatTooltipModule,
  ],
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {
  protected sidebarCollapsed = signal(false);

  protected readonly navItems: NavItem[] = [
    { icon: 'dashboard', label: 'Dashboard', route: '/', disabled: false },
    { icon: 'gps_fixed', label: 'Operate', route: '/operate', disabled: true, badge: 'Coming Soon' },
    { icon: 'science', label: 'Backtest', route: '/backtest', disabled: false },
    { icon: 'description', label: 'Logs', route: '/logs', disabled: false },
    { icon: 'build', label: 'Tools', route: '/tools', disabled: false },
    { icon: 'settings', label: 'Config', route: '/config', disabled: false },
    { icon: 'group', label: 'Accounts', route: '/accounts', disabled: false },
  ];

  protected sidebarWidth = computed(() =>
    this.sidebarCollapsed() ? 'var(--ab-sidebar-collapsed)' : 'var(--ab-sidebar-width)'
  );

  protected toggleSidebar(): void {
    this.sidebarCollapsed.update(v => !v);
  }
}
