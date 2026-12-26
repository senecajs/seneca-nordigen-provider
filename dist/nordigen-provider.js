"use strict";
/* Copyright © 2022-2023 Seneca Project Contributors, MIT License. */
Object.defineProperty(exports, "__esModule", { value: true });
const Pkg = require('../package.json');
const nordigen_client_1 = require("./nordigen-client");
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
                name: 'nordigen',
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
                            let res = await this.shared.sdk.institution.getInstitutions(q);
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
          
                        let res = await this.shared.sdk.institution.getInstitutionById(q.id)
          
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
        this.shared.sdk = new nordigen_client_1.NordigenClient(config);
        // Keys that the API refuses do not stop the plugin from loading. The
        // first entity message then fails with nordigen-api-fail.
        await this.shared.sdk.generateToken();
    }
    return {
        exports: {
            sdk: () => this.shared.sdk
        }
    };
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