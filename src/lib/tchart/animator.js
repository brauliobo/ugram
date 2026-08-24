const easing = (st, ed, per, tween) => {
    const functions = {
        linear: (t, b, c, d) => {
            return c * t / d + b;
        },
        easeInOutQuad: (t, b, c, d) => {
            t /= d * 0.5;
            if (t < 1)
                return c * 0.5 * t * t + b;
            t--;
            return -c / 2 * (t * (t - 2) - 1) + b;
        }
    };
    return functions[tween](per, st, ed - st, 1);
};
export default class TAnimator {
    constructor(opts) {
        this.queue = {};
        this.queueSize = 0;
        this.step = () => {
            const done = [];
            const cur = +new Date();
            let item, time, duration, per, curVal, newVal;
            const group = { top: false, bottom: false };
            for (const itemKey in this.queue) {
                item = this.queue[itemKey];
                time = cur;
                duration = item.endDt - item.startDt;
                curVal = item.state[itemKey];
                const delayed = time < item.startDt;
                if (time < item.startDt) {
                    time = item.startDt;
                }
                else if (time > item.endDt) {
                    time = item.endDt;
                }
                per = duration ? (time - item.startDt) / duration : (delayed ? 0 : 1);
                let newVal;
                if (per < 1) {
                    if (item.tween === 'exp') {
                        newVal = curVal + (item.end - curVal) * item.speed;
                    }
                    else {
                        newVal = easing(item.start, item.end, per, item.tween);
                    }
                }
                else {
                    newVal = item.end;
                }
                if (newVal !== curVal) {
                    // @ts-ignore
                    item.state[itemKey] = newVal;
                    group.top = group.top || item.group.top;
                    group.bottom = group.bottom || item.group.bottom;
                }
                else if (newVal === item.end) {
                    done.push(itemKey);
                }
            }
            // Remove animations that are done
            let j = 0;
            while (j < done.length) {
                this.queue[done[j]].cbEnd && this.queue[done[j]].cbEnd(this.queue[done[j]].state);
                delete this.queue[done[j]];
                j++;
            }
            this.queueSize -= done.length;
            this.composer.render(group);
            if (!this.queueSize) {
                delete this.animFrame;
            }
            else {
                this.animFrame = requestAnimationFrame(this.step);
            }
        };
        this.composer = opts.composer;
        this.state = opts.state;
    }
    add(params) {
        let i = 0;
        const j = 0;
        const cur = +new Date();
        let item, param, delta;
        const queue = this.queue;
        while (i < params.length) {
            param = params[i];
            item = queue[param.prop];
            if (!item) {
                if (param.end === param.state[param.prop]) {
                    param.cbEnd && param.cbEnd(param.state);
                    i++;
                    continue;
                }
                item = {
                    lastStart: 1
                };
                queue[param.prop] = item;
                this.queueSize++;
            }
            delta = cur - item.lastStart;
            param.duration *= this.state.speed;
            param.delay *= this.state.speed;
            item.cbEnd = param.cbEnd;
            item.state = param.state;
            item.lastStart = cur;
            item.start = param.state[param.prop];
            item.end = param.end;
            item.startDt = cur + (param.delay || 0);
            item.endDt =
                item.startDt +
                    (param.duration || 0) -
                    (param.fixed ? 0 : Math.max(param.duration - delta, 0));
            item.tween = param.tween || 'easeInOutQuad';
            item.speed = param.speed;
            item.group = param.group;
            i++;
        }
        if (!this.animFrame) {
            this.animFrame = requestAnimationFrame(this.step);
        }
    }
    get(prop) {
        return this.queue[prop];
    }
}
