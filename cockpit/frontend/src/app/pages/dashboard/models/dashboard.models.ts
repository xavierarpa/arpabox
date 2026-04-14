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
