# Changes

## 1.0.0 2026-12-25

First entry of this change log. Earlier versions are on npm and in the git
history.

* Seneca 4: the peer dependency is `seneca` `^4.0.0` (was `>=3`). Seneca 3
  users stay on `@seneca/nordigen-provider@0.5`.
* The entity peer is `@seneca/entity` `^29.0.0` instead of `seneca-entity`.
  The other peers are `@seneca/provider` `^5.0.0` and `@seneca/env` `^0.6.0`,
  which is now optional: the plugin itself does not use it.
* The `seneca-promisify` peer dependency is removed. Seneca 4 has promises
  built in; do not call `use('promisify')` (D4).
* Node.js 24 or later (`engines.node` `>=24`, was `>=16`).
* `nordigen-node` is 1.4.1 (was 1.1.1). Nordigen is now GoCardless Bank
  Account Data, and the SDK calls `https://bankaccountdata.gocardless.com/api/v2`
  (was `https://ob.nordigen.com/api/v2`). The message
  `sys:provider,provider:nordigen,get:info` returns the new `sdk.version` and
  `sdk.baseUrl`.
* A method that you call on the exported SDK (`NordigenProvider/sdk`) now
  rejects when the API answers with an HTTP error, because the new SDK does.
  Before, it resolved to an object with a `status_code`. That error holds the
  request, with the secret key or the access token, so do not log it.
* The entity messages behave as before. An API error is still
  `nordigen-api-fail`, and keys that the API refuses still do not stop the
  plugin from loading. The plugin never passes on the SDK error itself.
* `nordigen-loader.js` is removed from the package. The SDK now has a CommonJS
  build, so the plugin loads it with `require`.
* Tests: without credentials all tests run against a local mock of the API
  (they needed live credentials before). With `test/local-config.js`, or the
  environment variables `NORDIGEN_SECRET_ID` and `NORDIGEN_SECRET_KEY`, they
  call the live API. Live calls were not tested on Seneca 4.
* devDependencies: `seneca` `^4.0.0`, `@seneca/entity` `^29.0.0`,
  `@seneca/env` `^0.6.0`, `@seneca/provider` `^5.0.0`, `seneca-msg-test`
  `^5.0.0`, `@seneca/doc` `^9.0.0`, `typescript` `^5.9.3` and `@types/node`
  `^24`.
* README: Seneca 4 install line, plugins loaded by full name, and the error
  codes. `npm run doc` writes only the options and action sections now; it
  replaced the example too.
* `repository.url` uses `git+https`, `publishConfig` sets public access, and
  the package includes `CHANGES.md`.
* Tests run on the Node.js test runner (`node:test`) with
  `node:assert/strict` instead of jest 29. The tests stay in TypeScript:
  `npm test` compiles them with `src/` into `dist-test/` (`tsc -p test`,
  ignored by git) and runs them. `npm test` prints a coverage report of
  `src/`, as jest did, with no threshold. `test-nocov` runs the tests without
  it. jest, `@types/jest`, esbuild, esbuild-jest, `jest.config.js`, the
  `test-watch` script and the committed `coverage` folder are removed. The
  repository has an `.nvmrc` that selects Node.js 24.
