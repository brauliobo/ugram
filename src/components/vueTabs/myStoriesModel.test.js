import { createMyStoriesController } from '@components/vueTabs/myStoriesModel';
describe('myStoriesModel', () => {
    it('tracks profile story readiness and hides the empty placeholder after stories load', () => {
        const controller = createMyStoriesController({});
        expect(controller.getSnapshot()).toMatchObject({
            isArchive: false,
            showPlaceholder: true,
            placeholderVisible: true
        });
        controller.setReady();
        controller.setStoryCount(2);
        expect(controller.getSnapshot()).toMatchObject({ isReady: true, storyCount: 2, placeholderVisible: false });
        controller.dispose();
    });
    it('uses the archive hint when opening the account story archive without a chat', () => {
        const controller = createMyStoriesController({ isArchive: true });
        expect(controller.getSnapshot()).toMatchObject({
            isArchive: true,
            showPlaceholder: false,
            archiveCaption: 'ProfileStoriesArchiveHint'
        });
        controller.dispose();
    });
});
