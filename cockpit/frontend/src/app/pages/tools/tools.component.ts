import { Component, ChangeDetectionStrategy, signal, inject, computed } from '@angular/core';
import { interval } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatSelectModule } from '@angular/material/select';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { ApiService, ToolRunResponse } from '../../core/api.service';

interface ToolDef {
  id: string;
  name: string;
  icon: string;
  description: string;
  category: 'pine' | 'maintenance';
  needsFile?: boolean;
  needsFiles?: boolean;
  needsPineMulti?: boolean;
  needsOutputFile?: boolean;
  needsTarget?: boolean;
  needsSubfolder?: boolean;
  primaryActionLabel?: string;
  subfolderChoices?: string[];
  /** If set, only .pine files whose declaration type matches are shown. */
  pineTypeFilter?: Array<'strategy' | 'indicator' | 'library'>;
}

@Component({
  selector: 'app-tools',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatCardModule,
    MatIconModule,
    MatButtonModule,
    MatSelectModule,
    MatFormFieldModule,
    MatProgressBarModule,
    MatCheckboxModule,
  ],
  template: `
    <h1>Tools</h1>

    @if (!selectedTool()) {
      <!-- Tool Grid -->
      <h3 class="section-label">Pine Script Tools</h3>
      <div class="tool-grid">
        @for (tool of tools; track tool.id) {
          @if (tool.category === 'pine') {
            <mat-card class="tool-card" (click)="selectTool(tool)" tabindex="0" (keyup.enter)="selectTool(tool)">
              <mat-card-header>
                <mat-icon mat-card-avatar>{{ tool.icon }}</mat-icon>
                <mat-card-title>{{ tool.name }}</mat-card-title>
                <mat-card-subtitle>{{ tool.description }}</mat-card-subtitle>
              </mat-card-header>
            </mat-card>
          }
        }
      </div>

      <h3 class="section-label">Deploy &amp; Maintenance</h3>
      <div class="tool-grid">
        @for (tool of tools; track tool.id) {
          @if (tool.category === 'maintenance') {
            <mat-card class="tool-card" (click)="selectTool(tool)" tabindex="0" (keyup.enter)="selectTool(tool)">
              <mat-card-header>
                <mat-icon mat-card-avatar>{{ tool.icon }}</mat-icon>
                <mat-card-title>{{ tool.name }}</mat-card-title>
                <mat-card-subtitle>{{ tool.description }}</mat-card-subtitle>
              </mat-card-header>
            </mat-card>
          }
        }
      </div>
    } @else {
      <!-- Tool Detail View -->
      <div class="tool-detail">
        <button mat-button class="back-btn" (click)="goBack()">
          <mat-icon>arrow_back</mat-icon>
          Back to Tools
        </button>

        <mat-card class="detail-card">
          <mat-card-header>
            <mat-icon mat-card-avatar>{{ selectedTool()!.icon }}</mat-icon>
            <mat-card-title>{{ selectedTool()!.name }}</mat-card-title>
            <mat-card-subtitle>{{ selectedTool()!.description }}</mat-card-subtitle>
          </mat-card-header>

          <mat-card-content>
            <!-- File selector for single-file pine tools -->
            @if (selectedTool()!.needsFile) {
              <mat-form-field appearance="outline" class="full-width">
                <mat-label>Select .pine file</mat-label>
                <mat-select (selectionChange)="selectedFile.set($event.value)">
                  @for (file of visiblePineFiles(); track file) {
                    <mat-option [value]="file">{{ file }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>
            }

            <!-- Multi-file selector for batch pine tools (pine2js) -->
            @if (selectedTool()!.needsPineMulti) {
              <div class="merge-section">
                <div class="merge-header">
                  <span class="merge-label">Select .pine files to transpile</span>
                  <div class="merge-actions">
                    <button mat-button (click)="selectAllPine()">Select all</button>
                    <button mat-button (click)="deselectAllPine()">Deselect all</button>
                  </div>
                </div>
                <div class="merge-checkboxes">
                  @for (file of visiblePineFiles(); track file) {
                    <mat-checkbox
                      [checked]="selectedPineFiles().includes(file)"
                      (change)="togglePineFile(file, $event.checked)"
                    >{{ file }}</mat-checkbox>
                  }
                </div>
                <div class="merge-count">{{ selectedPineFiles().length }} selected</div>
              </div>
            }

            <!-- Output file selector for merge (select first to filter sources by type) -->
            @if (selectedTool()!.needsOutputFile) {
              <mat-form-field appearance="outline" class="full-width">
                <mat-label>Output .pine to overwrite</mat-label>
                <mat-select (selectionChange)="onOutputFileChange($event.value)">
                  @for (file of mergeOutputFiles(); track file) {
                    <mat-option [value]="file">{{ file }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>
            }

            <!-- Multi-file selector for merge (pines2pine) -->
            @if (selectedTool()!.needsFiles) {
              <div class="merge-section">
                <div class="merge-header">
                  <span class="merge-label">Source .pine files (select ≥ 2)</span>
                  <div class="merge-actions">
                    <button mat-button (click)="selectAllMerge()">Select all</button>
                    <button mat-button (click)="deselectAllMerge()">Deselect all</button>
                  </div>
                </div>
                <div class="merge-checkboxes">
                  @for (file of mergeSourceFiles(); track file) {
                    <mat-checkbox
                      [checked]="selectedMergeFiles().includes(file)"
                      (change)="toggleMergeFile(file, $event.checked)"
                    >{{ shortPath(file) }}</mat-checkbox>
                  }
                </div>
                <div class="merge-count">{{ selectedMergeFiles().length }} selected</div>
              </div>
            }

            <!-- Subfolder selector (pine2mq5: indicators/experts) -->
            @if (selectedTool()!.needsSubfolder) {
              <mat-form-field appearance="outline" class="full-width">
                <mat-label>MQL5 destination folder</mat-label>
                <mat-select (selectionChange)="selectedSubfolder.set($event.value)">
                  @for (sf of selectedTool()!.subfolderChoices!; track sf) {
                    <mat-option [value]="sf">{{ sf }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>
            }

            <!-- Target selector for clean tools -->
            @if (selectedTool()!.needsTarget) {
              <mat-form-field appearance="outline" class="full-width">
                <mat-label>Target platform</mat-label>
                <mat-select (selectionChange)="selectedTarget.set($event.value)">
                  @for (t of getTargets(); track t) {
                    <mat-option [value]="t">{{ t }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>
            }

            <!-- Console output -->
            @if (selectedTool()!.id === 'mt5_terminal') {
              <div class="mt5-status" [class.running]="mt5Running()" [class.stopped]="!mt5Running()">
                <strong>Status:</strong>
                @if (mt5ExeFound()) {
                  {{ mt5Running() ? 'Running' : 'Stopped' }}
                } @else {
                  Executable not found
                }
              </div>
            }

            @if (output()) {
              <div class="console">
                @if (output()!.stdout) {
                  <pre class="stdout">{{ output()!.stdout }}</pre>
                }
                @if (output()!.stderr) {
                  <pre class="stderr">{{ output()!.stderr }}</pre>
                }
                <div class="exit-code" [class.success]="output()!.exit_code === 0" [class.error]="output()!.exit_code !== 0">
                  Exit code: {{ output()!.exit_code }}
                </div>
              </div>
            }

            @if (running()) {
              <mat-progress-bar mode="indeterminate" />
            }
          </mat-card-content>

          <mat-card-actions>
            <button
              mat-flat-button
              color="primary"
              (click)="runTool()"
              [disabled]="running() || !canRun()"
            >
              <mat-icon>{{ selectedTool()!.id === 'mt5_terminal' && mt5Running() ? 'stop' : 'play_arrow' }}</mat-icon>
              {{ selectedTool()!.primaryActionLabel ?? 'Run' }}
            </button>
          </mat-card-actions>
        </mat-card>
      </div>
    }
  `,
  styles: `
    :host { display: block; }
    h1 { margin: 0 0 24px; font-size: 24px; font-weight: 600; }

    .section-label {
      margin: 24px 0 12px;
      font-size: 14px;
      font-weight: 500;
      color: var(--ab-text-secondary);
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    .section-label:first-of-type { margin-top: 0; }

    .tool-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
      gap: 16px;
    }

    .tool-card {
      cursor: pointer;
      transition: border-color 0.2s, transform 0.15s;
      border: 1px solid transparent;
      &:hover, &:focus-visible {
        border-color: var(--ab-accent);
        transform: translateY(-2px);
      }
    }

    mat-icon[mat-card-avatar] {
      font-size: 32px; width: 32px; height: 32px;
      color: var(--ab-accent);
    }

    .back-btn {
      margin-bottom: 16px;
      mat-icon { margin-right: 4px; }
    }

    .detail-card { max-width: 720px; }
    .full-width { width: 100%; margin-top: 16px; }

    .console {
      margin-top: 16px;
      background: var(--ab-bg);
      border: 1px solid var(--ab-border);
      border-radius: 8px;
      padding: 12px;
      max-height: 400px;
      overflow-y: auto;

      pre {
        margin: 0;
        font-family: 'JetBrains Mono', monospace;
        font-size: 12px;
        white-space: pre-wrap;
        word-break: break-all;
      }
      .stdout { color: var(--ab-text-primary); }
      .stderr { color: var(--ab-loss); }

      .exit-code {
        margin-top: 8px;
        padding-top: 8px;
        border-top: 1px solid var(--ab-border);
        font-family: 'JetBrains Mono', monospace;
        font-size: 12px;
        &.success { color: var(--ab-profit); }
        &.error { color: var(--ab-loss); }
      }
    }

    mat-progress-bar { margin-top: 16px; }

    .merge-section { margin-top: 16px; }
    .merge-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 8px;
    }
    .merge-label {
      font-size: 13px;
      font-weight: 500;
      color: var(--ab-text-secondary);
    }
    .merge-actions {
      display: flex;
      gap: 4px;
      button { font-size: 12px; min-height: 28px; line-height: 28px; }
    }
    .merge-checkboxes {
      display: flex;
      flex-direction: column;
      gap: 4px;
      max-height: 240px;
      overflow-y: auto;
      padding: 8px;
      background: var(--ab-bg);
      border: 1px solid var(--ab-border);
      border-radius: 8px;
    }
    .merge-count {
      margin-top: 6px;
      font-size: 12px;
      color: var(--ab-text-secondary);
    }

    .mt5-status {
      margin-top: 16px;
      padding: 10px 12px;
      border-radius: 8px;
      border: 1px solid var(--ab-border);
      background: color-mix(in srgb, var(--ab-bg) 85%, white 15%);
    }

    .mt5-status.running {
      border-color: var(--ab-profit);
      color: var(--ab-profit);
    }

    .mt5-status.stopped {
      border-color: var(--ab-loss);
      color: var(--ab-loss);
    }
  `,
})
export class ToolsComponent {
  private readonly api = inject(ApiService);

  protected selectedTool = signal<ToolDef | null>(null);
  protected selectedFile = signal<string | null>(null);
  protected selectedSubfolder = signal<string | null>(null);
  protected selectedTarget = signal<string | null>(null);
  protected selectedMergeFiles = signal<string[]>([]);
  protected selectedOutputFile = signal<string | null>(null);
  protected selectedPineFiles = signal<string[]>([]);
  protected pineFiles = signal<Array<{ file: string; type: string }>>([]);
  /** Filtered list shown in the UI, respecting the tool's pineTypeFilter. */
  protected visiblePineFiles = computed<string[]>(() => {
    const filter = this.selectedTool()?.pineTypeFilter;
    const all = this.pineFiles();
    if (!filter || filter.length === 0) return all.map(f => f.file);
    const allowed = new Set(filter);
    return all.filter(f => allowed.has(f.type as 'strategy' | 'indicator' | 'library')).map(f => f.file);
  });
  private allMergeSources = signal<Array<{ file: string; type: string }>>([]);
  private allMergeOutputs = signal<Array<{ file: string; type: string }>>([]);
  protected mergeOutputFiles = computed(() => this.allMergeOutputs().map(o => o.file));
  protected mergeSourceFiles = computed(() => {
    const sel = this.selectedOutputFile();
    const outType = this.allMergeOutputs().find(o => o.file === sel)?.type;
    if (!outType) return this.allMergeSources().map(s => s.file);
    return this.allMergeSources().filter(s => s.type === outType).map(s => s.file);
  });
  protected running = signal(false);
  protected output = signal<ToolRunResponse | null>(null);
  protected mt5Running = signal(false);
  protected mt5ExeFound = signal(false);

  readonly tools: ToolDef[] = [
    { id: 'pine2mq5', name: 'Pine → MQL5', icon: 'swap_horiz', description: 'Transpile Pine Script to MQL5 (strategies → experts, indicators → indicators)', category: 'pine', needsPineMulti: true, pineTypeFilter: ['strategy', 'indicator'] },
    { id: 'pine2js', name: 'Pine → JavaScript', icon: 'code', description: 'Transpile Pine Script to JavaScript for browser evaluation', category: 'pine', needsPineMulti: true },
    { id: 'pines2pine', name: 'Merge Pine Scripts', icon: 'merge', description: 'Merge sub-indicators into one .pine', category: 'pine', needsFiles: true, needsOutputFile: true },
    { id: 'deploy_mt5', name: 'Deploy to MT5', icon: 'rocket_launch', description: 'Copy indicators and EAs to MetaTrader 5', category: 'maintenance' },
    { id: 'mt5_terminal', name: 'MT5 Terminal', icon: 'power_settings_new', description: 'Start or stop the MetaTrader 5 desktop terminal', category: 'maintenance', primaryActionLabel: 'Start MT5' },
    { id: 'clean_logs', name: 'Clean Logs', icon: 'delete_sweep', description: 'Remove old backtest log directories', category: 'maintenance', needsTarget: true },
    { id: 'clean_caches', name: 'Clean Caches', icon: 'cached', description: 'Clear candle data caches', category: 'maintenance', needsTarget: true },
  ];

  readonly cleanLogTargets = ['All', 'etoro', 'tradingview', 'metatrader5', 'simulator'];
  readonly cleanCacheTargets = ['All', 'etoro', 'metatrader5'];

  protected selectTool(tool: ToolDef): void {
    this.selectedTool.set(tool);
    this.output.set(null);
    this.selectedFile.set(null);
    this.selectedSubfolder.set(null);
    this.selectedTarget.set(null);
    this.selectedMergeFiles.set([]);
    this.selectedOutputFile.set(null);
    this.selectedPineFiles.set([]);

    if (tool.needsFile || tool.needsPineMulti) {
      // Use /api/pines/ which returns typed info (kind) — /tools/pine-files is string-only.
      this.api.getPines().subscribe(pines => {
        this.pineFiles.set(
          pines.map(p => ({
            file: p.subfolder ? `${p.subfolder}/${p.filename}` : p.filename,
            type: p.kind,
          })),
        );
      });
    }
    if (tool.needsFiles) {
      this.api.getMergeFiles().subscribe(data => {
        this.allMergeSources.set(data.sources);
        this.allMergeOutputs.set(data.outputs);
      });
    }
    if (tool.id === 'mt5_terminal') {
      this.refreshMt5Status();
    }
  }

  constructor() {
    interval(5000).subscribe(() => {
      if (this.selectedTool()?.id === 'mt5_terminal' && !this.running()) {
        this.refreshMt5Status();
      }
    });
  }

  private refreshMt5Status(): void {
    this.api.getMt5Status().subscribe(status => {
      this.mt5Running.set(status.running);
      this.mt5ExeFound.set(status.exeFound);
      if (this.selectedTool()?.id === 'mt5_terminal') {
        const label = status.running ? 'Stop MT5' : 'Start MT5';
        this.selectedTool.update(tool => tool ? { ...tool, primaryActionLabel: label } : null);
      }
    });
  }

  protected shortPath(file: string): string {
    const prefix = 'scripts/pines/pine/';
    return file.startsWith(prefix) ? file.slice(prefix.length) : file;
  }

  protected onOutputFileChange(file: string): void {
    this.selectedOutputFile.set(file);
    // Pre-select all sources matching the output type
    this.selectedMergeFiles.set([...this.mergeSourceFiles()]);
  }

  protected selectAllMerge(): void {
    this.selectedMergeFiles.set([...this.mergeSourceFiles()]);
  }

  protected deselectAllMerge(): void {
    this.selectedMergeFiles.set([]);
  }

  protected toggleMergeFile(file: string, checked: boolean): void {
    const current = this.selectedMergeFiles();
    this.selectedMergeFiles.set(
      checked ? [...current, file] : current.filter(f => f !== file),
    );
  }

  protected selectAllPine(): void {
    this.selectedPineFiles.set([...this.visiblePineFiles()]);
  }

  protected deselectAllPine(): void {
    this.selectedPineFiles.set([]);
  }

  protected togglePineFile(file: string, checked: boolean): void {
    const current = this.selectedPineFiles();
    this.selectedPineFiles.set(
      checked ? [...current, file] : current.filter(f => f !== file),
    );
  }

  protected getTargets(): string[] {
    return this.selectedTool()?.id === 'clean_caches'
      ? this.cleanCacheTargets
      : this.cleanLogTargets;
  }

  protected goBack(): void {
    this.selectedTool.set(null);
    this.output.set(null);
  }

  protected canRun(): boolean {
    const tool = this.selectedTool();
    if (!tool) return false;
    if (tool.id === 'mt5_terminal' && !this.mt5ExeFound()) return false;
    if (tool.needsFile && !this.selectedFile()) return false;
    if (tool.needsPineMulti && this.selectedPineFiles().length < 1) return false;
    if (tool.needsFiles && this.selectedMergeFiles().length < 2) return false;
    if (tool.needsOutputFile && !this.selectedOutputFile()) return false;
    if (tool.needsSubfolder && !this.selectedSubfolder()) return false;
    if (tool.needsTarget && !this.selectedTarget()) return false;
    return true;
  }

  protected runTool(): void {
    const tool = this.selectedTool();
    if (!tool || this.running()) return;

    this.running.set(true);
    this.output.set(null);

    if (tool.needsPineMulti) {
      this.runBatchPine(tool.id, [...this.selectedPineFiles()]);
      return;
    }

    this.api.runTool({
      tool: tool.id,
      params: tool.id === 'mt5_terminal'
        ? { action: this.mt5Running() ? 'stop' : 'start' }
        : undefined,
      file: this.selectedFile() ?? undefined,
      files: tool.needsFiles ? this.selectedMergeFiles() : undefined,
      output_file: this.selectedOutputFile() ?? undefined,
      subfolder: this.selectedSubfolder() ?? undefined,
      target: this.selectedTarget() ?? undefined,
    }).subscribe({
      next: (res) => {
        this.output.set(res);
        this.running.set(false);
        if (tool.id === 'mt5_terminal') this.refreshMt5Status();
      },
      error: (err: HttpErrorResponse) => {
        const detail = err.status === 0
          ? 'Failed to reach backend.'
          : err.error?.detail ?? err.error?.message ?? `HTTP ${err.status}: ${err.statusText}`;
        const stderr = typeof detail === 'string' ? detail : JSON.stringify(detail);
        this.output.set({ exit_code: -1, stdout: '', stderr });
        this.running.set(false);
        if (tool.id === 'mt5_terminal') this.refreshMt5Status();
      },
    });
  }

  private async runBatchPine(toolId: string, files: string[]): Promise<void> {
    const stdoutLines: string[] = [];
    const stderrLines: string[] = [];
    let worstExit = 0;

    for (const file of files) {
      try {
        const res = await new Promise<ToolRunResponse>((resolvePromise, rejectPromise) => {
          this.api.runTool({ tool: toolId, file }).subscribe({
            next: resolvePromise,
            error: rejectPromise,
          });
        });
        const prefix = `[${file}]`;
        if (res.stdout) stdoutLines.push(`${prefix} ${res.stdout.trim()}`);
        if (res.stderr) stderrLines.push(`${prefix} ${res.stderr.trim()}`);
        if (res.exit_code !== 0 && worstExit === 0) worstExit = res.exit_code;
        // Stream partial results to the console
        this.output.set({
          exit_code: worstExit,
          stdout: stdoutLines.join('\n'),
          stderr: stderrLines.join('\n'),
        });
      } catch (err) {
        const httpErr = err as HttpErrorResponse;
        const detail = httpErr.status === 0
          ? 'Failed to reach backend.'
          : httpErr.error?.detail ?? httpErr.error?.message ?? `HTTP ${httpErr.status}: ${httpErr.statusText}`;
        stderrLines.push(`[${file}] ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`);
        worstExit = -1;
        this.output.set({
          exit_code: worstExit,
          stdout: stdoutLines.join('\n'),
          stderr: stderrLines.join('\n'),
        });
      }
    }

    stdoutLines.push('', `Processed ${files.length} file(s).`);
    this.output.set({
      exit_code: worstExit,
      stdout: stdoutLines.join('\n'),
      stderr: stderrLines.join('\n'),
    });
    this.running.set(false);
  }
}
