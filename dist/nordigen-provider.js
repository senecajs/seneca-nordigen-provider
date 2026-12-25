"use strict";
/* Copyright © 2022-2023 Seneca Project Contributors, MIT License. */
Object.defineProperty(exports, "__esModule", { value: true });
const Pkg = require('../package.json');
const Nordigen = require('nordigen-node');
function NordigenProvider(options) {
    const seneca = this;
    const entityBuilder = this.export('provider/entityBuilder');
    seneca
        .message('sys:provider,provider:nordigen,get:info', get_info);
    async function get_info(_msg) {
        var _a;
        return {
            ok: true,
            name: 'nordigen',
            version: Pkg.version,
            sdk: {
                name: 'nordigen-node',
                version: Pkg.dependencies['nordigen-node'],
                baseUrl: (_a = this.shared.sdk) === null || _a === void 0 ? void 0 : _a.baseUrl,
            }
        };
    }
    entityBuilder(this, {
        provider: {
            name: 'nordigen'
        },
        entity: {
            institution: {
                cmd: {
                    list: {
                        action: async function (entize, msg) {
                            var _a;
                            if (null == ((_a = msg.q) === null || _a === void 0 ? void 0 : _a.country)) {
                                return seneca.fail('no-country');
                            }
                            let q = {
                                country: msg.q.country
                            };
                            let res = await callSDK(() => this.shared.sdk.institution.getInstitutions(q));
                            if (res.status_code) {
                                seneca.fail('nordigen-api-fail', { section: 'institution', q });
                            }
                            else {
                                let list = res.map((data) => entize(data));
                                return list;
                            }
                        }
                    },
                    /*
          
                    load: {
                      action: async function(this: any, entize: any, msg: any) {
                        let q = { id: ... }
          
                        let res = await callSDK(() =>
                          this.shared.sdk.institution.getInstitution(q))
          
                        if (res.status_code) {
                          seneca.fail('nordigen-api-fail', { section: 'institution', q })
                        }
          
                        return entize(res)
                      }
                    }
                    */
                }
            }
        }
    });
    seneca.prepare(prepare);
    async function prepare() {
        // TODO: define get:keys to get all the keys?
        let secretId = await this.post('sys:provider,get:key,provider:nordigen,key:secretId');
        let secretKey = await this.post('sys:provider,get:key,provider:nordigen,key:secretKey');
        let config = {
            secretId: secretId.value,
            secretKey: secretKey.value
        };
        this.shared.sdk = new Nordigen(config);
        // Keys that the API refuses do not stop the plugin from loading. The
        // first entity message then fails with nordigen-api-fail.
        await callSDK(() => this.shared.sdk.generateToken());
    }
    return {
        exports: {
            sdk: () => this.shared.sdk
        }
    };
}
// The SDK rejects when the API answers with an HTTP error status. Its error
// holds the whole request, with the secret key or the access token, so it is
// never passed on: an answer from the API resolves to its status code, and
// any other failure to a plain error.
async function callSDK(call) {
    try {
        return await call();
    }
    catch (err) {
        if (err.response) {
            return { status_code: err.response.status };
        }
        const { code } = err;
        throw Object.assign(new Error(err.message), { code });
    }
}
// Default options.
const defaults = {
    // TODO: Enable debug logging
    debug: false
};
Object.assign(NordigenProvider, { defaults });
exports.default = NordigenProvider;
if ('undefined' !== typeof (module)) {
    module.exports = NordigenProvider;
}
//# sourceMappingURL=nordigen-provider.js.map