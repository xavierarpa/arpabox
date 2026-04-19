---
name: todo-tracking
description: >
  ALWAYS ACTIVE. Track all pending work in TODO.md so nothing slips through the cracks.
applyTo: '**'
---

# TODO Tracking

## Rules

1. **If something is left incomplete, add it to `TODO.md`.**
   Whenever you identify work that is not done — skipped steps, known limitations, deferred fixes, stubbed implementations, unfinished features — append a `- [ ]` entry to the appropriate section in `TODO.md`.

2. **When a TODO item is completed, remove it.**
   After finishing a task that has a corresponding entry in `TODO.md`, delete that line (or the multi-line block). Do not mark it `[x]` — just remove it. The file should only contain pending work.

3. **Be proactive.** Don't wait to be asked. If during implementation you notice something is incomplete, missing, or deferred, add it immediately. The user should never have to wonder "what's still pending?"

4. **Use the existing sections.** Place entries under the section that fits best (`Priority`, `Bugs / Incomplete`, `Testing`, `CI/CD`, `Future Improvements`, `Trade Viewer`, etc.). Create a new section only if none of the existing ones apply.

5. **Keep entries concise but specific.** Include the affected path or module in parentheses so the item is actionable later. Example:
   ```
   - [ ] Handle pagination in account list endpoint (`cockpit/backend/src/api/accounts.ts`)
   ```

6. **One item per concern.** Don't bundle unrelated work into a single bullet.
