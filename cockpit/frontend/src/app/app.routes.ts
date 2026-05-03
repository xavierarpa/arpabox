import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    redirectTo: 'dashboard',
  },
  {
    path: 'dashboard',
    loadComponent: () =>
      import('./pages/dashboard/dashboard.component').then(m => m.DashboardComponent),
  },
  {
    path: 'market-hours',
    loadComponent: () =>
      import('./pages/market-hours/market-hours.component').then(m => m.MarketHoursComponent),
  },
  {
    path: 'economic-calendar',
    loadComponent: () =>
      import('./pages/economic-calendar/economic-calendar.component').then(m => m.EconomicCalendarComponent),
  },
  {
    path: 'operate',
    loadComponent: () =>
      import('./pages/operate/operate.component').then(m => m.OperateComponent),
  },
  {
    path: 'tester',
    loadComponent: () =>
      import('./pages/tester/tester.component').then(m => m.TesterComponent),
  },
  {
    path: 'run',
    redirectTo: 'tester',
    pathMatch: 'full',
  },
  {
    path: 'simulator',
    loadComponent: () =>
      import('./pages/simulator/simulator.component').then(m => m.SimulatorComponent),
  },
  {
    path: 'logs',
    loadComponent: () =>
      import('./pages/logs/logs.component').then(m => m.LogsComponent),
  },
  {
    path: 'logs/:platform/:runId/report',
    loadComponent: () =>
      import('./pages/logs/report/report.component').then(m => m.ReportComponent),
  },
  {
    path: 'logs/:platform/:runId/tradeviewer',
    loadComponent: () =>
      import('./pages/logs/trade-viewer/trade-viewer.component').then(m => m.TradeViewerComponent),
  },
  {
    path: 'tools',
    loadComponent: () =>
      import('./pages/tools/tools.component').then(m => m.ToolsComponent),
  },
  {
    path: 'config',
    loadComponent: () =>
      import('./pages/config/config.component').then(m => m.ConfigComponent),
  },
  {
    path: 'accounts',
    loadComponent: () =>
      import('./pages/accounts/accounts.component').then(m => m.AccountsComponent),
  },
  {
    path: 'accounts/:id',
    loadComponent: () =>
      import('./pages/accounts/account-detail/account-detail.component').then(m => m.AccountDetailComponent),
  },
  {
    path: 'pines',
    loadComponent: () =>
      import('./pages/pines/pines.component').then(m => m.PinesComponent),
  },
  {
    path: 'pines/:filename',
    loadComponent: () =>
      import('./pages/pines/detail/pine-detail.component').then(m => m.PineDetailComponent),
  },
  {
    path: 'pines/:subfolder/:filename',
    loadComponent: () =>
      import('./pages/pines/detail/pine-detail.component').then(m => m.PineDetailComponent),
  },
  {
    path: 'alerts',
    loadComponent: () =>
      import('./pages/alerts/alerts.component').then(m => m.AlertsComponent),
  },
  {
    path: '**',
    redirectTo: 'dashboard',
  },
];
