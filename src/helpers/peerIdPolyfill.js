import isAnyChat from '@appManagers/utils/peers/isAnyChat';
import isUser from '@appManagers/utils/peers/isUser';
String.prototype.toUserId = function () {
    return (+this).toUserId();
};
String.prototype.toChatId = function () {
    return (+this).toChatId();
};
String.prototype.toPeerId = function (isChat) {
    return (+this).toPeerId(isChat);
};
String.prototype.isPeerId = function () {
    return /^-?\d+$/.test(this.toString());
};
// * don't return just 'this', because Firefox returns empty `Number` class
Number.prototype.toUserId = function () {
    return +this;
};
Number.prototype.toChatId = function () {
    return Math.abs(this);
};
// * don't return just 'this', because Firefox returns empty `Number` class
Number.prototype.toPeerId = function (isChat) {
    return isChat === undefined ? +this : (isChat ? -Math.abs(this) : +this);
};
Number.prototype.isPeerId = function () {
    return true;
};
[
    ['isUser', isUser],
    ['isAnyChat', isAnyChat]
].forEach((value) => {
    const newMethod = Array.isArray(value) ? value[0] : value;
    const originMethod = Array.isArray(value) ? value[1] : value;
    // @ts-ignore
    String.prototype[newMethod] = function () {
        // @ts-ignore
        // eslint-disable-next-line no-useless-call
        return originMethod.call(null, this.toString());
    };
    // @ts-ignore
    Number.prototype[newMethod] = function () {
        // * don't use just 'this', because Firefox returns empty `Number` class
        // @ts-ignore
        // eslint-disable-next-line no-useless-call
        return originMethod.call(null, +this);
    };
});
