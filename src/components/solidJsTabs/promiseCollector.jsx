import { createContext, useContext } from 'solid-js';
const PromiseCollectorContext = createContext({
    collect: () => { }
});
export const PromiseCollector = (props) => {
    return (<PromiseCollectorContext.Provider value={{ collect: props.onCollect }}>
      {props.children}
    </PromiseCollectorContext.Provider>);
};
PromiseCollector.createHelper = () => {
    const promises = [];
    let collectPromise = (promise) => {
        promises.push(promise);
    };
    return {
        onCollect: (promise) => collectPromise(promise),
        await: () => {
            collectPromise = () => { }; // lose reference to the promises array
            return Promise.all(promises);
        }
    };
};
export const usePromiseCollector = () => useContext(PromiseCollectorContext);
