/* Copyright © 2026 Seneca Project Contributors, MIT License. */

import { describe, test, beforeEach, afterEach, mock } from 'node:test'
import assert from 'node:assert/strict'
import { inspect } from 'node:util'

import { NordigenClient } from '../src/nordigen-client'

const BASE_URL = 'https://bankaccountdata.gocardless.com/api/v2'
const DAY = 24 * 60 * 60 * 1000

const SECRETS = {
  secretId: 'test-secret-id',
  secretKey: 'test-secret-key',
}

type Call = {
  method: string
  path: string
  auth?: string
  body?: any
}

type Answer = (call: Call) => Response | undefined


// Every request goes to answer, and is recorded. If answer has nothing to say,
// token/new gives token-1, token-2 and so on, and other calls an empty object.
let calls: Call[] = []
let answer: Answer = () => undefined
let tokens = 0


describe('nordigen-client', () => {

  beforeEach(() => {
    calls = []
    answer = () => undefined
    tokens = 0

    mock.method(globalThis, 'fetch', async (url: URL, options: any) => {
      assert.ok(url.href.startsWith(BASE_URL + '/'), url.href)
      assert.equal(options.headers.accept, 'application/json')
      assert.equal(options.headers['content-type'],
        options.body ? 'application/json' : undefined)

      const call: Call = {
        method: options.method,
        path: url.href.slice(BASE_URL.length + 1),
      }
      if (options.headers.authorization) {
        call.auth = options.headers.authorization
      }
      if (options.body) {
        call.body = JSON.parse(options.body)
      }
      calls.push(call)

      return answer(call) || json(200, 'token/new/' === call.path ?
        { access: 'token-' + (++tokens), access_expires: 86400 } : {})
    })
  })

  afterEach(() => {
    mock.restoreAll()
    mock.timers.reset()
  })


  test('methods', async () => {
    const client = new NordigenClient(SECRETS)
    const id = 'a/b?c'

    const check = async (run: () => Promise<any>, ...expected: any[]) => {
      calls = []
      await run()
      assert.deepEqual(calls.map((call) => {
        assert.equal(call.auth, 'Bearer token-1')
        return [call.method, call.path, ...(call.body ? [call.body] : [])]
      }), expected)
    }

    await client.generateToken()

    const { institution, agreement, requisition } = client

    await check(() => institution.getInstitutions({ country: 'I E' }),
      ['GET', 'institutions/?country=I+E'])
    await check(() => institution.getInstitutionById(id),
      ['GET', 'institutions/a%2Fb%3Fc/'])

    await check(() => agreement.createAgreement({ institutionId: 'i1' }),
      ['POST', 'agreements/enduser/', {
        institution_id: 'i1',
        max_historical_days: 90,
        access_valid_for_days: 90,
        access_scope: ['balances', 'details', 'transactions'],
      }])
    await check(() => agreement.createAgreement({
      institutionId: 'i1',
      maxHistoricalDays: 30,
      accessValidForDays: 10,
      accessScope: ['details'],
    }), ['POST', 'agreements/enduser/', {
      institution_id: 'i1',
      max_historical_days: 30,
      access_valid_for_days: 10,
      access_scope: ['details'],
    }])
    await check(() => agreement.getAgreements(),
      ['GET', 'agreements/enduser/?limit=100&offset=0'])
    await check(() => agreement.getAgreements({ limit: 5, offset: 10 }),
      ['GET', 'agreements/enduser/?limit=5&offset=10'])
    await check(() => agreement.getAgreementById(id),
      ['GET', 'agreements/enduser/a%2Fb%3Fc/'])
    await check(() => agreement.deleteAgreement('g1'),
      ['DELETE', 'agreements/enduser/g1/'])
    await check(() => agreement.acceptAgreement({
      agreementId: 'g1',
      ip: '192.0.2.1',
      userAgent: 'Browser',
    }), ['PUT', 'agreements/enduser/g1/accept/', {
      user_agent: 'Browser',
      ip_address: '192.0.2.1',
    }])

    await check(() => requisition.createRequisition({
      redirectUrl: 'https://example.com',
      institutionId: 'i1',
    }), ['POST', 'requisitions/', {
      redirect: 'https://example.com',
      institution_id: 'i1',
      redirect_immediate: false,
      account_selection: false,
    }])
    await check(() => requisition.createRequisition({
      redirectUrl: 'https://example.com',
      institutionId: 'i1',
      agreement: 'g1',
      userLanguage: 'EN',
      reference: 'r1',
      ssn: 's1',
      redirectImmediate: true,
      accountSelection: true,
    }), ['POST', 'requisitions/', {
      redirect: 'https://example.com',
      institution_id: 'i1',
      redirect_immediate: true,
      account_selection: true,
      user_language: 'EN',
      agreement: 'g1',
      ssn: 's1',
      reference: 'r1',
    }])
    await check(() => requisition.getRequisitions(),
      ['GET', 'requisitions/?limit=100&offset=0'])
    await check(() => requisition.getRequisitions({ limit: 5, offset: 10 }),
      ['GET', 'requisitions/?limit=5&offset=10'])
    await check(() => requisition.getRequisitionById('q1'),
      ['GET', 'requisitions/q1/'])
    await check(() => requisition.deleteRequisition('q1'),
      ['DELETE', 'requisitions/q1/'])

    const account = client.account('c1')
    await check(() => account.getMetadata(), ['GET', 'accounts/c1/'])
    await check(() => account.getDetails(), ['GET', 'accounts/c1/details/'])
    await check(() => account.getBalances(), ['GET', 'accounts/c1/balances/'])
    await check(() => account.getTransactions(),
      ['GET', 'accounts/c1/transactions/'])
    await check(() => account.getTransactions({
      dateFrom: '2026-01-01',
      dateTo: '2026-02-01',
    }), ['GET',
      'accounts/c1/transactions/?date_from=2026-01-01&date_to=2026-02-01'])
  })


  test('init-session', async () => {
    const client = new NordigenClient(SECRETS)

    answer = (call) =>
      'agreements/enduser/' === call.path ? json(201, { id: 'g1' }) :
        'requisitions/' === call.path ? json(201, { id: 'q1' }) : undefined

    assert.deepEqual(await client.initSession({
      redirectUrl: 'https://example.com',
      institutionId: 'i1',
      referenceId: 'r1',
      maxHistoricalDays: 30,
    }), { id: 'q1' })

    assert.deepEqual(calls.slice(1).map((call) => call.body), [{
      institution_id: 'i1',
      max_historical_days: 30,
      access_valid_for_days: 90,
      access_scope: ['balances', 'details', 'transactions'],
    }, {
      redirect: 'https://example.com',
      institution_id: 'i1',
      redirect_immediate: false,
      account_selection: false,
      user_language: 'en',
      agreement: 'g1',
      reference: 'r1',
    }])

    // Without an agreement there is no requisition.
    calls = []
    answer = () => json(400, { summary: 'Unknown institution', status_code: 400 })
    assert.deepEqual(await client.initSession({
      redirectUrl: 'https://example.com',
      institutionId: 'none',
    }), { summary: 'Unknown institution', status_code: 400 })
    assert.equal(calls.length, 1)
  })


  test('token-new-and-refresh', async () => {
    const client = new NordigenClient(SECRETS)

    assert.deepEqual(await client.generateToken(),
      { access: 'token-1', access_expires: 86400 })
    assert.equal(client.token, 'token-1')

    await client.exchangeToken({ refreshToken: 'refresh-1' })
    assert.equal(client.token, 'token-1')

    assert.deepEqual(calls, [{
      method: 'POST',
      path: 'token/new/',
      body: { secret_key: SECRETS.secretKey, secret_id: SECRETS.secretId },
    }, {
      method: 'POST',
      path: 'token/refresh/',
      body: { refresh: 'refresh-1' },
    }])
  })


  test('token-expires', async () => {
    mock.timers.enable({ apis: ['Date'], now: 0 })

    const client = new NordigenClient(SECRETS)
    const get = () => client.requisition.getRequisitionById('q1')

    // Requests at the same time share a new token.
    await Promise.all([get(), get(), get()])
    assert.deepEqual(auths(), [undefined, ...Array(3).fill('Bearer token-1')])

    mock.timers.setTime(DAY - 61 * 1000)
    calls = []
    await get()
    assert.deepEqual(auths(), ['Bearer token-1'])

    // It is replaced a minute before it expires.
    mock.timers.setTime(DAY - 60 * 1000)
    calls = []
    await Promise.all([get(), get(), get()])
    assert.deepEqual(auths(), [undefined, ...Array(3).fill('Bearer token-2')])

    mock.timers.setTime(DAY)
    calls = []
    await get()
    assert.deepEqual(auths(), ['Bearer token-2'])
  })


  test('token-refused', async () => {
    const client = new NordigenClient(SECRETS)
    const get = () => client.requisition.getRequisitionById('q1')
    const refuse = (...auths: string[]): Answer => (call) =>
      auths.includes(call.auth || '') ?
        json(401, { summary: 'Invalid token', status_code: 401 }) : undefined

    await get()

    // Requests at the same time share the new token.
    calls = []
    answer = refuse('Bearer token-1')
    assert.deepEqual(await Promise.all([get(), get()]), [{}, {}])
    assert.deepEqual(auths(), [
      'Bearer token-1', 'Bearer token-1',
      undefined,
      'Bearer token-2', 'Bearer token-2',
    ])

    // There is one new attempt.
    calls = []
    answer = refuse('Bearer token-2', 'Bearer token-3')
    assert.deepEqual(await get(),
      { summary: 'Invalid token', status_code: 401 })
    assert.deepEqual(auths(), ['Bearer token-2', undefined, 'Bearer token-3'])

    // The API refuses the keys too.
    calls = []
    answer = () => json(401, { summary: 'No active account', status_code: 401 })
    assert.deepEqual(await get(),
      { summary: 'No active account', status_code: 401 })
    assert.deepEqual(auths(), ['Bearer token-3', undefined])
  })


  test('token-set', async () => {
    mock.timers.enable({ apis: ['Date'], now: 0 })

    const client = new NordigenClient(SECRETS)
    client.token = 'mine'
    mock.timers.setTime(100 * DAY)

    answer = () => json(401, { status_code: 401 })
    assert.deepEqual(await client.agreement.getAgreements(),
      { status_code: 401 })
    assert.deepEqual(auths(), ['Bearer mine'])

    // Without a token the client makes one.
    client.token = undefined
    answer = () => undefined
    calls = []
    await client.agreement.getAgreements()
    assert.deepEqual(auths(), [undefined, 'Bearer token-1'])
  })


  test('token-request-fails', async () => {
    const client = new NordigenClient(SECRETS)
    const get = () => client.requisition.getRequisitionById('q1')

    answer = () => { throw new TypeError('fetch failed') }
    await assert.rejects(Promise.all([get(), get()]), {
      message: 'Nordigen API request failed: fetch failed'
    })
    assert.equal(calls.length, 1)

    // The next request tries again.
    answer = () => undefined
    assert.deepEqual(await get(), {})
  })


  test('answers', async () => {
    const client = new NordigenClient(SECRETS)
    const get = () => client.requisition.getRequisitionById('q1')
    await client.generateToken()

    answer = () => new Response(null, { status: 204 })
    assert.deepEqual(await get(), {})

    answer = () => json(400, { reference: { summary: 'Not unique' } })
    assert.deepEqual(await get(),
      { reference: { summary: 'Not unique' }, status_code: 400 })

    answer = () => new Response('<html>', { status: 502 })
    assert.deepEqual(await get(), { status_code: 502 })

    answer = () => new Response('<html>')
    await assert.rejects(get(),
      { code: 'invalid-json', message: 'Nordigen API answer is not JSON' })

    // A network error, as fetch reports it.
    answer = () => {
      throw Object.assign(new TypeError('fetch failed'), {
        cause: Object.assign(new Error('connect ECONNREFUSED'),
          { code: 'ECONNREFUSED' })
      })
    }
    await assert.rejects(get(), {
      code: 'ECONNREFUSED',
      message: 'Nordigen API request failed: connect ECONNREFUSED',
    })

    answer = () => { throw new DOMException('timed out', 'TimeoutError') }
    await assert.rejects(get(), {
      code: 'TimeoutError',
      message: 'Nordigen API request failed: timed out',
    })
  })


  test('no-secrets', async () => {
    const client = new NordigenClient(SECRETS)
    await client.generateToken()

    answer = () => { throw new TypeError('fetch failed') }
    const err = await client.generateToken().catch((err) => err)

    const text = inspect([client, err], { depth: null, showHidden: true }) +
      JSON.stringify(client)
    for (const secret of [...Object.values(SECRETS), 'token-1']) {
      assert.ok(!text.includes(secret), secret)
    }
  })

})


function json(status: number, body: any): Response {
  return new Response(JSON.stringify(body), { status })
}


function auths(): (string | undefined)[] {
  return calls.map((call) => call.auth)
}
