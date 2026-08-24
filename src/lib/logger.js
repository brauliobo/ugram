import DEBUG from '@config/debug';
import { IS_FIREFOX, IS_SAFARI } from '@environment/userAgent';
import { IS_SERVICE_WORKER, IS_WEB_WORKER } from '@helpers/context';
import dT from '@helpers/dT';
import { capture } from '@lib/debug/logsBuffer';
export var LogTypes;
(function (LogTypes) {
    LogTypes[LogTypes["None"] = 0] = "None";
    LogTypes[LogTypes["Error"] = 1] = "Error";
    LogTypes[LogTypes["Warn"] = 2] = "Warn";
    LogTypes[LogTypes["Log"] = 4] = "Log";
    LogTypes[LogTypes["Debug"] = 8] = "Debug";
})(LogTypes || (LogTypes = {}));
;
export const LOG_LEVELS = [
    LogTypes.None,
    LogTypes.Error,
    LogTypes.Warn,
    LogTypes.Log,
    LogTypes.Debug
];
const IS_WEBKIT = IS_SAFARI || IS_FIREFOX;
// let getCallerFunctionNameFromLine: (line: string) => string;
// if(IS_WEBKIT) {
//   getCallerFunctionNameFromLine = (line) => {
//     const splitted = line.split('@');
//     return splitted[0];
//   };
// } else {
//   getCallerFunctionNameFromLine = (line: string) => {
//     const splitted = line.trim().split(' ');
//     if(splitted.length === 3) {
//       return splitted[1].slice(splitted[1].lastIndexOf('.') + 1);
//     }
//   };
// }
const STYLES_SUPPORTED = !IS_WEBKIT;
// const LINE_INDEX = IS_WEBKIT ? 2 : 3;
// function getCallerFunctionName() {
//   const stack = new Error().stack;
//   const lines = stack.split('\n');
//   const line = lines[LINE_INDEX] || lines[lines.length - 1];
//   // const match = line.match(/\.([^\.]+?)\s/);
//   // line = match ? match[1] : line.trim();
//   const caller = getCallerFunctionNameFromLine(line) || '<anonymous>';
//   return '[' + caller + ']';
// }
export const LOGGER_STYLES = {
    reset: '\x1b[0m',
    bright: '\x1b[1m',
    dim: '\x1b[2m',
    underscore: '\x1b[4m',
    blink: '\x1b[5m',
    reverse: '\x1b[7m',
    hidden: '\x1b[8m',
    // Foreground (text) colors
    fg: {
        black: '\x1b[30m',
        red: '\x1b[31m',
        green: '\x1b[32m',
        yellow: '\x1b[33m',
        blue: '\x1b[34m',
        magenta: '\x1b[35m',
        cyan: '\x1b[36m',
        white: '\x1b[37m'
    },
    // Background colors
    bg: {
        black: '\x1b[40m',
        red: '\x1b[41m',
        green: '\x1b[42m',
        yellow: '\x1b[43m',
        blue: '\x1b[44m',
        magenta: '\x1b[45m',
        cyan: '\x1b[46m',
        white: '\x1b[47m'
    }
};
const methods = [
    ['debug', LogTypes.Debug],
    ['info', LogTypes.Log],
    ['warn', LogTypes.Warn],
    ['error', LogTypes.Error],
    ['assert', LogTypes.Error],
    ['trace', LogTypes.Log],
    ['group', LogTypes.Log],
    ['groupCollapsed', LogTypes.Log],
    ['groupEnd', LogTypes.Log]
    // ["log", LogTypes.Log]
];
export function logger(prefix, type = LogTypes.Log | LogTypes.Warn | LogTypes.Error, ignoreDebugReset = false, style = '') {
    let originalPrefix;
    if (!DEBUG && !ignoreDebugReset /*  || true */) {
        type = LogTypes.Error;
    }
    if (!STYLES_SUPPORTED) {
        style = '';
    }
    else if (!style) {
        if (IS_SERVICE_WORKER)
            style = LOGGER_STYLES.fg.yellow;
        else if (IS_WEB_WORKER)
            style = LOGGER_STYLES.fg.cyan;
    }
    const originalStyle = style;
    if (style)
        style = `%s ${style}%s`;
    else
        style = '%s';
    // level = LogLevels.log | LogLevels.warn | LogLevels.error | LogLevels.debug
    const log = function (...args) {
        capture(LogTypes.Log, prefix, args);
        return type & LogTypes.Log && console.log(style, dT(), prefix, /* getCallerFunctionName(), */ ...args);
    };
    methods.forEach(([method, logType]) => {
        // group/groupEnd are console-grouping markers, not data — don't buffer them.
        const isGroup = method === 'group' || method === 'groupCollapsed' || method === 'groupEnd';
        log[method] = function (...args) {
            // Buffer capture is decoupled from the console `type` gate on purpose: in
            // production-with-?debug=1 the worker keeps `type` at Error-only (quiet
            // console) yet we still want the full timeline recorded. capture() self-
            // gates on its own DEBUG-backed flag.
            if (!isGroup)
                capture(logType, prefix, args);
            const consoleMethod = console[method];
            return type & logType && consoleMethod(style, dT(), prefix, /* getCallerFunctionName(), */ ...args);
        };
    });
    log.setPrefix = function (newPrefix) {
        originalPrefix = newPrefix;
        prefix = '[' + newPrefix + ']';
    };
    log.setPrefix(prefix);
    log.setLevel = function (level) {
        type = LOG_LEVELS.slice(0, level + 1).reduce((acc, v) => acc | v, 0);
    };
    const prefixCache = {};
    log.bindPrefix = function (prefix, _type = type) {
        var _a;
        return (_a = prefixCache[prefix]) !== null && _a !== void 0 ? _a : (prefixCache[prefix] = logger(
        // `${originalPrefix}] ${LOGGER_STYLES.fg.magenta}[${prefix}`,
        `${originalPrefix}] ${STYLES_SUPPORTED && originalStyle ? LOGGER_STYLES.reset : ''}[${prefix}`, 
        // `${originalPrefix}] [${prefix}`,
        _type, ignoreDebugReset, 
        // originalStyle || LOGGER_STYLES.reset
        originalStyle
        // LOGGER_STYLES.reset
        ));
    };
    return log;
}
;
