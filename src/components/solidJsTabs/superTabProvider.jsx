import {createContext, useContext} from 'solid-js';
import {tabRegistry} from '@components/solidJsTabs/tabRegistry';
const SuperTabContext = createContext();
export const SuperTabProvider = (props) => {
    return (<SuperTabContext.Provider value={[props.self, SuperTabProvider.allTabs]}>
      {props.children}
    </SuperTabContext.Provider>);
};
// Keep the legacy Solid consumer API pointed at the same neutral registry used
// by Vapor route code. The provider itself remains a compatibility boundary
// until its sidebar consumers are migrated.
SuperTabProvider.allTabs = tabRegistry;
export const useSuperTab = () => useContext(SuperTabContext);
