import {
  Component, ChangeDetectionStrategy, signal, computed,
  inject, OnInit,
} from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatSelectModule } from '@angular/material/select';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatChipsModule } from '@angular/material/chips';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { ApiService } from '../../../core/api.service';
import { PineDetail, PineInputMeta } from '../models/pine.models';

interface InputGroup {
  name: string;
  inputs: PineInputMeta[];
}

@Component({
  selector: 'app-pine-detail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    FormsModule,
    MatCardModule,
    MatIconModule,
    MatButtonModule,
    MatProgressBarModule,
    MatFormFieldModule,
    MatInputModule,
    MatSlideToggleModule,
    MatSelectModule,
    MatTooltipModule,
    MatChipsModule,
    MatSnackBarModule,
  ],
  styleUrl: './pine-detail.component.scss',
  templateUrl: './pine-detail.component.html',
})
export class PineDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(ApiService);
  private readonly snackBar = inject(MatSnackBar);

  protected loading = signal(true);
  protected saving = signal(false);
  protected copied = signal(false);
  protected error = signal<string | null>(null);
  protected detail = signal<PineDetail | null>(null);
  protected mode = signal<'view' | 'edit'>('view');

  /** API path for this pine (e.g. "subindicators/BoxEngine.pine") */
  private pinePath = '';

  /** Draft input values for edit mode — keyed by var name */
  protected draft = signal<Record<string, unknown>>({});

  protected readonly groups = computed<InputGroup[]>(() => {
    const d = this.detail();
    if (!d) return [];

    const map = new Map<string, PineInputMeta[]>();
    for (const inp of d.inputs) {
      const g = inp.group || 'General';
      if (!map.has(g)) map.set(g, []);
      map.get(g)!.push(inp);
    }
    return Array.from(map.entries()).map(([name, inputs]) => ({ name, inputs }));
  });

  protected readonly variantList = computed(() => {
    const d = this.detail();
    if (!d) return [];
    return Object.entries(d.variants ?? {})
      .filter(([, exists]) => exists)
      .map(([ext]) => ext);
  });

  ngOnInit(): void {
    const subfolder = this.route.snapshot.paramMap.get('subfolder');
    const filename = this.route.snapshot.paramMap.get('filename')!;
    this.pinePath = subfolder ? `${subfolder}/${filename}` : filename;
    this.loadPine(this.pinePath);
  }

  protected enterEdit(): void {
    const d = this.detail();
    if (!d) return;
    const values: Record<string, unknown> = {};
    for (const inp of d.inputs) {
      values[inp.var] = inp.value;
    }
    this.draft.set(values);
    this.mode.set('edit');
  }

  protected cancelEdit(): void {
    this.mode.set('view');
    this.draft.set({});
  }

  protected copySource(): void {
    const source = this.detail()?.source;
    if (!source) return;
    navigator.clipboard.writeText(source).then(() => {
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 2000);
    });
  }

  protected updateDraft(varName: string, value: unknown): void {
    this.draft.update(d => ({ ...d, [varName]: value }));
  }

  protected saveInputs(): void {
    const d = this.detail();
    if (!d) return;

    // Only send changed values
    const changes: Record<string, unknown> = {};
    const currentDraft = this.draft();
    for (const inp of d.inputs) {
      const newVal = currentDraft[inp.var];
      if (newVal !== inp.value) {
        changes[inp.var] = newVal;
      }
    }

    if (Object.keys(changes).length === 0) {
      this.snackBar.open('No changes to save', 'OK', { duration: 2000 });
      this.mode.set('view');
      return;
    }

    this.saving.set(true);
    this.api.updatePineInputs(this.pinePath, { inputs: changes }).subscribe({
      next: updated => {
        this.detail.set(updated);
        this.mode.set('view');
        this.draft.set({});
        this.saving.set(false);
        this.snackBar.open('Inputs saved successfully', 'OK', { duration: 3000 });
      },
      error: err => {
        this.saving.set(false);
        this.snackBar.open(err.error?.detail || 'Save failed', 'Dismiss', { duration: 5000 });
      },
    });
  }

  protected getDraftValue(varName: string): unknown {
    return this.draft()[varName];
  }

  protected getDraftNumber(varName: string): number {
    return Number(this.draft()[varName]) || 0;
  }

  protected getDraftBool(varName: string): boolean {
    return !!this.draft()[varName];
  }

  protected getDraftString(varName: string): string {
    return String(this.draft()[varName] ?? '');
  }

  private loadPine(filename: string): void {
    this.api.getPine(filename).subscribe({
      next: data => {
        this.detail.set(data);
        this.loading.set(false);
      },
      error: err => {
        this.error.set(err.error?.detail || err.message || 'Failed to load pine file');
        this.loading.set(false);
      },
    });
  }
}
