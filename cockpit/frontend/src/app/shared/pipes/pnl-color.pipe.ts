import { Pipe, PipeTransform } from '@angular/core';

@Pipe({ name: 'pnlColor' })
export class PnlColorPipe implements PipeTransform {
  transform(value: number): 'positive' | 'negative' | 'neutral' {
    if (value > 0) return 'positive';
    if (value < 0) return 'negative';
    return 'neutral';
  }
}
