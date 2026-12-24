# v2.4.1 release — deployment checklist

## Release scope

Candidate branch: `universal-engine-release-final`. Published baseline when prepared: `main` at `27a66f5962dd49367328439b8b57a692a9e8f9ad` (v2.3.3). No change to the production branch or existing browser databases is required to test the candidate.

All supported SQL dialects use the local SQLite engine, not Oracle/MySQL/PostgreSQL/SQL Server servers. Advanced procedural education, session sequences, SQL translation and direct cross-dialect conversion have bounded support. Actual live external server equivalence and physical device installation are not certified. Persistent Oracle sequences, unrestricted PL/SQL/stored routines, full DCL/server administration, and complete SQL grammar parity remain out of scope.

## Verify before merging

- Run `node qa/build-offline.cjs --check` and `git diff --check`; all exact cached assets must match the generated service worker manifest.
- Run compatibility, Chapter 8, Assistant, conversion, advanced Oracle, native SQL, workspace, recovery, installation and offline UI tests.
- Run `node qa/update-restart.test.cjs` for transaction/open-window/unsaved-editor/incomplete-cache guards.
- Run `node qa/release-upgrade.test.cjs` using the actual v2.3.3 Git tree and a disposable browser profile. It verifies both original and independent workspace data/drafts, verified update activation, integrity and offline T-SQL execution. The baseline commit must be available locally.
- Trigger the Cross-platform PWA acceptance workflow on the candidate branch. Chromium desktop/Pixel 7 and WebKit desktop/iPhone 13 are browser automation profiles, not physical devices. Check CI before publication.
- Review the compatibility guides and Chapter 8 labels. The transcribed examples are from supplied main-text pages; not a claim of complete textbook reproduction or all exercises.

## Local acceptance evidence

- Windows, Edge/Chromium automation: 1,371 unit/reference checks passed; 1,179 browser checks passed across suites (including 432 desktop and 432 Pixel 7 emulated checks, 125 Chapter 8 checks, and 16 update/restart/migration checks). Counts include repeated checks across profiles, not unique SQL features.
- All 57 exact offline asset hashes passed. Legacy Oracle and responsive UI acceptance tests were updated for the current assistant wording, settings controls and intentional non-sticky mobile mode navigation; both passed.
- macOS/WebKit and iPhone 13 browser automation require the GitHub Actions gate. No physical-device or real external DB server certification.

## Publication (requires owner approval)

1. Verify the current remote main SHA and candidate SHA. Open a pull request against main, review differences and test runs. Do not overwrite unrelated changes or force-push.
2. Merge only after approval and green acceptance gates; let GitHub Pages publish from the configured source. Check the deployed HTML release number and exact cached-asset integrity. If web assets are not deployed consistently, stop and correct them.
3. Keep the previous release commit reachable. Do not publish a native Windows ZIP unless that separate edition has been rebuilt and tested.
4. For a user on v2.3.3: finish any open transaction, save work, wait for the update, close all app windows, reopen, confirm v2.4.1 and Offline cache ready. Verify saved workspaces/drafts. Do not clear storage, uninstall the PWA or import a replacement database as an update step.
5. If rollback is necessary, use a reviewed revert/forward fix with a coherent asset manifest and verify offline data; do not erase user data or force-reset main.

The branch and local/CI test evidence are the release candidate deliverables. Production publication is a separate owner-authorized decision.

The v2.4.1 follow-up simplifies native installation, device-specific fallback and direct verified updates. Re-run the acceptance gates on the latest commit; earlier test counts refer to v2.4.0.

Latest v2.4.1 local acceptance: 999 browser checks passed, including the direct install simulation, all update guards, real migration, desktop and Pixel 7 regression; all 57 offline asset hashes verified.

CI follow-up: the assistant close action now restores focus synchronously; regression explicitly checks that a queued close event cannot steal editor focus. WebKit offline suites stop the local origin and independently verify that it is unreachable before reloading from the service worker; Chromium continues to use browser offline emulation. No offline assertions or jobs were removed.

Focus regression reproduced before fix and passed afterward; 37 Assistant browser checks and 125 Chapter 8 checks passed locally.

## Completed publication

- Approved [PR #1](https://github.com/oneproblemtools/sql-classroom/pull/1), tested candidate `5ea93e7b69bf48f1705ca22f5933879fec7b1cf5` merged into main at `ad0a478567e9615031cf6710403a07b60db1bb01`.
- [Final CI run](https://github.com/oneproblemtools/sql-classroom/actions/runs/51545800615): all 6 jobs passed after rerunning the two macOS runner-queue cancellations. No acceptance tests removed.
- GitHub Pages build status built; v2.4.1 HTML, service worker and all 57 exact deployed asset hashes matched. Live 432 desktop browser acceptance checks passed, including offline reload, local SQL execution and grading.
- Publication is complete at https://oneproblemtools.github.io/sql-classroom/. The legacy portable Windows ZIP is intentionally not replaced.
