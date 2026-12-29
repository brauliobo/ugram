import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
const read = (file) => readFileSync(resolve(process.cwd(), file), 'utf8');
const callsSource = read('src/components/sidebarLeft/tabs/calls.vue');
const rowSource = read('src/components/sidebarLeft/tabs/RecentCallRow.vue');
const createSource = read('src/components/sidebarLeft/tabs/CreateCallEntry.vue');
const iconSource = read('src/components/sidebarLeft/tabs/CallIcon.vue');
const sidebarSource = read('src/components/sidebarLeft/index.js');
describe('Calls Vue surface contracts', () => {
    it('uses one JavaScript icon component for the create action and call rows', () => {
        expect(createSource).toContain('import CallIcon from \'@components/sidebarLeft/tabs/CallIcon.vue\';');
        expect(rowSource).toContain('import CallIcon from \'@components/sidebarLeft/tabs/CallIcon.vue\';');
        expect(iconSource).toMatch(/const props = defineProps\(\{[\s\S]*icon:\s*\{\s*type:\s*null,\s*required:\s*true\s*\}/);
        expect(iconSource).toContain('getIconContent(props.icon)');
        expect(iconSource).toContain('tgico-${props.icon}');
        expect(rowSource).toContain('CallAvatar');
        const allSources = [callsSource, rowSource, createSource, iconSource].join('\n');
        expect(allSources.match(/<script setup>/g)).toHaveLength(4);
        expect(allSources).not.toMatch(/<script[^>]*\bvapor\b|__awaiter|mountVue\(/);
    });
    it('keeps Vue templates on string projections instead of interpolating DOM date nodes', () => {
        expect(rowSource).toContain('presentation.date');
        expect(rowSource).toContain(':datetime="presentation.dateTime"');
        expect(rowSource).toContain('presentation.duration');
        expect(rowSource).not.toContain('formatDateAccordingToTodayNew(');
        expect(rowSource).not.toContain('v-html="getIconContent');
    });
    it('keeps the desktop toolbar routed to the dedicated Calls tab', () => {
        expect(sidebarSource).toMatch(/addButton\('calls', 'phone', DESKTOP_BOTTOM_BAR_LABELS\[1\],[\s\S]*?this\.openDesktopNavigationTab\(AppCallsTab\)/);
        expect(sidebarSource).toMatch(/openDesktopNavigationTab\(ctor\)\s*\{[\s\S]*?this\.createTab\(ctor\)\.open\(\)/);
        expect(callsSource).toContain(':on-create="createCall"');
        expect(callsSource).toContain(':on-redial="controller.redial"');
        expect(callsSource).toContain('createCallsController');
    });
});
