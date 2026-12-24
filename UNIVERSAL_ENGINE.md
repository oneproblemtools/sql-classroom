# Ateliq Universal SQL Engine — Turn 2 checkpoint

This branch starts from SQL Classroom v2.3.3. The local SQLite WASM database, existing Oracle translator, storage format, authorizer, recovery and query limits remain unchanged.

## Architecture
- universal-compat.mjs: dependency-free compatibility boundary, five-dialect catalog, advisory lexical analysis, adapter routing, conversion planning and compatibility levels.
- oracle-compat.mjs: existing tested Oracle/SQLite planner and guarded schema emulation.
- engine.mjs: existing WASM execution and storage safeguards; imports the compatibility boundary.
- The standalone planner is pure JavaScript (ES modules). No cloud service or dependency is required.
- SQLite, Oracle, MySQL, PostgreSQL and SQL Server adapters are enabled for their documented subsets. Unsupported forms fail closed. Advisory detection is not a full parser or a claim of semantic equivalence.
- Native/translated/emulated classifications distinguish plans. Partial, educational and unsupported statuses are reserved for later adapters.
- Bidirectional conversion between SQLite and each external dialect covers documented subsets. Direct external-dialect conversion now supports a deliberately bounded subset; see Turn 6. Guarded operations cannot be reduced to unsafe editor text.

## Update and restart
The settings restart action is shown only while a verified update is waiting. New-version cache verification, persisted drafts, live transaction state, pending worker calls, and other scoped app windows must pass before activation. The existing v2.3.3 page must be closed/reopened once to obtain this improved updater. Do not clear browser site storage.

## Next batches
Final release candidate preparation; see RELEASE_CHECKLIST.md. Any non-equivalent features must have explicit limitations, not fabricated success.

Run node qa/build-offline.cjs after modifying application assets. The dedicated universal and restart QA supplement existing Oracle regression tests.

## Turn 2: extended Oracle and Chapter 8
- Added deterministic local Oracle functions with bounded date, string and numeric handling. Direct-only SQLite registration prevents hidden execution inside imported views/triggers. Stored schema, authorizer and original user data format are unchanged.
- Pure translations: NVL2, bounded DECODE, GREATEST/LEAST, non-DISTINCT ordered LISTAGG and simple ROWNUM. Local emulations: TO_DATE/TO_CHAR/TO_NUMBER, ADD_MONTHS, LAST_DAY, MONTHS_BETWEEN, NEXT_DAY, TRUNC, SUBSTR, INSTR, INITCAP, LPAD/RPAD, MOD. Supported forms only; Gregorian/English date models and bounded JavaScript precision, not Oracle NLS or full NUMBER precision.
- Guarded MERGE: one integer-valued target primary key, unique source keys, direct column mappings, atomic UPSERT; unsupported forms rejected.
- Chapter 8 retains 35 SQLite grading reference queries and displays separate formatted Oracle-style versions, including (+), ANY, ALL, NUMBER/VARCHAR2 and DESC. All adaptations are labeled pending source-page verification. No claim of verbatim text before the source is provided.
- Known pending Oracle features: sequences, hierarchical queries, PIVOT, PL/SQL, procedures/packages, administrative/security features, full Oracle type enforcement and regular-expression compatibility. Additional procedural features remain planned for the later advanced batch.
- Oracle references used for semantic checks: https://docs.oracle.com/en/database/oracle/oracle-database/26/sqlrf/ADD_MONTHS.html ; https://docs.oracle.com/en/database/oracle/oracle-database/26/sqlrf/MONTHS_BETWEEN.html ; https://docs.oracle.com/en/database/oracle/oracle-database/19/sqlrf/ROWNUM-Pseudocolumn.html ; https://docs.oracle.com/en/database/oracle/oracle-database/26/sqlrf/MERGE.html .

## Turn 3 · 2.3.6 (development)

- MySQL adapter for selected local DQL/DDL/DML/TCL: common SELECT, joins, AUTO_INCREMENT with integer single-column primary key, INSERT IGNORE, REPLACE, START TRANSACTION, COMMIT/ROLLBACK, guarded TRUNCATE, SHOW TABLES, DESCRIBE, SHOW COLUMNS. Common string, date, conditional and numeric functions. SQLite-to-MySQL conversion covers selected length functions, identifiers and INSERT conflict syntax. Direct Oracle-to-MySQL is not verified.
- Limitations: SQLite affinity, UTF-8 byte lengths, UTC, date types, case/collation, integer allocation and constraint/transaction semantics are not a live MySQL server. SELECT common syntax in Auto retains native SQLite behavior; choose MySQL for dialect-specific semantics (e.g. CONCAT with NULL). Explicitly reject unsupported server administration, session variables, executable comments, delimiter/routines, unsupported table options and ON DUPLICATE KEY UPDATE. No cross-server execution.
- Chapter 8: 82 visually transcribed main-text examples from printed pp. 178–211, normalized horizontal alignment/quote glyphs only. 69 runnable (select or isolated demo), 13 reference-only with prerequisites; all 35 earlier adapted practice examples retained, separately grouped. Printed typos and SQLite limitations are labeled, not silently changed. Review exercises on later pages are outside this catalog.

## Turn 4 - 2.3.7 (development)

- PostgreSQL compatibility adapter: bounded postfix (::) and CAST, ISO typed date/time literals, literal LIKE/ILIKE with wildcard/escape translation, common date/string functions, PostgreSQL outer ORDER BY null defaults, FETCH/LIMIT/OFFSET, SERIAL and GENERATED BY DEFAULT AS IDENTITY on single-column integer primary keys, common data types, ordinary CREATE/ALTER/DROP, local transactions/savepoints, ON CONFLICT and RETURNING, common JOIN/CTE/window/aggregate queries, guarded TRUNCATE. Reverse SQLite conversion handles selected COALESCE, conflict clauses, quoting and AUTOINCREMENT. Automatic detection is conservative; choose PostgreSQL explicitly for shared syntax such as LIKE.
- Local SQLite execution only. No PostgreSQL server, extensions, schemas, dedicated sequences, arrays, JSONB, DISTINCT ON, GENERATE_SERIES, SPLIT_PART, server procedures, roles, COPY, locking, session settings, dollar-quoted bodies or nested comments. Type enforcement, exact decimal/range/coercion, locale/Unicode ILIKE, timestamps/time zones, transaction abort behavior, nested ORDER BY null ordering, trigger/constraint rules, identity allocation and case-sensitive identifiers differ from PostgreSQL. Unsupported forms reject rather than run a misleading translation. Direct Oracle/MySQL-to-PostgreSQL conversion remains pending.
- Semantic references: https://www.postgresql.org/docs/current/datatype-numeric.html ; https://www.postgresql.org/docs/current/functions-datetime.html ; https://www.postgresql.org/docs/current/functions-matching.html .

## Turn 5 - 2.3.8 (development)

- SQL Server / T-SQL adapter for selected TOP (literal count), OFFSET/FETCH, square-bracket identifiers, dbo qualifier, Unicode literals, common local data types, ordinary DQL/DML/DDL, integer IDENTITY(1,1) primary keys, local transactions and named savepoints, common string/date/conversion functions, ordered STRING_AGG, selected OUTPUT (INSERTED for INSERT/UPDATE, DELETED for DELETE), and guarded TRUNCATE. Reverse SQLite conversion supports selected LIMIT, AUTOINCREMENT, IFNULL, binary literals and identifier quoting. Editor mode, conversion/undo, compatibility reporting and offline caching are integrated.
- SQLite execution, not a SQL Server instance. Affinity, coercion, collations, date/time precision and zones, identity allocation/explicit inserts/reset, constraints, transaction semantics and trigger effects can differ. Use CONCAT for ambiguous string +. Unsupported constructs include GO client batches, variables, stored procedures, MERGE, server administration, locks/hints, advanced types, TOP PERCENT/WITH TIES, nested TOP/LIMIT rewrites, OUTPUT INTO, general schema names, and partial or unsafe casts. External-to-external conversion is not yet implemented. Source semantics: https://learn.microsoft.com/en-us/sql/t-sql/functions/datediff-transact-sql .

## Turn 6 - 2.3.9 (development)

- Five-dialect Universal SQL Converter (20 directed pairs): standalone dialog with explicit source/target selectors, editor import, separate original/output, per-statement route and compatibility report, copy and SQL download. No editor mutation, execution, history write or database mutation. Automatic editor dialect switching supports direct external-dialect pairs with undo. Existing broader SQLite adapter preview routes remain available when switching editor modes. Strict standalone conversion validates all distinct pairs.
- Bounded portable DQL/DML: simple SELECT expressions, comparisons, CASE, IN/BETWEEN/LIKE, ordinary joins and grouping, UNION/INTERSECT/EXCEPT (where supported), selected null/string/aggregate/numeric functions, simple literal outer row limits, single-row INSERT VALUES, simple UPDATE/DELETE. The grammar gate and local pivot round-trip reject unsupported constructs rather than forwarding arbitrary dialect syntax. DDL preserves source type lengths and precision for bounded integer, decimal and character columns; common simple constraints, CREATE TABLE, ALTER ADD/DROP COLUMN and DROP TABLE. Named or advanced schemas, type enforcement, identity migration, routines, triggers, advanced date/time functions, casts, vendor-specific and guarded operations remain outside strict conversion.
- A partial compatibility report is intentional: local equivalence tests are not real Oracle/MySQL/PostgreSQL/SQL Server execution. Explicit NULLS ordering is rejected for MySQL/T-SQL; implicit ordering can differ. SQL versions, collation, identifiers, empty strings/nulls, lengths, numeric coercions, constraints and transactions differ. Review all SQL before running it on another server. Mixed dialect clues fail closed; choose the source explicitly for common SQL. No automatic data/schema transfer or server connection.

## Turn 7 - 2.3.10 (development)

- Dependency-free public planning SDK: universal-sdk.mjs (version 0.1.0). Catalog/capabilities, advisory analysis, single-statement planning, strict conversion with structured statuses and unsupported messages. SDK_GUIDE.md documents API and limitations. Source module only (not a published package or database driver).
- Advanced Oracle: bounded CONNECT BY LEVEL <= 1..10000 translated into a recursive CTE; guarded null-root integer unique-ID parent-child hierarchy with one PRIOR equality and explicit output columns; one grouping column PIVOT with simple SUM/AVG/MIN/MAX/COUNT and named nonempty literal values; UNPIVOT compatible measures with named text labels and optional INCLUDE/EXCLUDE NULLS. No arbitrary roots, ORDER SIBLINGS, paths, dynamic pivot, schema migration or general hierarchy semantics. SQLite affinity/collation and result limits apply.
- Session-only sequences (explicitly Educational): CREATE/DROP SEQUENCE, positive safe-integer START WITH / INCREMENT BY, SELECT seq.NEXTVAL/CURRVAL FROM DUAL, max 64 per local database object. CURRVAL requires NEXTVAL; sequence values do not roll back. No persistent definitions/state, no export, no DML NEXTVAL, no cache/cycle/security; reload/database replacement clears session sequences. Create/drop inside transactions refused.
- Educational read-only anonymous PL/SQL interpreter, full block parsed before evaluation. NUMBER, INTEGER, PLS_INTEGER, VARCHAR2, BOOLEAN, assignment, IF/ELSIF/ELSE, FOR/REVERSE, WHILE, DBMS_OUTPUT.PUT_LINE and selected arithmetic/string/null expressions. No SQL access, SELECT INTO, procedures/packages, dynamic SQL, exceptions, DML/DDL or transactions in blocks. Bounded 30,000 steps, 10,000 loop iterations, 500 output lines. No evaluation of arbitrary JavaScript. Result labels distinguish local educational output from executed SQLite SQL; converter refuses runtime-only plans. Native Auto remains native-first.

## Turn 8 - v2.4.0 release candidate

- Prepared cohesive release version, user/SDK/upgrade documentation and actual published-baseline migration acceptance test. The candidate remains isolated from main pending owner review and publication. The deployed v2.3.3 updater requires finishing transactions, saving work, closing all old windows and reopening; v2.4.0 supports the guarded in-app restart action. See RELEASE_CHECKLIST.md.
