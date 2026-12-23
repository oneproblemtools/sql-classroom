# Ateliq Universal SQL Engine SDK (0.1.0)

This dependency-free ES module is a reusable **planning and conversion** interface, not a database driver. Import `universal-sdk.mjs` in Node ESM or a browser alongside its sibling compatibility modules. No WASM or network service is needed for these planning calls.

```js
import { SDK_VERSION, catalog, capabilities, analyze, plan, convert } from './universal-sdk.mjs';

console.log(analyze('SELECT TOP 2 * FROM Students;'));
console.log(plan('SELECT NVL(Marks,0) FROM Students;', { dialect: 'oracle' }));
console.log(convert('SELECT NVL(NULL,7) FROM DUAL;', {
  from: 'oracle', to: 'postgresql'
}));
```

- `analyze(sql)`: advisory dialect evidence and confidence; `ok:false` on malformed input. Shared SQL may be undetermined, and mixed syntax ambiguous.
- `plan(sql,{dialect})`: one statement or one complete anonymous block, local planning only. `status` is native, translated, emulated, educational, or unsupported. Native means no rewrite, not server-side validation. `requiresRuntime` identifies plans that need guarded SQLite/local execution; never run those as raw SQL.
- `convert(sql,{from,to})`: one statement, two distinct dialects, bounded strict conversion. Returns SQL and route/partial compatibility report, or an unsupported message. Use explicit source dialect when detection is uncertain.
- All return values are ordinary structured data. No call executes SQL, changes a database, or connects to an external server. The SDK is an ESM source interface, not a published NPM package or stable 1.0 API. The application still owns runtime safeguards, authorizer, time limits and persistence.

The documented five dialect subsets are in `UNIVERSAL_ENGINE.md`. Educational PL/SQL and session sequences require the classroom runtime; they cannot be exported as equivalent SQL for another engine. Tests: `node qa/oracle-advanced.test.mjs`, `node qa/cross-dialect.test.mjs`.
