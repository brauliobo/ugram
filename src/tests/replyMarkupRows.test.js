import filterReplyMarkupRows from '@components/chat/bubbleParts/filterReplyMarkupRows';
describe('filterReplyMarkupRows', () => {
    it('keeps every rendered row and ignores empty rows', () => {
        const firstRow = { buttons: [{}] };
        const emptyRow = { buttons: [] };
        const secondRow = { buttons: [{}, {}] };
        expect(filterReplyMarkupRows([firstRow, emptyRow, secondRow])).toEqual([firstRow, secondRow]);
    });
});
