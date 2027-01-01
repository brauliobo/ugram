import {refusesKeyExchange} from './refusedKey';

it('refuses a key exchange with an unknown prime and logs in with a fresh key', () =>
  refusesKeyExchange('prime', ['req_pq_multi', 'req_DH_params']));
