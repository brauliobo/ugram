import {refusesKeyExchange} from './refusedKey';

it('refuses a key exchange with a public value that makes the key known and logs in with a fresh key', () =>
  refusesKeyExchange('publicValue', ['req_pq_multi', 'req_DH_params']));
