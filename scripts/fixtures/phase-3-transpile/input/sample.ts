import {runtimeValue} from './runtime';
import {User} from '@layer';
import type {Config} from './config';

type Box<T> = {value: T};

const box = <T extends string>(value: T): Box<T> => ({value});
const config = {name: 'phase-3', count: 1} satisfies Config;
const typedValue: User = runtimeValue;
const unrelatedString = 'keep <T> : number and satisfies exactly';

export {box, config, typedValue, unrelatedString};
