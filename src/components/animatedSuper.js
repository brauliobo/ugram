import { getMiddleware } from '@helpers/middleware';
export class AnimatedSuper {
    constructor(options) {
        var _a;
        this.rows = {};
        this.duration = (_a = options === null || options === void 0 ? void 0 : options.duration) !== null && _a !== void 0 ? _a : AnimatedSuper.DEFAULT_DURATION;
        this.container = document.createElement('div');
        this.container.className = AnimatedSuper.BASE_CLASS;
    }
    getRow(index, animateFirst = false) {
        if (this.rows[index])
            return this.rows[index].element;
        const row = document.createElement('div');
        const isFirst = !Object.keys(this.rows).length && !animateFirst;
        row.className = AnimatedSuper.BASE_CLASS + '-row' + (isFirst ? '' : ' is-hiding hide');
        this.rows[index] = { element: row, middleware: row.middlewareHelper = getMiddleware(), new: true };
        this.container.append(row);
        return row;
    }
    clearRow(index) {
        if (!this.rows[index])
            return;
        this.rows[index].element.remove();
        this.rows[index].middleware.destroy();
        delete this.rows[index];
    }
    clearRows(currentIndex) {
        if (this.clearTimeout)
            clearTimeout(this.clearTimeout);
        this.clearTimeout = window.setTimeout(() => {
            for (const i in this.rows) {
                if (+i === currentIndex)
                    continue;
                this.clearRow(+i);
            }
        }, this.duration);
    }
    setNewRow(index, reflow = false) {
        const row = this.rows[index];
        if (row.new) {
            if (reflow) {
                row.element.classList.remove('hide');
                void row.element.offsetLeft; // reflow
            }
            else {
                row.element.classList.remove('is-hiding', 'hide');
            }
            delete row.new;
        }
        this.clearRows(index);
    }
    animate(index, previousIndex, fromTop = index > previousIndex, ignorePrevious = false) {
        if (index === previousIndex) { // * handle if set index 0 and previousIndex 0
            return this.setNewRow(index);
        }
        const row = this.rows[index];
        const previousRow = this.rows[previousIndex];
        if (!previousRow && !ignorePrevious) {
            return this.setNewRow(index);
        }
        const sides = ['from-top', 'from-bottom'];
        if (!fromTop)
            sides.reverse();
        row.element.classList.add(sides[0]);
        row.element.classList.remove(sides[1]);
        if (previousRow) {
            previousRow.element.classList.add(sides[1]);
            previousRow.element.classList.remove(sides[0]);
        }
        if (row.new) {
            this.setNewRow(index, true);
        }
        row.element.classList.toggle('is-hiding', false);
        previousRow && previousRow.element.classList.toggle('is-hiding', true);
        this.clearRows(index);
    }
    destroy() {
        for (const i in this.rows) {
            this.clearRow(+i);
        }
    }
}
AnimatedSuper.BASE_CLASS = 'animated-super';
AnimatedSuper.DEFAULT_DURATION = 200;
