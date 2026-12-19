---
name: english-only-codebase
description: >
  ALWAYS ACTIVE. Keep all repository artifacts produced during coding in English.
  The user may write prompts in Spanish, but code, identifiers, comments, tests,
  logs, configuration keys, frontend copy, and documentation created as part of
  implementation work must stay in English unless localization is explicitly requested.
applyTo: '**'
---

# English-Only Codebase

- The user may communicate in Spanish, but every code change must be written in English.
- Use English for identifiers, function and variable names, class names, filenames, test names, comments, and commit-style text written into files.
- Use English for frontend UI copy, labels, placeholders, tooltips, validation messages, alerts, and empty states unless the task is explicitly about localization or translations.
- Use English for log messages, error messages, configuration keys, sample data, fixtures, and inline documentation added during implementation.
- If a file already contains non-English text, do not extend that pattern by default. Normalize new additions to English unless the file exists specifically for translated or localized content.
- If the user explicitly asks for multilingual or localized output, follow that request only in the files and strings that are part of that localization work.