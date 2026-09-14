/** Dashboard data models — from GET /api/dashboard/summary */

export interface DashboardSummary {
  kpi: DashboardKpi;
  best_run: DashboardRunEntry | null;
  worst_run: DashboardRunEntry | null;
  recent_runs: DashboardRunEntry[];
  platforms: Record<string, PlatformStats>;
}

export interface DashboardKpi {
  total_runs: number;
  total_trades: number;
  total_wins: number;
  total_losses: number;
  overall_win_rate: number;
  total_pnl: number;
}

export interface DashboardRunEntry {
  id: string;
  platform: string;
  period: string;
  instruments: number;
  total_trades: number;
  win_rate: number;
  net_pnl: number;
  profit_factor: number;
  initial_capital: number;
  final_equity: number;
  sharpe: number;
}

export interface PlatformStats {
  runs: number;
  trades: number;
  net_pnl: number;
}

/** GET /api/dashboard/operations; no broker writes or cross-currency totals. */
export interface OperationsDashboard {
  generatedAt: string;
  counts: {
    accounts: number;
    enabledAccounts: number;
    activeSessions: number;
    runningSessions: number;
    pausedSessions: number;
    attentionSessions: number;
    interruptedSessions: number;
    unreadAlerts: number;
  };
  accounts: Array<{
    id: string;
    label: string;
    platform: string;
    environment: string;
    enabled: boolean;
    externalEaActive: boolean;
    activeSessions: number;
  }>;
  sessions: Array<{
    id: string;
    accountId: string;
    accountLabel: string;
    platform: string;
    environment: string;
    status: string;
    active: boolean;
    interrupted: boolean;
    strategyFile: string;
    instruments: string[];
    timeframe: string;
    startedAt?: string;
    stoppedAt?: string;
    lastTickAt?: number;
    quoteState: 'inactive' | 'waiting' | 'stale' | 'recent';
    issues: string[];
  }>;
  platforms: Array<{ id: string; name: string; execution: string; detail: string }>;
  alerts: {
    externalChannels: number;
    enabledChannels: number;
    failingChannels: Array<{ id: string; name: string; enabled: boolean; lastError?: string }>;
    recent: Array<{ id: string; title: string; message: string; severity: string; createdAt: string; read: boolean; eventDefId: string }>;
  };
}
