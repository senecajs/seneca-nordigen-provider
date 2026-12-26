/* Copyright © 2022-2023 Seneca Project Contributors, MIT License. */

import { describe, test, before, after, beforeEach, mock } from 'node:test'
import assert from 'node:assert/strict'

import * as Fs from 'fs'
import * as Http from 'http'
import * as Path from 'path'

const Seneca = require('seneca')
const SenecaMsgTest = require('seneca-msg-test')

import NordigenProvider from '../src/nordigen-provider'
import NordigenProviderDoc from '../src/NordigenProvider-doc'

// npm test runs this file compiled, from dist-test/test. The fixture files
// stay in test/.
const TEST_DIR = Path.join(__dirname, '..', '..', 'test')

const BasicMessages = require(Path.join(TEST_DIR, 'basic.messages.js'))

const API_HOST = 'bankaccountdata.gocardless.com'


// Live tests call the Nordigen (GoCardless Bank Account Data) API. They need
// test/local-config.js (see local-config-template.js), or the environment
// variables NORDIGEN_SECRET_ID and NORDIGEN_SECRET_KEY. Without them the same
// tests run against a local mock of the API, and the env plugin gets dummy
// values.
const ENV_VARS = ['NORDIGEN_SECRET_ID', 'NORDIGEN_SECRET_KEY']

const LIVE = Fs.existsSync(TEST_DIR + '/local-config.js') ||
  ENV_VARS.every((n) => !!process.env[n])

const TEST_SECRET_ID = 'test-secret-id'
const TEST_SECRET_KEY = 'test-secret-key'
const TEST_TOKEN = 'test-access-token'

if (!LIVE) {
  process.env.NORDIGEN_SECRET_ID = TEST_SECRET_ID
  process.env.NORDIGEN_SECRET_KEY = TEST_SECRET_KEY
}


let api: MockApi | null = null

before(async () => {
  if (!LIVE) {
    api = await makeMockApi()
  }
})

beforeEach(() => {
  if (api) {
    api.reset()
  }
})

after(async () => {
  if (api) {
    await api.close()
  }
})


describe('nordigen-provider', () => {

  test('happy', async () => {
    assert.notEqual(NordigenProvider, undefined)
    assert.notEqual(NordigenProviderDoc, undefined)

    const seneca = await makeSeneca()
    let sdk = seneca.export('NordigenProvider/sdk')()
    assert.equal(sdk.baseUrl, 'https://' + API_HOST + '/api/v2')

    assert.partialDeepStrictEqual(
      await seneca.post('sys:provider,provider:nordigen,get:info'), {
        ok: true,
        name: 'nordigen',
      })

    await seneca.close()
  })


  test('messages', async () => {
    const seneca = await makeSeneca()
    await (SenecaMsgTest(seneca, BasicMessages)())
    await seneca.close()
  })


  test('institution-list', async () => {
    const seneca = await makeSeneca()
    const list = await seneca.entity("provider/nordigen/institution").list$({
      country: 'IE'
    })

    // console.log(list)

    assert.ok(list.length > 0)

    if (api) {
      assert.deepEqual(list.map((inst: any) => inst.canon$()), [
        'provider/nordigen/institution',
        'provider/nordigen/institution',
      ])
      assert.deepEqual(list.map((inst: any) => inst.data$(false)), INSTITUTIONS)

      // The keys of the provider make an access token, when the plugin
      // loads, and the token goes with each API call.
      assert.deepEqual(api.calls, [
        {
          method: 'POST',
          url: '/api/v2/token/new/',
          auth: undefined,
          body: { secret_key: TEST_SECRET_KEY, secret_id: TEST_SECRET_ID },
        },
        {
          method: 'GET',
          url: '/api/v2/institutions/?country=IE',
          auth: 'Bearer ' + TEST_TOKEN,
          body: undefined,
        },
      ])
    }

    await seneca.close()
  })


  test('no-country', async () => {
    const seneca = await makeSeneca()
    const institution = seneca.entity('provider/nordigen/institution')

    await assert.rejects(institution.list$(), { code: 'no-country' })

    if (api) {
      assert.equal(api.calls.length, 1)
    }

    await seneca.close()
  })


  test('api-error', async (t) => {
    if (!api) return t.skip('needs the mock API')

    const seneca = await makeSeneca()

    api.answer = { status: 400, body: { status_code: 400, summary: 'Bad' } }

    await assert.rejects(
      seneca.entity('provider/nordigen/institution').list$({ country: 'ZZ' }),
      (err: any) => {
        assert.equal(err.code, 'nordigen-api-fail')
        assert.partialDeepStrictEqual(err.details, {
          section: 'institution',
          q: { country: 'ZZ' }
        })
        assertNoSecret(err)
        return true
      })

    await seneca.close()
  })


  test('api-down', async (t) => {
    if (!api) return t.skip('needs the mock API')

    const seneca = await makeSeneca()

    api.answer = 'hangup'

    await assert.rejects(
      seneca.entity('provider/nordigen/institution').list$({ country: 'IE' }),
      (err: any) => {
        assert.equal(err.code, 'UND_ERR_SOCKET')
        assertNoSecret(err)
        return true
      })

    await seneca.close()
  })


  test('bad-keys', async (t) => {
    if (!api) return t.skip('needs the mock API')

    // The API refuses the keys. The plugin loads, and the first entity
    // message fails.
    api.answer = { status: 401, body: { status_code: 401, summary: 'No' } }

    const seneca = await makeSeneca()

    assert.partialDeepStrictEqual(
      await seneca.post('sys:provider,provider:nordigen,get:info'),
      { ok: true })

    await assert.rejects(
      seneca.entity('provider/nordigen/institution').list$({ country: 'IE' }),
      { code: 'nordigen-api-fail' })

    // There is no token, so the institutions are not asked for.
    assert.deepEqual(api.calls.map((call) => call.url),
      ['/api/v2/token/new/', '/api/v2/token/new/'])

    // The plugin recovers when the API accepts the keys.
    api.answer = null
    const list = await seneca.entity('provider/nordigen/institution')
      .list$({ country: 'IE' })
    assert.equal(list.length, 2)

    await seneca.close()
  })


  test('token-expired', async (t) => {
    if (!api) return t.skip('needs the mock API')

    const seneca = await makeSeneca()
    const institution = seneca.entity('provider/nordigen/institution')

    // The API no longer accepts the token of the plugin. The message gets a
    // new one.
    api.token = TEST_TOKEN + '-2'
    assert.equal((await institution.list$({ country: 'IE' })).length, 2)

    assert.deepEqual(api.calls.map((call) => [call.url, call.auth]), [
      ['/api/v2/token/new/', undefined],
      ['/api/v2/institutions/?country=IE', 'Bearer ' + TEST_TOKEN],
      ['/api/v2/token/new/', undefined],
      ['/api/v2/institutions/?country=IE', 'Bearer ' + TEST_TOKEN + '-2'],
    ])

    await seneca.close()
  })


  test('load-fail', async (t) => {
    if (!api) return t.skip('needs the mock API')

    // Without an API the plugin does not load.
    api.answer = 'hangup'

    const err: any = await new Promise((resolve) => {
      makeInstance({ log: 'silent', system: { exit: () => { } } })
        .error((err: any) => resolve(err))
    })

    assert.equal(err.code, 'plugin_init')
    assert.equal(err.details.plugin_error,
      'Nordigen API request failed: other side closed')

    // The error has the plugin definition, with the client in its shared
    // data.
    assert.notEqual(err.details.shared.sdk, undefined)
    assertNoSecret(err)
  })

})


function makeInstance(options: any = {}) {
  return Seneca({ legacy: false, ...options })
    .test()
    .use('@seneca/entity')
    .use('@seneca/env', {
      // debug: true,
      file: [TEST_DIR + '/local-config.js;?'],
      var: {
        NORDIGEN_SECRET_ID: String,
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
    .use(NordigenProvider)
}


async function makeSeneca() {
  return makeInstance().ready()
}


function assertNoSecret(err: any) {
  const text = require('util').inspect(err, { depth: null, showHidden: true })
  for (const secret of [TEST_SECRET_ID, TEST_SECRET_KEY, TEST_TOKEN]) {
    assert.ok(!text.includes(secret), 'the error holds ' + secret)
  }
}


const INSTITUTIONS = [
  {
    id: 'MOCK_BANK_AAAAIE2D',
    name: 'Mock Bank',
    bic: 'AAAAIE2D',
    transaction_total_days: '90',
    countries: ['IE'],
    logo: 'https://example.com/mock-bank.png',
  },
  {
    id: 'MOCK_CREDIT_UNION_BBBBIE2D',
    name: 'Mock Credit Union',
    bic: 'BBBBIE2D',
    transaction_total_days: '730',
    countries: ['GB', 'IE'],
    logo: 'https://example.com/mock-credit-union.png',
  },
]


type MockCall = {
  method?: string
  url?: string
  auth?: string
  body: any
}

type MockApi = {
  calls: MockCall[]
  // The token that the API gives out and accepts.
  token: string
  // Replaces every answer: a response, or the end of the connection.
  answer: null | 'hangup' | { status: number, body: any }
  reset: () => void
  close: () => Promise<void>
}


// A local stand-in for the two API calls that the plugin makes: POST
// token/new and GET institutions. Requests to the address of the API go to
// the local server instead.
async function makeMockApi(): Promise<MockApi> {
  const api: MockApi = {
    calls: [],
    token: TEST_TOKEN,
    answer: null,
    reset: () => {
      api.calls = []
      api.token = TEST_TOKEN
      api.answer = null
    },
    close: () => new Promise<void>((resolve) => {
      mock.restoreAll()
      server.closeAllConnections()
      server.close(() => resolve())
    })
  }

  const server = Http.createServer((req, res) => {
    let body = ''
    req.on('data', (chunk) => body += chunk)
    req.on('end', () => {
      api.calls.push({
        method: req.method,
        url: req.url,
        auth: req.headers.authorization,
        body: '' === body ? undefined : JSON.parse(body),
      })

      if ('hangup' === api.answer) {
        return req.socket.destroy()
      }

      const url = new URL(req.url || '/', 'https://' + API_HOST)
      const call = req.method + ' ' + url.pathname

      let status = 200
      let out: any

      if (api.answer) {
        status = api.answer.status
        out = api.answer.body
      }
      else if ('POST /api/v2/token/new/' === call) {
        out = {
          access: api.token,
          access_expires: 86400,
          refresh: 'test-refresh-token',
          refresh_expires: 2592000,
        }
      }
      else if ('Bearer ' + api.token !== req.headers.authorization) {
        status = 401
        out = { status_code: 401, summary: 'Invalid token' }
      }
      else if ('GET /api/v2/institutions/' === call) {
        const country = url.searchParams.get('country') || ''
        out = INSTITUTIONS.filter((inst) => inst.countries.includes(country))
      }
      else {
        status = 404
        out = { status_code: 404, summary: 'Not found.' }
      }

      res.writeHead(status, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify(out))
    })
  })

  await new Promise<void>((resolve) =>
    server.listen(0, '127.0.0.1', () => resolve()))

  const { port } = server.address() as { port: number }

  const fetch = globalThis.fetch
  mock.method(globalThis, 'fetch', (url: URL, options: any) => {
    assert.equal(url.origin, 'https://' + API_HOST)
    return fetch(`http://127.0.0.1:${port}${url.pathname}${url.search}`, options)
  })

  return api
}
