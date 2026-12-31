import {registerProvider} from '@backend';
import {createTelegramProvider} from './index';

registerProvider(createTelegramProvider(), {activate: true});
