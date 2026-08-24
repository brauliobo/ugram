export default function filterReplyMarkupRows(rows) {
    return rows.filter((row) => row.buttons.length);
}
