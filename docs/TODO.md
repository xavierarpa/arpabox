# Cockpit readiness and remaining work

Cockpit is not certified for unattended real-money operation. Passing local tests
does not prove broker execution, Pine/TradingView parity, or profitable trading.
This checklist separates implemented behavior from work that still needs evidence.

## Execution architecture

Operate evaluates a Pine strategy's compiled JavaScript inside the Cockpit Node.js
process. The platform adapter routes broker requests through the MT5 bridge and
the connected terminal. Operate does **not** execute the Pine strategy as an MQL5
strategy Expert Advisor inside MT5.

The current MT5 transport is loopback HTTP/TCP to `ArpaBox_Bridge.ex5`, built from
`scripts/platforms/metatrader5/bridge/mql5/ArpaBox_Bridge.mq5`. This EA provides the
broker bridge; it does not contain the Pine trading strategy. The Python bridge
is not part of this Operate execution path. An updated bridge must be compiled
and deployed to each target terminal; local compilation is not deployment.

JavaScript provides a shared runtime across platforms, but it is not automatically
more faithful than MQL5. Both are translations with supported subsets and require
validation. A generated `.js` or `.mq5` file is not proof of semantic equivalence.
Native EA generation and the Operate runner are separate execution paths. Do not
run both against the same account without explicit position-ownership controls.

In Pine, `strategy.entry(..., stop=...)` specifies a stop-entry trigger, not a
protective stop-loss. Protective exits use `strategy.exit(..., stop=...)`. A static
source check cannot prove that a conditional exit will execute or that a broker
will accept its stop price; runtime validation remains necessary.

New Operate sessions compile the selected Pine source at startup rather than
trusting an existing JavaScript file. The recorded source hash identifies that
snapshot; changing the source on disk does not hot-swap a running strategy.

The chosen compatibility direction is to extend the shared JavaScript engine
while preserving the shipped Pine files and their trading rules. Unsupported
constructs remain blocked until their semantics and broker behavior are implemented
and tested. Changing a Pine version header or removing the preflight checks is not
a compatibility fix.

## Verified UI corrections

- [x] Responsive New Session, Edit Risk and Session Report dialogs.
- [x] Report filenames and log paths wrap instead of expanding the modal.
- [x] Missing P&L snapshots display as unavailable rather than fabricated zeroes.
- [x] Report P&L is not labelled account equity, and order events are not presented
  as confirmed fills.
- [x] Stopped and failed sessions remain accessible in Session History.
- [x] Restart notices explain that broker exposure may remain unmanaged; dismissing
  the notice does not hide the history.
- [x] Stop and flatten confirmations distinguish stopping strategy management from
  closing broker exposure.
- [x] Frontend risk validation caps risk per trade at 1%.
- [x] Failed status requests display uncertainty instead of silently showing an
  empty account list, no sessions, or zero unread alerts.

UI validation uses isolated fixtures with broker writes blocked, not a live account.

## Release acceptance still required

- [ ] For each intended `.pine`, review its supported constructs and compare
  closed-bar signals, exits, position state and quantities against an agreed
  reference dataset. Do not substitute a different strategy to obtain a green check.
- [ ] Run an explicitly authorized demo-account acceptance test: connection,
  historical warm-up, entry, broker-confirmed protective stop, modification, exit,
  pending-order cancellation, partial/rejected requests and position reconciliation.
- [ ] Verify currency-aware sizing, minimum lot rejection and slippage assumptions
  for every selected instrument and account currency.
- [ ] Exercise daily loss protection across day rollover, disconnection and process
  restart with actual broker history.
- [ ] Reconcile positions and pending orders after a crash before allowing a new
  session. Stopping a process does not close positions.
- [ ] Configure and test the intended external alert channel with the account owner.
  In-app alerts cannot notify anyone while Cockpit itself is offline.
- [ ] Establish independent process/terminal supervision and an operational recovery
  procedure before unattended deployment.
- [ ] Approve real-money use only after the demo evidence is reviewed. Local UI
  screenshots and mocked broker tests are not that evidence.

## Unfinished product areas

- Autonomous eToro support must not be represented as available until sizing,
  pending-order semantics, position ownership and realized P&L are implemented and
  verified. Account analysis/manual workflows do not imply autonomous support.
- Tester Agent/LLM and Machine Learning modes are disabled placeholders. They still
  need an explicitly chosen provider/model, execution contract and validation;
  they are not part of the Pine runner.
- Native Pine-to-MQL5 generation still contains tuple-unpacking and chart-object
  cleanup TODOs. Native output is not interchangeable with Operate execution.
- The Angular production build currently reports initial-bundle and account-detail
  stylesheet budget warnings. Do not raise budgets merely to hide those warnings.
