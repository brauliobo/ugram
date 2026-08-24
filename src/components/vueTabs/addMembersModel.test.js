import '@helpers/peerIdPolyfill';
import { collectAddMembersSelection, getAddMembersInitialSelection } from '@components/vueTabs/addMembersModel';
describe('addMembersModel', () => {
    it('splits peer ids and extra category keys without changing selection order', () => {
        const selection = collectAddMembersSelection([
            'admins',
            11,
            'bots',
            12
        ]);
        expect(selection.peerIds).toEqual([11, 12]);
        expect(selection.extras).toEqual(new Set(['admins', 'bots']));
    });
    it('combines selected extras before selected peers for selector initialization', () => {
        expect(getAddMembersInitialSelection({
            title: 'GroupAddMembers',
            placeholder: 'Search',
            type: 'chat',
            skippable: false,
            selectedExtras: new Set(['admins']),
            selectedPeerIds: [42]
        })).toEqual(['admins', 42]);
    });
});
