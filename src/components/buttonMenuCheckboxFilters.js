import CheckboxField from '@components/checkboxField';
export default function createButtonMenuCheckboxFilters({ filterGroups, getState, onChange }) {
    const filters = filterGroups.flat();
    const checkboxFields = Object.fromEntries(filters.map((filter) => [
        filter,
        new CheckboxField({ checked: true })
    ]));
    const toggleFilter = (filter) => {
        const state = getState();
        if (!state) {
            return;
        }
        const changes = {
            [filter]: !state[filter]
        };
        const nextState = Object.assign(Object.assign({}, state), changes);
        for (const group of filterGroups) {
            if (group.some((filter) => nextState[filter])) {
                continue;
            }
            for (const groupFilter of group) {
                if (groupFilter !== filter) {
                    changes[groupFilter] = true;
                    checkboxFields[groupFilter].checked = true;
                }
            }
        }
        onChange(changes);
    };
    return {
        checkboxFields,
        toggleFilter
    };
}
