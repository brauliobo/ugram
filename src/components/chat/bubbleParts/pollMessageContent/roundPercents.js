export function roundPercents(percents) {
    const base = percents.map(Math.floor);
    const remainders = percents.map((p, i) => ({
        index: i,
        remainder: p - base[i]
    }));
    const sum = base.reduce((a, b) => a + b, 0);
    const diff = 100 - sum;
    remainders.sort((a, b) => {
        if (a.remainder === b.remainder)
            return base[b.index] - base[a.index];
        return b.remainder - a.remainder;
    });
    const mxI = Math.min(diff, remainders.length);
    for (let i = 0; i < mxI; i++) {
        base[remainders[i].index]++;
    }
    return base;
}
export const getRoundedPercentsFromResults = (pollResults) => {
    const results = pollResults === null || pollResults === void 0 ? void 0 : pollResults.results;
    if (!results)
        return [];
    const totalVotes = results.reduce((acc, r) => { var _a; return acc + ((_a = r.voters) !== null && _a !== void 0 ? _a : 0); }, 0);
    if (!totalVotes)
        return new Array(results.length).fill(0);
    return roundPercents(results.map(r => { var _a; return totalVotes ? ((_a = r.voters) !== null && _a !== void 0 ? _a : 0) / totalVotes * 100 : 0; }));
};
