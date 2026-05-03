import { ChangeDetectionStrategy, Component, Inject, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import {
  AlertChannel,
  AlertChannelCreateRequest,
  AlertChannelType,
  ApiService,
} from '../../core/api.service';

export interface ChannelDialogData {
  channel?: AlertChannel;
}

export type ChannelDialogResult = AlertChannelCreateRequest;

interface DetectedChat {
  id: string;
  title: string;
  type: string;
}

@Component({
  selector: 'app-channel-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    FormsModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
  ],
  template: `
    <h2 mat-dialog-title>{{ data.channel ? 'Edit channel' : 'Add channel' }}</h2>
    <mat-dialog-content>
      <mat-form-field appearance="outline">
        <mat-label>Type</mat-label>
        <mat-select [(ngModel)]="typeValue" [disabled]="!!data.channel" (selectionChange)="onTypeChange()">
          <mat-option value="telegram">Telegram</mat-option>
          <mat-option value="discord">Discord</mat-option>
        </mat-select>
      </mat-form-field>

      <mat-form-field appearance="outline">
        <mat-label>Display name</mat-label>
        <input matInput [(ngModel)]="name" placeholder="My Telegram bot">
      </mat-form-field>

      @if (typeValue === 'telegram') {
        <div class="help-box">
          <strong>1.</strong> Open Telegram and chat with
          <a href="https://t.me/BotFather" target="_blank" rel="noopener">&#64;BotFather</a>,
          send <code>/newbot</code>, follow the steps and copy the bot token it gives you.
        </div>

        <mat-form-field appearance="outline">
          <mat-label>Bot token</mat-label>
          <input matInput type="password" [(ngModel)]="botToken" (ngModelChange)="onBotTokenChange()"
                 [placeholder]="data.channel ? 'Leave empty to keep current' : '123456789:ABC…'">
          @if (botIdentity()) {
            <mat-hint class="ok-hint">Connected to &#64;{{ botIdentity()!.username }}</mat-hint>
          }
        </mat-form-field>

        @if (botToken && !data.channel) {
          <div class="help-box">
            <strong>2.</strong>
            @if (botIdentity()) {
              Open
              <a [href]="'https://t.me/' + botIdentity()!.username" target="_blank" rel="noopener">
                &#64;{{ botIdentity()!.username }}
              </a>
              and send <code>/start</code> (or add the bot to a group and send any message).
            } @else {
              Enter the token above first, then click <em>Detect chats</em>.
            }
          </div>

          <div class="row">
            <button mat-stroked-button (click)="detectChats()" [disabled]="!botToken || detecting()">
              @if (detecting()) {
                <mat-spinner diameter="16"></mat-spinner>
              } @else {
                <mat-icon>search</mat-icon>
              }
              Detect chats
            </button>
            @if (detectError()) {
              <span class="error small">{{ detectError() }}</span>
            }
          </div>

          @if (detectedChats().length > 0) {
            <div class="help-box">
              <strong>3.</strong> Pick the chat to send alerts to:
            </div>
            <div class="chat-list">
              @for (chat of detectedChats(); track chat.id) {
                <button mat-stroked-button class="chat-pick"
                        [class.selected]="chatId === chat.id"
                        (click)="pickChat(chat)">
                  <mat-icon>{{ chat.type === 'private' ? 'person' : 'group' }}</mat-icon>
                  <span>{{ chat.title }}</span>
                  <span class="muted small">({{ chat.id }})</span>
                </button>
              }
            </div>
          }

          <details class="advanced">
            <summary>Or enter Chat ID manually</summary>
            <mat-form-field appearance="outline" class="full">
              <mat-label>Chat ID</mat-label>
              <input matInput [(ngModel)]="chatId" placeholder="-1001234567890">
              <mat-hint>Numeric id of a user, group or channel</mat-hint>
            </mat-form-field>
          </details>
        }

        @if (data.channel) {
          <mat-form-field appearance="outline">
            <mat-label>Chat ID</mat-label>
            <input matInput [(ngModel)]="chatId" placeholder="Leave empty to keep current">
          </mat-form-field>
        }
      }

      @if (typeValue === 'discord') {
        <div class="help-box">
          <strong>1.</strong> In Discord, open your server, right-click the channel where you want
          alerts → <em>Edit Channel</em> → <em>Integrations</em> → <em>Webhooks</em> →
          <em>New Webhook</em>.
          <br>
          <strong>2.</strong> Click <em>Copy Webhook URL</em> and paste it below.
          <a href="https://support.discord.com/hc/en-us/articles/228383668" target="_blank" rel="noopener">
            Discord guide
          </a>
        </div>
        <mat-form-field appearance="outline">
          <mat-label>Webhook URL</mat-label>
          <input matInput type="password" [(ngModel)]="webhookUrl"
                 [placeholder]="data.channel ? 'Leave empty to keep current' : 'https://discord.com/api/webhooks/…'">
        </mat-form-field>
      }
    </mat-dialog-content>

    <mat-dialog-actions align="end">
      <button mat-button (click)="cancel()">Cancel</button>
      <button mat-flat-button color="primary" (click)="save()" [disabled]="!canSave()">
        {{ data.channel ? 'Save' : 'Create' }}
      </button>
    </mat-dialog-actions>
  `,
  styles: [`
    mat-dialog-content {
      display: flex;
      flex-direction: column;
      gap: 10px;
      min-width: 440px;
      padding-top: 8px;
    }
    mat-form-field { width: 100%; }
    .full { width: 100%; }
    .help-box {
      background: var(--ab-surface-hover, rgba(255,255,255,0.04));
      border-left: 3px solid var(--ab-accent, #3b82f6);
      padding: 10px 12px;
      border-radius: 4px;
      font-size: 13px;
      line-height: 1.5;
    }
    .help-box a { color: var(--ab-accent, #3b82f6); }
    .help-box code { background: rgba(0,0,0,0.25); padding: 1px 4px; border-radius: 3px; font-size: 12px; }
    .row {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .ok-hint { color: #10b981; }
    .error { color: #ef4444; }
    .small { font-size: 12px; }
    .muted { color: var(--ab-text-muted, #94a3b8); }
    .chat-list {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .chat-pick {
      display: flex !important;
      justify-content: flex-start !important;
      gap: 8px;
      text-align: left;
    }
    .chat-pick.selected { outline: 2px solid var(--ab-accent, #3b82f6); }
    .advanced { margin-top: 4px; }
    .advanced summary {
      cursor: pointer;
      font-size: 12px;
      color: var(--ab-text-muted, #94a3b8);
      margin-bottom: 8px;
    }
    mat-spinner { display: inline-block; }
  `],
})
export class ChannelDialogComponent {
  private api = inject(ApiService);

  protected typeValue: AlertChannelType = 'telegram';
  protected name = '';
  protected botToken = '';
  protected chatId = '';
  protected webhookUrl = '';

  protected botIdentity = signal<{ username: string; firstName: string } | null>(null);
  protected detectedChats = signal<DetectedChat[]>([]);
  protected detecting = signal(false);
  protected detectError = signal<string | null>(null);

  constructor(
    public dialogRef: MatDialogRef<ChannelDialogComponent, ChannelDialogResult>,
    @Inject(MAT_DIALOG_DATA) public data: ChannelDialogData,
  ) {
    if (data.channel) {
      this.typeValue = data.channel.type === 'inapp' ? 'telegram' : data.channel.type;
      this.name = data.channel.name;
    }
  }

  protected onTypeChange(): void {
    this.botIdentity.set(null);
    this.detectedChats.set([]);
    this.detectError.set(null);
  }

  protected onBotTokenChange(): void {
    this.botIdentity.set(null);
    this.detectError.set(null);
    this.detectedChats.set([]);
  }

  protected detectChats(): void {
    if (!this.botToken) return;
    this.detecting.set(true);
    this.detectError.set(null);
    this.api.inspectTelegramBot(this.botToken).subscribe({
      next: r => {
        this.botIdentity.set(r.identity);
        this.detectedChats.set(r.chats);
        if (r.chats.length === 0) {
          this.detectError.set('No chats found yet. Open the bot in Telegram, send /start, then click Detect again.');
        }
        if (!this.name && r.identity.username) {
          this.name = r.identity.username;
        }
        this.detecting.set(false);
      },
      error: err => {
        const raw = err.error?.error ?? err.message ?? 'Could not contact Telegram';
        const message = typeof raw === 'string' && raw.includes('API route not found')
          ? 'Cockpit backend is outdated. Restart cockpit/backend and try Detect chats again.'
          : raw;
        this.detectError.set(message);
        this.detecting.set(false);
      },
    });
  }

  protected pickChat(chat: DetectedChat): void {
    this.chatId = chat.id;
    if (!this.name) this.name = chat.title;
  }

  protected canSave(): boolean {
    if (!this.name.trim()) return false;
    if (this.data.channel) return true;
    if (this.typeValue === 'telegram') return !!this.botToken && !!this.chatId;
    if (this.typeValue === 'discord') return !!this.webhookUrl;
    return false;
  }

  protected cancel(): void {
    this.dialogRef.close();
  }

  protected save(): void {
    const result: ChannelDialogResult = {
      type: this.typeValue,
      name: this.name.trim(),
      enabled: true,
      config: {},
    };
    if (this.typeValue === 'telegram') {
      if (this.botToken) result.config!.botToken = this.botToken;
      if (this.chatId) result.config!.chatId = this.chatId;
    } else if (this.typeValue === 'discord') {
      if (this.webhookUrl) result.config!.webhookUrl = this.webhookUrl;
    }
    this.dialogRef.close(result);
  }
}
