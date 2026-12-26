/* Copyright © 2026 Seneca Project Contributors, MIT License. */


const BASE_URL = 'https://bankaccountdata.gocardless.com/api/v2'

// A token is replaced this long before it expires.
const EXPIRY_MARGIN_MS = 60 * 1000

// All requests wait for a new token, so its request must not hang.
const TOKEN_TIMEOUT_MS = 30 * 1000


type ClientOptions = {
  secretId: string
  secretKey: string
  baseUrl?: string
}

type ApiRequest = {
  endpoint: string
  parameters?: Record<string, any>
  method?: string
}

type Page = {
  limit?: number
  offset?: number
}


// A client of the GoCardless Bank Account Data (formerly Nordigen) API, with
// the methods of the nordigen-node package. Each method resolves to the answer
// of the API. If the API answers with an error, that is an object with a
// status_code. A method rejects if there is no answer.
//
// The keys and the token are private fields: they are not printed or logged
// with the client, and are not in its errors.
class NordigenClient {
  baseUrl: string

  #secretId: string
  #secretKey: string

  #token?: string
  #expires = 0
  #renewal?: Promise<any>


  constructor({ secretId, secretKey, baseUrl = BASE_URL }: ClientOptions) {
    this.#secretId = secretId
    this.#secretKey = secretKey
    this.baseUrl = baseUrl
  }


  get token(): string | undefined {
    return this.#token
  }


  // A token that you set is used as it is, and never replaced.
  set token(token: string | undefined) {
    this.#token = token
    this.#expires = Infinity
  }


  // Make an access token from the keys, and use it from now on. Requests do
  // this when they need to.
  async generateToken(): Promise<any> {
    const res = await this.#send({
      method: 'POST',
      endpoint: 'token/new/',
      parameters: { secret_key: this.#secretKey, secret_id: this.#secretId },
    }, { signal: AbortSignal.timeout(TOKEN_TIMEOUT_MS) })

    if (!res.status_code) {
      this.#token = res.access
      this.#expires =
        Date.now() + res.access_expires * 1000 - EXPIRY_MARGIN_MS
    }

    return res
  }


  exchangeToken({ refreshToken }: { refreshToken: string }): Promise<any> {
    return this.#send({
      method: 'POST',
      endpoint: 'token/refresh/',
      parameters: { refresh: refreshToken },
    })
  }


  async request(req: ApiRequest): Promise<any> {
    const refused = await this.#ensureToken()
    if (refused) {
      return refused
    }

    const token = this.#token
    const res = await this.#send(req, { token })

    // The API can refuse a token before it expires. Try once with a new one.
    if (401 === res.status_code && Infinity !== this.#expires) {
      return await this.#ensureToken(token) ||
        this.#send(req, { token: this.#token })
    }

    return res
  }


  institution = {
    getInstitutions: ({ country }: { country: string }) =>
      this.request({ endpoint: 'institutions/', parameters: { country } }),

    getInstitutionById: (id: string) =>
      this.request({ endpoint: path`institutions/${id}/` }),
  }


  agreement = {
    createAgreement: ({
      institutionId,
      maxHistoricalDays = 90,
      accessValidForDays = 90,
      accessScope = ['balances', 'details', 'transactions'],
    }: {
      institutionId: string
      maxHistoricalDays?: number
      accessValidForDays?: number
      accessScope?: string[]
    }) => this.request({
      method: 'POST',
      endpoint: 'agreements/enduser/',
      parameters: {
        institution_id: institutionId,
        max_historical_days: maxHistoricalDays,
        access_valid_for_days: accessValidForDays,
        access_scope: accessScope,
      },
    }),

    getAgreements: ({ limit = 100, offset = 0 }: Page = {}) =>
      this.request({
        endpoint: 'agreements/enduser/',
        parameters: { limit, offset },
      }),

    getAgreementById: (id: string) =>
      this.request({ endpoint: path`agreements/enduser/${id}/` }),

    deleteAgreement: (id: string) =>
      this.request({
        method: 'DELETE',
        endpoint: path`agreements/enduser/${id}/`,
      }),

    acceptAgreement: ({ agreementId, ip, userAgent }: {
      agreementId: string
      ip: string
      userAgent: string
    }) => this.request({
      method: 'PUT',
      endpoint: path`agreements/enduser/${agreementId}/accept/`,
      parameters: { user_agent: userAgent, ip_address: ip },
    }),
  }


  requisition = {
    createRequisition: ({
      redirectUrl,
      institutionId,
      agreement,
      userLanguage,
      reference,
      ssn,
      redirectImmediate = false,
      accountSelection = false,
    }: {
      redirectUrl: string
      institutionId: string
      agreement?: string
      userLanguage?: string
      reference?: string | null
      ssn?: string | null
      redirectImmediate?: boolean
      accountSelection?: boolean
    }) => this.request({
      method: 'POST',
      endpoint: 'requisitions/',
      parameters: {
        redirect: redirectUrl,
        institution_id: institutionId,
        redirect_immediate: redirectImmediate,
        account_selection: accountSelection,
        ...given({ user_language: userLanguage, agreement, ssn, reference }),
      },
    }),

    getRequisitions: ({ limit = 100, offset = 0 }: Page = {}) =>
      this.request({
        endpoint: 'requisitions/',
        parameters: { limit, offset },
      }),

    getRequisitionById: (id: string) =>
      this.request({ endpoint: path`requisitions/${id}/` }),

    deleteRequisition: (id: string) =>
      this.request({ method: 'DELETE', endpoint: path`requisitions/${id}/` }),
  }


  account(id: string) {
    return {
      getMetadata: () =>
        this.request({ endpoint: path`accounts/${id}/` }),

      getDetails: () =>
        this.request({ endpoint: path`accounts/${id}/details/` }),

      getBalances: () =>
        this.request({ endpoint: path`accounts/${id}/balances/` }),

      getTransactions: (
        { dateFrom, dateTo }: { dateFrom?: string, dateTo?: string } = {},
        country?: string,
      ) => this.request({
        endpoint: path`accounts/${id}/transactions/`,
        parameters: { date_from: dateFrom, date_to: dateTo, country },
      }),
    }
  }


  // Create an agreement and its requisition. The end user opens the link of
  // the requisition to give access to their accounts.
  async initSession({
    redirectUrl,
    institutionId,
    referenceId,
    maxHistoricalDays,
    accessValidForDays,
    userLanguage = 'en',
    ssn,
    redirectImmediate,
    accountSelection,
  }: {
    redirectUrl: string
    institutionId: string
    referenceId?: string | null
    maxHistoricalDays?: number
    accessValidForDays?: number
    userLanguage?: string
    ssn?: string | null
    redirectImmediate?: boolean
    accountSelection?: boolean
  }): Promise<any> {
    const agreement = await this.agreement.createAgreement({
      institutionId,
      maxHistoricalDays,
      accessValidForDays,
    })

    if (agreement.status_code) {
      return agreement
    }

    return this.requisition.createRequisition({
      redirectUrl,
      institutionId,
      agreement: agreement.id,
      reference: referenceId,
      userLanguage,
      ssn,
      redirectImmediate,
      accountSelection,
    })
  }


  // Get a token, unless there is a current one that the API has not refused.
  // Requests that need a token at the same time share it. Resolves to the
  // answer of the API if it is an error.
  async #ensureToken(refused?: string): Promise<any> {
    if (
      null != this.#token &&
      refused !== this.#token &&
      Date.now() < this.#expires
    ) {
      return
    }

    this.#renewal = this.#renewal || this.generateToken()
      .finally(() => { this.#renewal = undefined })

    const res = await this.#renewal
    return res.status_code ? res : undefined
  }


  async #send(
    { endpoint, parameters, method = 'GET' }: ApiRequest,
    { token, signal }: { token?: string, signal?: AbortSignal } = {}
  ): Promise<any> {
    const url = new URL(this.baseUrl + '/' + endpoint)
    const headers: Record<string, string> = { accept: 'application/json' }
    let body: string | undefined

    if (null != token) {
      headers.authorization = 'Bearer ' + token
    }

    if ('GET' === method) {
      url.search = new URLSearchParams(given(parameters || {})).toString()
    }
    else if (parameters) {
      headers['content-type'] = 'application/json'
      body = JSON.stringify(parameters)
    }

    let status: number
    let text: string

    try {
      const res = await fetch(url, { method, headers, body, signal })
      status = res.status
      text = await res.text()
    }
    catch (err: any) {
      // The cause has the network error. A timeout has no cause, and only a
      // name.
      const cause = err.cause || err
      const code = 'string' === typeof cause.code ? cause.code : cause.name
      throw Object.assign(
        new Error('Nordigen API request failed: ' + (cause.message || code)),
        { code })
    }

    const ok = 200 <= status && status < 300
    let out: any = {}

    try {
      out = '' === text ? {} : JSON.parse(text)
    }
    catch (_err: any) {
      if (ok) {
        throw Object.assign(
          new Error('Nordigen API answer is not JSON'),
          { code: 'invalid-json' })
      }
    }

    return ok ? out : { ...out, status_code: status }
  }
}


// The values that are set.
function given(values: Record<string, any>): Record<string, any> {
  return Object.fromEntries(Object.entries(values)
    .filter(([_key, val]) => null != val && '' !== val))
}


// Encode the values in a URL path.
function path(parts: TemplateStringsArray, ...values: string[]): string {
  return String.raw({ raw: parts }, ...values.map(encodeURIComponent))
}


export { NordigenClient }
