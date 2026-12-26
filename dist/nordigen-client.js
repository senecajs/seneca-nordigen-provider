"use strict";
/* Copyright © 2026 Seneca Project Contributors, MIT License. */
var __classPrivateFieldSet = (this && this.__classPrivateFieldSet) || function (receiver, state, value, kind, f) {
    if (kind === "m") throw new TypeError("Private method is not writable");
    if (kind === "a" && !f) throw new TypeError("Private accessor was defined without a setter");
    if (typeof state === "function" ? receiver !== state || !f : !state.has(receiver)) throw new TypeError("Cannot write private member to an object whose class did not declare it");
    return (kind === "a" ? f.call(receiver, value) : f ? f.value = value : state.set(receiver, value)), value;
};
var __classPrivateFieldGet = (this && this.__classPrivateFieldGet) || function (receiver, state, kind, f) {
    if (kind === "a" && !f) throw new TypeError("Private accessor was defined without a getter");
    if (typeof state === "function" ? receiver !== state || !f : !state.has(receiver)) throw new TypeError("Cannot read private member from an object whose class did not declare it");
    return kind === "m" ? f : kind === "a" ? f.call(receiver) : f ? f.value : state.get(receiver);
};
var _NordigenClient_instances, _NordigenClient_secretId, _NordigenClient_secretKey, _NordigenClient_token, _NordigenClient_expires, _NordigenClient_renewal, _NordigenClient_ensureToken, _NordigenClient_send;
Object.defineProperty(exports, "__esModule", { value: true });
exports.NordigenClient = void 0;
const BASE_URL = 'https://bankaccountdata.gocardless.com/api/v2';
// A token is replaced this long before it expires.
const EXPIRY_MARGIN_MS = 60 * 1000;
// All requests wait for a new token, so its request must not hang.
const TOKEN_TIMEOUT_MS = 30 * 1000;
// A client of the GoCardless Bank Account Data (formerly Nordigen) API, with
// the methods of the nordigen-node package. Each method resolves to the answer
// of the API. If the API answers with an error, that is an object with a
// status_code. A method rejects if there is no answer.
//
// The keys and the token are private fields: they are not printed or logged
// with the client, and are not in its errors.
class NordigenClient {
    constructor({ secretId, secretKey, baseUrl = BASE_URL }) {
        _NordigenClient_instances.add(this);
        _NordigenClient_secretId.set(this, void 0);
        _NordigenClient_secretKey.set(this, void 0);
        _NordigenClient_token.set(this, void 0);
        _NordigenClient_expires.set(this, 0);
        _NordigenClient_renewal.set(this, void 0);
        this.institution = {
            getInstitutions: ({ country }) => this.request({ endpoint: 'institutions/', parameters: { country } }),
            getInstitutionById: (id) => this.request({ endpoint: path `institutions/${id}/` }),
        };
        this.agreement = {
            createAgreement: ({ institutionId, maxHistoricalDays = 90, accessValidForDays = 90, accessScope = ['balances', 'details', 'transactions'], }) => this.request({
                method: 'POST',
                endpoint: 'agreements/enduser/',
                parameters: {
                    institution_id: institutionId,
                    max_historical_days: maxHistoricalDays,
                    access_valid_for_days: accessValidForDays,
                    access_scope: accessScope,
                },
            }),
            getAgreements: ({ limit = 100, offset = 0 } = {}) => this.request({
                endpoint: 'agreements/enduser/',
                parameters: { limit, offset },
            }),
            getAgreementById: (id) => this.request({ endpoint: path `agreements/enduser/${id}/` }),
            deleteAgreement: (id) => this.request({
                method: 'DELETE',
                endpoint: path `agreements/enduser/${id}/`,
            }),
            acceptAgreement: ({ agreementId, ip, userAgent }) => this.request({
                method: 'PUT',
                endpoint: path `agreements/enduser/${agreementId}/accept/`,
                parameters: { user_agent: userAgent, ip_address: ip },
            }),
        };
        this.requisition = {
            createRequisition: ({ redirectUrl, institutionId, agreement, userLanguage, reference, ssn, redirectImmediate = false, accountSelection = false, }) => this.request({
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
            getRequisitions: ({ limit = 100, offset = 0 } = {}) => this.request({
                endpoint: 'requisitions/',
                parameters: { limit, offset },
            }),
            getRequisitionById: (id) => this.request({ endpoint: path `requisitions/${id}/` }),
            deleteRequisition: (id) => this.request({ method: 'DELETE', endpoint: path `requisitions/${id}/` }),
        };
        __classPrivateFieldSet(this, _NordigenClient_secretId, secretId, "f");
        __classPrivateFieldSet(this, _NordigenClient_secretKey, secretKey, "f");
        this.baseUrl = baseUrl;
    }
    get token() {
        return __classPrivateFieldGet(this, _NordigenClient_token, "f");
    }
    // A token that you set is used as it is, and never replaced.
    set token(token) {
        __classPrivateFieldSet(this, _NordigenClient_token, token, "f");
        __classPrivateFieldSet(this, _NordigenClient_expires, Infinity, "f");
    }
    // Make an access token from the keys, and use it from now on. Requests do
    // this when they need to.
    async generateToken() {
        const res = await __classPrivateFieldGet(this, _NordigenClient_instances, "m", _NordigenClient_send).call(this, {
            method: 'POST',
            endpoint: 'token/new/',
            parameters: { secret_key: __classPrivateFieldGet(this, _NordigenClient_secretKey, "f"), secret_id: __classPrivateFieldGet(this, _NordigenClient_secretId, "f") },
        }, { signal: AbortSignal.timeout(TOKEN_TIMEOUT_MS) });
        if (!res.status_code) {
            __classPrivateFieldSet(this, _NordigenClient_token, res.access, "f");
            __classPrivateFieldSet(this, _NordigenClient_expires, Date.now() + res.access_expires * 1000 - EXPIRY_MARGIN_MS, "f");
        }
        return res;
    }
    exchangeToken({ refreshToken }) {
        return __classPrivateFieldGet(this, _NordigenClient_instances, "m", _NordigenClient_send).call(this, {
            method: 'POST',
            endpoint: 'token/refresh/',
            parameters: { refresh: refreshToken },
        });
    }
    async request(req) {
        const refused = await __classPrivateFieldGet(this, _NordigenClient_instances, "m", _NordigenClient_ensureToken).call(this);
        if (refused) {
            return refused;
        }
        const token = __classPrivateFieldGet(this, _NordigenClient_token, "f");
        const res = await __classPrivateFieldGet(this, _NordigenClient_instances, "m", _NordigenClient_send).call(this, req, { token });
        // The API can refuse a token before it expires. Try once with a new one.
        if (401 === res.status_code && Infinity !== __classPrivateFieldGet(this, _NordigenClient_expires, "f")) {
            return await __classPrivateFieldGet(this, _NordigenClient_instances, "m", _NordigenClient_ensureToken).call(this, token) ||
                __classPrivateFieldGet(this, _NordigenClient_instances, "m", _NordigenClient_send).call(this, req, { token: __classPrivateFieldGet(this, _NordigenClient_token, "f") });
        }
        return res;
    }
    account(id) {
        return {
            getMetadata: () => this.request({ endpoint: path `accounts/${id}/` }),
            getDetails: () => this.request({ endpoint: path `accounts/${id}/details/` }),
            getBalances: () => this.request({ endpoint: path `accounts/${id}/balances/` }),
            getTransactions: ({ dateFrom, dateTo } = {}, country) => this.request({
                endpoint: path `accounts/${id}/transactions/`,
                parameters: { date_from: dateFrom, date_to: dateTo, country },
            }),
        };
    }
    // Create an agreement and its requisition. The end user opens the link of
    // the requisition to give access to their accounts.
    async initSession({ redirectUrl, institutionId, referenceId, maxHistoricalDays, accessValidForDays, userLanguage = 'en', ssn, redirectImmediate, accountSelection, }) {
        const agreement = await this.agreement.createAgreement({
            institutionId,
            maxHistoricalDays,
            accessValidForDays,
        });
        if (agreement.status_code) {
            return agreement;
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
        });
    }
}
exports.NordigenClient = NordigenClient;
_NordigenClient_secretId = new WeakMap(), _NordigenClient_secretKey = new WeakMap(), _NordigenClient_token = new WeakMap(), _NordigenClient_expires = new WeakMap(), _NordigenClient_renewal = new WeakMap(), _NordigenClient_instances = new WeakSet(), _NordigenClient_ensureToken = 
// Get a token, unless there is a current one that the API has not refused.
// Requests that need a token at the same time share it. Resolves to the
// answer of the API if it is an error.
async function _NordigenClient_ensureToken(refused) {
    if (null != __classPrivateFieldGet(this, _NordigenClient_token, "f") &&
        refused !== __classPrivateFieldGet(this, _NordigenClient_token, "f") &&
        Date.now() < __classPrivateFieldGet(this, _NordigenClient_expires, "f")) {
        return;
    }
    __classPrivateFieldSet(this, _NordigenClient_renewal, __classPrivateFieldGet(this, _NordigenClient_renewal, "f") || this.generateToken()
        .finally(() => { __classPrivateFieldSet(this, _NordigenClient_renewal, undefined, "f"); }), "f");
    const res = await __classPrivateFieldGet(this, _NordigenClient_renewal, "f");
    return res.status_code ? res : undefined;
}, _NordigenClient_send = async function _NordigenClient_send({ endpoint, parameters, method = 'GET' }, { token, signal } = {}) {
    const url = new URL(this.baseUrl + '/' + endpoint);
    const headers = { accept: 'application/json' };
    let body;
    if (null != token) {
        headers.authorization = 'Bearer ' + token;
    }
    if ('GET' === method) {
        url.search = new URLSearchParams(given(parameters || {})).toString();
    }
    else if (parameters) {
        headers['content-type'] = 'application/json';
        body = JSON.stringify(parameters);
    }
    let status;
    let text;
    try {
        const res = await fetch(url, { method, headers, body, signal });
        status = res.status;
        text = await res.text();
    }
    catch (err) {
        // The cause has the network error. A timeout has no cause, and only a
        // name.
        const cause = err.cause || err;
        const code = 'string' === typeof cause.code ? cause.code : cause.name;
        throw Object.assign(new Error('Nordigen API request failed: ' + (cause.message || code)), { code });
    }
    const ok = 200 <= status && status < 300;
    let out = {};
    try {
        out = '' === text ? {} : JSON.parse(text);
    }
    catch (_err) {
        if (ok) {
            throw Object.assign(new Error('Nordigen API answer is not JSON'), { code: 'invalid-json' });
        }
    }
    return ok ? out : { ...out, status_code: status };
};
// The values that are set.
function given(values) {
    return Object.fromEntries(Object.entries(values)
        .filter(([_key, val]) => null != val && '' !== val));
}
// Encode the values in a URL path.
function path(parts, ...values) {
    return String.raw({ raw: parts }, ...values.map(encodeURIComponent));
}
//# sourceMappingURL=nordigen-client.js.map