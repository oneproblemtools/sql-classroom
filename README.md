# SQL Classroom by Ateliq — v2.4.1 release candidate

Learn SQL from the first SELECT to advanced queries, completely offline after the app files have been verified. The live student app is at https://oneproblemtools.github.io/sql-classroom/; this development branch is the prepared **v2.4.1 candidate**, not the currently published version.

## What's included

- Five local dialect modes: SQLite, Oracle, MySQL, PostgreSQL and Microsoft SQL Server. The underlying execution engine remains SQLite WASM; each external dialect has a documented supported subset.
- Universal SQL Converter: 20 directed dialect pairs, independent preview, compatibility notes, copy/download and editor conversion with undo. Conversion does not execute SQL.
- Chapter 8: main-text examples transcribed from the supplied textbook pages, separately labeled corrected/runnable and SQLite grading references; 35 adapted practice examples retained.
- 62 guided lessons, 86 exercises, local practice databases, assessments, teacher tools, ER diagrams, query editor and an offline bilingual SQL Assistant with 220 DBMS/SQL concepts.
- Selected Oracle advanced queries and educational session sequences/anonymous PL/SQL. The public planning SDK is a dependency-free ESM source interface, not an external database driver or published package.

## Guides

- [Oracle compatibility and advanced practice](Oracle_Compatibility_Guide.html)
- [Universal Engine support, architecture and limitations](UNIVERSAL_ENGINE.md)
- [Reusable SDK guide](SDK_GUIDE.md)
- [Release checklist and upgrade instructions](RELEASE_CHECKLIST.md)
- [Student guide PDF (core workspace)](SQL_Classroom_Student_Guide.pdf)
- [Interactive manual v2.1 (historical core workspace)](https://github.com/oneproblemtools/sql-classroom/releases/download/v2.1.0/SQL_Classroom_v2.1.0_Interactive_Manual.html)

## Install and update

Use the installable web app on supported Windows, macOS, Linux, Android and iOS browsers, or open a normal browser tab. Wait for **Offline cache ready** before disconnecting. No database server or account is required. Legacy Windows portable ZIP packages are separate editions and do not contain this candidate engine.

When moving from the published v2.3.3, finish transactions, save/export important work, wait for the verified update, close all SQL Classroom windows and reopen. On the new version, Settings can perform a transaction-safe verified Update & restart. Never clear site data to update. Data is local to each browser/profile and separate from native portable editions.

## Keyboard shortcuts

Ctrl+Space: suggestions; arrows: navigate; Enter/Tab: insert; Esc: close; Ctrl+Enter: execute; Ctrl+M: switch Tab indentation/focus behaviour.

Prepared by Muhammad Asif. Developed by Ateliq.

### Simple installation and updates

Click **Install app** once. Supported browsers open their native install prompt; other browsers show two steps for the detected device. Installed mode hides the install action. Click **Update now** when available: the app verifies files and safely saves drafts before reloading. Finish open transactions and close other app windows if requested. No reinstall or clearing site data is needed.
