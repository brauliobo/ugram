export var DurationType;
(function (DurationType) {
    DurationType[DurationType["Seconds"] = 0] = "Seconds";
    DurationType[DurationType["Minutes"] = 1] = "Minutes";
    DurationType[DurationType["Hours"] = 2] = "Hours";
    DurationType[DurationType["Days"] = 3] = "Days";
    DurationType[DurationType["Weeks"] = 4] = "Weeks";
    DurationType[DurationType["Months"] = 5] = "Months";
    DurationType[DurationType["Years"] = 6] = "Years";
})(DurationType || (DurationType = {}));
export default function formatDuration(duration, showLast = 2) {
    if (!duration) {
        duration = 1;
    }
    const d = [];
    const p = [
        { m: 1, t: DurationType.Seconds },
        { m: 60, t: DurationType.Minutes },
        { m: 60, t: DurationType.Hours },
        { m: 24, t: DurationType.Days },
        { m: 7, t: DurationType.Weeks },
        { m: 365 / 12 / 7, t: DurationType.Months },
        { m: 12, t: DurationType.Years }
    ];
    const s = 1;
    let t = s;
    p.forEach((o, idx) => {
        t = Math.round(t * o.m);
        if (duration < t) {
            return;
        }
        let dd = duration / t;
        if (idx !== (p.length - 1)) {
            const modulus = p[idx === (p.length - 1) ? idx : idx + 1].m;
            dd %= modulus;
        }
        d.push({
            duration: dd | 0,
            type: o.t
        });
    });
    const out = d.slice(-showLast).reverse();
    for (let i = out.length - 1; i >= 0; --i) {
        if (out[i].duration === 0) {
            out.splice(i, 1);
        }
    }
    return out;
}
