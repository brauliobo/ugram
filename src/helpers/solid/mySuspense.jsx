import { Suspense, children, createMemo } from 'solid-js';
export default function MySuspense(props) {
    const resolvedChildren = children(() => (<Suspense>
      {props.children}
    </Suspense>));
    // const [ready, setReady] = createSignal(false);
    const childrenMemo = createMemo((prev) => {
        var _a;
        const children = resolvedChildren() || prev;
        // console.log('children', children);
        if (children && !prev) {
            // setReady(true);
            (_a = props.onReady) === null || _a === void 0 ? void 0 : _a.call(props);
        }
        return children;
    });
    // createReaction(ready)(() => {
    //   props.onReady?.();
    // });
    return (<>
      {childrenMemo()}
    </>);
}
