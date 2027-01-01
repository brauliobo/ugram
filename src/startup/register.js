import {registerProvider} from '@backend';
import {createProvider} from '@provider';

registerProvider(createProvider(), {activate: true});
