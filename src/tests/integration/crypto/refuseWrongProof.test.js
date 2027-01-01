import {refusesKeyExchange} from './refusedKey';

it('refuses a key exchange with a wrong proof of the new key and logs in with a fresh key', () =>
  refusesKeyExchange('proof', ['req_pq_multi', 'req_DH_params', 'set_client_DH_params']));
