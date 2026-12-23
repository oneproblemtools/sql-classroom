# Ateliq Universal SQL Engine — Turn 1 checkpoint

This branch starts from SQL Classroom v2.3.3. The local SQLite WASM database, existing Oracle translator, storage format, authorizer, recovery and query limits remain unchanged.

## Architecture
- universal-compat.mjs: dependency-free compatibility boundary, five-dialect catalog, advisory lexical analysis, adapter routing, conversion planning and compatibility levels.
- oracle-compat.mjs: existing tested Oracle/SQLite planner and guarded schema emulation.
- engine.mjs: existing WASM execution and storage safeguards; imports the compatibility boundary.
- The standalone planner is pure JavaScript (ES modules). No cloud service or dependency is required.
- SQLite and Oracle are enabled. MySQL, PostgreSQL and SQL Server are explicitly pending and rejected, not simulated silently. Advisory detection is not a full parser or a claim of semantic equivalence.
- Native/translated/emulated classifications distinguish plans. Partial, educational and unsupported statuses are reserved for later adapters.
- Cross-dialect conversion is verified only for SQLite/Oracle today. Guarded operations cannot be reduced to unsafe editor text.

## Update and restart
The settings restart action is shown only while a verified update is waiting. New-version cache verification, persisted drafts, live transaction state, pending worker calls, and other scoped app windows must pass before activation. The existing v2.3.3 page must be closed/reopened once to obtain this improved updater. Do not clear browser site storage.

## Next batches
Oracle expansion; MySQL; PostgreSQL; SQL Server; cross-dialect converter; SDK and procedural emulation; final consolidated regression/release. Any non-equivalent features must have explicit limitations, not fabricated success.

Run node qa/build-offline.cjs after modifying application assets. The dedicated universal and restart QA supplement existing Oracle regression tests.
