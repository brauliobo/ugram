import { createContext, useContext } from 'solid-js';
const SuperTabContext = createContext();
export const SuperTabProvider = (props) => {
    return (<SuperTabContext.Provider value={[props.self, SuperTabProvider.allTabs]}>
      {props.children}
    </SuperTabContext.Provider>);
};
SuperTabProvider.allTabs = {}; // will get reassigned in index.ts
export const useSuperTab = () => useContext(SuperTabContext);
