/* Copyright © 2022-2023 Seneca Project Contributors, MIT License. */


const Pkg = require('../package.json')

import { NordigenClient } from './nordigen-client'


type NordigenProviderOptions = {}


function NordigenProvider(this: any, options: NordigenProviderOptions) {
  const seneca: any = this

  const entityBuilder = this.export('provider/entityBuilder')


  seneca
    .message('sys:provider,provider:nordigen,get:info', get_info)


  async function get_info(this: any, _msg: any) {
    return {
      ok: true,
      name: 'nordigen',
      version: Pkg.version,
      sdk: {
        name: 'nordigen',
        baseUrl: this.shared.sdk?.baseUrl,
      }
    }
  }


  entityBuilder(this, {
    provider: {
      name: 'nordigen'
    },
    entity: {
      institution: {
        cmd: {
          list: {
            action: async function(this: any, entize: any, msg: any) {
              if (null == msg.q?.country) {
                return seneca.fail('no-country')
              }
              let q = {
                country: msg.q.country
              }
              let res = await this.shared.sdk.institution.getInstitutions(q)

              if (res.status_code) {
                seneca.fail('nordigen-api-fail', { section: 'institution', q })
              }
              else {
                let list = res.map((data: any) => entize(data))
                return list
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
  })


  seneca.prepare(prepare)


  async function prepare(this: any) {
    // TODO: define get:keys to get all the keys?
    let secretId =
      await this.post('sys:provider,get:key,provider:nordigen,key:secretId')
    let secretKey =
      await this.post('sys:provider,get:key,provider:nordigen,key:secretKey')

    let config = {
      secretId: secretId.value,
      secretKey: secretKey.value
    }

    this.shared.sdk = new NordigenClient(config)

    // Keys that the API refuses do not stop the plugin from loading. The
    // first entity message then fails with nordigen-api-fail.
    await this.shared.sdk.generateToken()
  }


  return {
    exports: {
      sdk: () => this.shared.sdk
    }
  }

}


// Default options.
const defaults: NordigenProviderOptions = {

  // TODO: Enable debug logging
  debug: false
}


Object.assign(NordigenProvider, { defaults })

export default NordigenProvider

if ('undefined' !== typeof (module)) {
  module.exports = NordigenProvider
}
