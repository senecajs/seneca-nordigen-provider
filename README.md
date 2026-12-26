![Seneca](http://senecajs.org/files/assets/seneca-logo.png)
> A [Seneca.js](http://senecajs.org) plugin

# @seneca/nordigen-provider

[![npm version](https://img.shields.io/npm/v/@seneca/nordigen-provider.svg)](https://npmjs.com/package/@seneca/nordigen-provider)
[![build](https://github.com/senecajs/seneca-nordigen-provider/actions/workflows/build.yml/badge.svg)](https://github.com/senecajs/seneca-nordigen-provider/actions/workflows/build.yml)
[![Known Vulnerabilities](https://snyk.io/test/github/senecajs/seneca-nordigen-provider/badge.svg)](https://snyk.io/test/github/senecajs/seneca-nordigen-provider)

| ![Voxgig](https://www.voxgig.com/res/img/vgt01r.png) | This open source module is sponsored and supported by [Voxgig](https://www.voxgig.com). |
|---|---|

Provides access to the Nordigen API, now the [GoCardless Bank Account
Data](https://developer.gocardless.com/bank-account-data/quick-start-guide) API,
using the Seneca *provider* convention. Nordigen API entities are
represented as Seneca entities so that they can be accessed using the
Seneca entity API and messages.

## Install

Requires Seneca 4 and Node.js 24 or later.

```sh
$ npm install seneca@^4 @seneca/entity @seneca/provider @seneca/env @seneca/nordigen-provider
```


## Quick Example

```js

// Setup - get the key values (<SECRET>) separately from a vault or
// environment variable.
const seneca = Seneca()
  .use('@seneca/entity')
  // Get API keys using the @seneca/env plugin
  .use('@seneca/env', {
    var: {
      $NORDIGEN_SECRET_ID: String,
      $NORDIGEN_SECRET_KEY: String,
    }
  })
  .use('@seneca/provider', {
    provider: {
      nordigen: {
        keys: {
          secretId: { value: '$NORDIGEN_SECRET_ID' },
          secretKey: { value: '$NORDIGEN_SECRET_KEY' },
        }
      }
    }
  })
  .use('@seneca/nordigen-provider')

await seneca.ready()

// The banks of a country. The country is required.
let list = await seneca.entity('provider/nordigen/institution')
  .list$({ country: 'IE' })

console.log('IE institutions', list)

```

## API client

For the other calls of the API, get the client that the plugin uses. It has
the methods of the `nordigen-node` package:

```js
const nordigen = seneca.export('NordigenProvider/sdk')()

// Ask for access to the accounts of an end user, who opens session.link.
const session = await nordigen.initSession({
  redirectUrl: 'https://example.com/done',
  institutionId: list[0].id,
  referenceId: 'order-1',
})

// Then read the accounts.
const requisition = await nordigen.requisition.getRequisitionById(session.id)
const account = nordigen.account(requisition.accounts[0])
const transactions = await account.getTransactions({ dateFrom: '2026-01-01' })
```

* `institution`: `getInstitutions`, `getInstitutionById`
* `agreement`: `createAgreement`, `getAgreements`, `getAgreementById`,
  `deleteAgreement`, `acceptAgreement`
* `requisition`: `createRequisition`, `getRequisitions`,
  `getRequisitionById`, `deleteRequisition`
* `account(id)`: `getMetadata`, `getDetails`, `getBalances`,
  `getTransactions`
* `initSession`, `request({ endpoint, parameters, method })`,
  `generateToken`, `exchangeToken`, `token`

The client gets an access token when it needs one, and a new one before the
token expires or when the API refuses it. A `token` that you set yourself is
used as it is.

If the API answers with an error, a method resolves to an object with a
`status_code`, and normally a `summary` and a `detail`. If there is no answer,
the method rejects. The keys and the token are not in the errors.

## More Examples

See [test/](test/) for more usage examples.

## Motivation

A [Seneca.js](http://senecajs.org) plugin.

## Support

If you're using this module and need help, you can:

- Post a [github issue](https://github.com/senecajs/seneca-nordigen-provider/issues)
- Tweet to [@senecajs](http://twitter.com/senecajs)
- Ask on the [Gitter](https://gitter.im/senecajs/seneca)

## API

<!--START:options-->


## Options

* `debug` : boolean <i><small>false</small></i>


<!--END:options-->

<!--START:action-list-->


## Action Patterns

* [sys:entity,base:nordigen,cmd:list,name:institution,zone:provider](#-sysentitybasenordigencmdlistnameinstitutionzoneprovider-)
* [sys:provider,get:info,provider:nordigen](#-sysprovidergetinfoprovidernordigen-)


<!--END:action-list-->

<!--START:action-desc-->


## Action Descriptions

### &laquo; `sys:entity,base:nordigen,cmd:list,name:institution,zone:provider` &raquo;

No description provided.



----------
### &laquo; `sys:provider,get:info,provider:nordigen` &raquo;

Get information about the provider.



----------


<!--END:action-desc-->

### Errors

* `no-country`: an institution list needs a country.
* `nordigen-api-fail`: the API answered with an error. This includes keys
  that the API does not accept: the plugin loads with them, and the first
  entity message fails.

## Contributing

The [Senecajs org](https://github.com/senecajs/) encourages open participation. If you feel you can help in any way, be it with documentation, examples, extra testing, or new features please get in touch.

### Running tests

```sh
npm run test
```

Without credentials the tests run against a local mock of the API. To call
the live API, copy `test/local-config-template.js` to
`test/local-config.js` and fill in the keys, or set the environment
variables `NORDIGEN_SECRET_ID` and `NORDIGEN_SECRET_KEY`.

## Background

Part of the [Senecajs org](https://github.com/senecajs/).
