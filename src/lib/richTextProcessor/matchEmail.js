import { EMAIL_REG_EXP } from '.';
export default function matchEmail(text) {
    return !text ? null : text.match(EMAIL_REG_EXP);
}
