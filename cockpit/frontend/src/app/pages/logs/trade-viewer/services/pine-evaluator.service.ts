import { Injectable } from '@angular/core';
import * as PineRuntimeModule from '@pine-runtime';
import { PineRuntimeMetadata } from '../../../../shared/models/backtest.models';
import {
  RawCandle,
  PineArtifacts,
  PineBox,
  PineLine,
  PineLabel,
  PinePlot,
  PineShape,
} from '../models/trade-viewer.models';

/**
 * Evaluates a compiled Pine .js module against candle data in the browser.
 * Returns PineArtifacts ready for ChartManager.
 */
@Injectable({ providedIn: 'root' })
export class PineEvaluatorService {

  /**
   * Parse the CJS module text and extract pineMain + PINE_SETTINGS.
   */
  private parseModule(jsText: string): {
    pineMain: (rt: PineRuntimeModule.PineRuntime) => void;
    settings: PineRuntimeModule.PineSettings;
    kind: 'indicator' | 'strategy';
  } {
    const mod = { exports: {} as Record<string, unknown> };
    const fakeRequire = (id: string): unknown => {
      if (id === './pine-runtime') return PineRuntimeModule;
      throw new Error(`Unknown require: ${id}`);
    };
    // Execute CJS module
    const fn = new Function('module', 'exports', 'require', jsText);
    fn(mod, mod.exports, fakeRequire);

    const pineMain = mod.exports['pineMain'] as (rt: PineRuntimeModule.PineRuntime) => void;
    const settings = mod.exports['PINE_SETTINGS'] as PineRuntimeModule.PineSettings;
    if (typeof pineMain !== 'function') {
      throw new Error('Module does not export pineMain');
    }
    if (!settings) {
      throw new Error('Module does not export PINE_SETTINGS');
    }
    const kind = mod.exports['PINE_DECL_KIND'];
    if (kind !== 'indicator' && kind !== 'strategy') {
      throw new Error('Module must declare an indicator or strategy. Reload its compiled Pine source.');
    }
    return { pineMain, settings, kind };
  }

  /**
   * Extract PINE_SETTINGS from a compiled JS module without running the indicator.
   */
  extractSettings(jsText: string): PineRuntimeModule.PineSettings {
    return this.parseModule(jsText).settings;
  }

  /**
   * Evaluate the pine module against candles, returning PineArtifacts.
   */
  evaluate(
    jsText: string,
    candles: RawCandle[],
    inputOverrides?: Record<string, unknown>,
    runtimeMetadata: PineRuntimeMetadata = {},
  ): PineArtifacts {
    const { pineMain, settings, kind } = this.parseModule(jsText);

    // Apply input overrides to a cloned settings
    const clonedSettings: PineRuntimeModule.PineSettings = {
      indicator: settings.indicator,
      inputs: settings.inputs.map(inp => ({ ...inp })),
      styles: settings.styles.map(s => ({ ...s })),
    };
    if (inputOverrides) {
      for (const inp of clonedSettings.inputs) {
        const key = (inp['key'] ?? inp['title'] ?? '') as string;
        if (key in inputOverrides) {
          inp['value'] = inputOverrides[key];
        }
      }
    }

    // Convert RawCandle → Candle (runtime format)
    const runtimeCandles: PineRuntimeModule.Candle[] = candles.map(c => ({
      time: new Date(c.t).getTime(),
      open: c.o,
      high: c.h,
      low: c.l,
      close: c.c,
      volume: c.v,
    }));

    // Create runtime and run
    const rt = new PineRuntimeModule.PineRuntime(clonedSettings, {
      ...runtimeMetadata,
      timeframe: this.pineTimeframe(runtimeMetadata.timeframe),
      strategyMode: kind === 'strategy',
    });
    const result = rt.run(runtimeCandles, pineMain);

    // Build time lookup: bar index → ISO string
    const barToTime = candles.map(c => c.t);

    // Convert results to trade-viewer format
    return {
      boxes: result.boxes.map(b => this.convertBox(b, barToTime)),
      lines: result.lines.map(l => this.convertLine(l, barToTime)),
      labels: result.labels.map(lb => this.convertLabel(lb, barToTime)),
      plots: this.convertPlots(result.plots, barToTime),
      shapes: this.convertShapes(result.plotShapes, barToTime),
    };
  }

  private pineTimeframe(period?: string): string | undefined {
    if (!period) return undefined;
    const aliases: Record<string, string> = {
      M1: '1', M5: '5', M15: '15', M30: '30',
      H1: '60', H4: '240', D1: '1D', W1: '1W',
      '1H': '60', '4H': '240', D: '1D', W: '1W',
    };
    if (aliases[period]) return aliases[period];
    if (/^[1-9]\d*m$/.test(period)) return period.slice(0, -1);
    if (/^[1-9]\d*(?:D|W)?$/.test(period)) return period;
    throw new Error(`Unsupported chart timeframe: ${period}`);
  }

  private resolveTime(value: number, xloc: string, barToTime: string[]): string {
    if (xloc === 'bar_time') {
      return new Date(value).toISOString();
    }
    // bar_index: clamp to valid range
    const idx = Math.max(0, Math.min(Math.round(value), barToTime.length - 1));
    return barToTime[idx] ?? new Date(0).toISOString();
  }

  private convertBox(b: PineRuntimeModule.BoxDrawing, barToTime: string[]): PineBox {
    return {
      t1: this.resolveTime(b.left, b.xloc, barToTime),
      t2: this.resolveTime(b.right, b.xloc, barToTime),
      top: b.top,
      bottom: b.bottom,
      bgColor: b.bgColor ?? 'transparent',
      borderColor: b.borderColor ?? '#888888',
      borderWidth: b.borderWidth,
    };
  }

  private convertLine(l: PineRuntimeModule.LineDrawing, barToTime: string[]): PineLine {
    return {
      t1: this.resolveTime(l.x1, l.xloc, barToTime),
      t2: this.resolveTime(l.x2, l.xloc, barToTime),
      y1: l.y1,
      y2: l.y2,
      color: l.color ?? '#888888',
      style: l.style,
      width: l.width,
    };
  }

  private convertLabel(lb: PineRuntimeModule.LabelDrawing, barToTime: string[]): PineLabel {
    return {
      t: this.resolveTime(lb.x, lb.xloc, barToTime),
      y: lb.y,
      text: lb.text,
      color: lb.color ?? '#888888',
      textcolor: lb.textColor ?? '#ffffff',
      style: lb.style,
    };
  }

  private convertPlots(
    plots: Record<string, PineRuntimeModule.PlotOutput>,
    barToTime: string[],
  ): Record<string, PinePlot> {
    const result: Record<string, PinePlot> = {};
    for (const [name, plot] of Object.entries(plots)) {
      const data: { time: string; value: number }[] = [];
      for (let i = 0; i < plot.values.length; i++) {
        const v = plot.values[i];
        if (v != null && !isNaN(v)) {
          data.push({ time: barToTime[i] ?? '', value: v });
        }
      }
      result[name] = {
        color: plot.color ?? undefined,
        linewidth: plot.linewidth,
        data,
      };
    }
    return result;
  }

  private convertShapes(
    plotShapes: Record<string, PineRuntimeModule.PlotShapeOutput>,
    barToTime: string[],
  ): PineShape[] {
    const out: PineShape[] = [];
    if (!plotShapes) return out;
    for (const plot of Object.values(plotShapes)) {
      for (const e of plot.entries) {
        const t = barToTime[e.bar];
        if (!t) continue;
        out.push({
          t,
          y: typeof e.value === 'number' ? e.value : 0,
          shape: e.shape,
          location: e.location,
          color: e.color ?? '#ffeb3b',
          text: e.text ?? '',
        });
      }
    }
    return out;
  }
}
