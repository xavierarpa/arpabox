## Complete Pipeline Reference

```
                     SOURCE                              TRANSPILER                        ENGINE                           SERIALIZATION                            RENDERING
                   ┌──────┐                            ┌───────────┐                    ┌─────────┐                       ┌──────────────┐                        ┌───────────┐
                   │ .pine │                            │  pine2py  │                    │ PineEng │                       │   runner.py  │                        │ visualize │
                   │ files │                            │  codegen  │                    │  .run() │                       │              │                        │  .py      │
                   └───┬───┘                            └─────┬─────┘                    └────┬────┘                       └──────┬───────┘                        └─────┬─────┘
                       │                                      │                               │                                  │                                      │
    ┌──────────────────┼──────────────────────────────────────┼───────────────────────────────┼──────────────────────────────────┼──────────────────────────────────────┼──────────┐
    │                  │                                      │                               │                                  │                                      │          │
    │ BoxEngine.pine ──┤                                      │                               │                                  │                                      │          │
    │ MA.pine ─────────┤ (pines2pine merger)                  │                               │                                  │                                      │          │
    │                  │                                      │                               │                                  │                                      │          │
    │                  ▼                                      │                               │                                  │                                      │          │
    │   ArpaBox_Indicator.pine ──────────────────────────────►│                               │                                  │                                      │          │
    │   (merged, one file)                                    │                               │                                  │                                      │          │
    │                                                         │                               │                                  │                                      │          │
    │   input.bool(true, "Enable", group=GRP_BOX)            │  parser → AST                 │                                  │                                      │          │
    │   box.new(time[lb], top, time, bottom, ...)             │  AST → Python                 │                                  │                                      │          │
    │                                                         │  extract_settings(AST)        │                                  │                                      │          │
    │                                                         │                               │                                  │                                      │          │
    │                                                         ▼                               │                                  │                                      │          │
    │                               ArpaBox_Indicator.py ────────────────────────────────────►│                                  │                                      │          │
    │                               + PINE_SETTINGS dict                                      │                                  │                                      │          │
    │                                                                                         │                                  │                                      │          │
    │                                                          ┌─ PineRuntime(inputs) ◄───────┤                                  │                                      │          │
    │                                                          │  .feed_bar(o,h,l,c,v,t)      │                                  │                                      │          │
    │                                                          │  pine_main(rt)  × N bars     │                                  │                                      │          │
    │                                                          │                              │                                  │                                      │          │
    │                                                          │  rt.boxes → [BoxArtifact]    │                                  │                                      │          │
    │                                                          │  rt.lines → [LineArtifact]   │  PineResult ────────────────────►│                                      │          │
    │                                                          │  rt.labels → [LabelArtifact] │  .boxes, .lines, .labels, .plots │                                      │          │
    │                                                          │  rt.plots → {title: [...]}   │                                  │                                      │          │
    │                                                          └──────────────────────────────┘                                  │                                      │          │
    │                                                                                                                            │                                      │          │
    │                                                                                                                            ▼                                      │          │
    │                                                                                              ┌─ pine_artifacts.json ──────────────────────────────────────────────►│          │
    │                                                                                              │  {"boxes":[...], "lines":[...], "labels":[...], "plots":{...}}      │          │
    │                                                                                              │                                                                    │          │
    │                                                                                              ├─ pine_settings.json ───────────────────────────────────────────────►│          │
    │                                                                                              │  {"indicator":"...", "inputs":[...], "styles":[...]}                │          │
    │                                                                                              └────────────────────────────────────────────────────────────────────┘          │
    │                                                                                                                                                                   │          │
    │                                                                                                                                                                   ▼          │
    │                                                                                                                                                     charts.html              │
    │                                                                                                                                                     ┌──────────────────────┐ │
    │                                                                                                                                                     │ const tvPine = {...} │ │
    │                                                                                                                                                     │ const tvPineSettings │ │
    │                                                                                                                                                     │                      │ │
    │                                                                                                                                                     │ tvShowTrade(idx):    │ │
    │                                                                                                                                                     │  ├ boxes → PineBox   │ │
    │                                                                                                                                                     │  │  Primitive         │ │
    │                                                                                                                                                     │  ├ lines → PineLine  │ │
    │                                                                                                                                                     │  │  Primitive         │ │
    │                                                                                                                                                     │  ├ labels → PineLbl  │ │
    │                                                                                                                                                     │  │  Primitive         │ │
    │                                                                                                                                                     │  └ plots → LineSeries│ │
    │                                                                                                                                                     │                      │ │
    │                                                                                                                                                     │ Pine Settings Modal: │ │
    │                                                                                                                                                     │  tvPineTab('inputs') │ │
    │                                                                                                                                                     │  groups by .group    │ │
    │                                                                                                                                                     └──────────────────────┘ │
    └──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────┘
```