// * Jolly Cobra's schedulers
import { fastRaf } from '@helpers/schedulers';
import throttleWith from '@helpers/schedulers/throttleWith';
export default function throttleWithRaf(fn) {
    return throttleWith(fastRaf, fn);
}
