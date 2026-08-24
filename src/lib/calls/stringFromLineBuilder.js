/*
 * Originally from:
 * https://github.com/evgeny-nadymov/telegram-react
 * Copyright (C) 2018 Evgeny Nadymov
 * https://github.com/evgeny-nadymov/telegram-react/blob/master/LICENSE
 */
export default class StringFromLineBuilder {
    constructor(joiner = '\r\n') {
        this.joiner = joiner;
        this.lines = [];
        this.newLine = [];
    }
    add(...strs) {
        this.lines.push(...strs);
        return this;
    }
    push(word) {
        this.newLine.push(word);
        return this;
    }
    addJoined(separator = '') {
        this.add(this.newLine.join(separator));
        this.newLine = [];
        return this;
    }
    join() {
        return this.lines.join(this.joiner);
    }
    finalize() {
        return this.join() + this.joiner;
    }
}
