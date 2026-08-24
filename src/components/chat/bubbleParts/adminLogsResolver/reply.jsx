import createMiddleware from '@helpers/solid/createMiddleware';
import { useHotReloadGuard } from '@lib/solidjs/hotReloadGuard';
export const Reply = (props) => {
    const { wrapReply } = useHotReloadGuard();
    const content = () => {
        const middleware = createMiddleware().get();
        const container = wrapReply({
            setColorPeerId: props.colorPeerId,
            title: props.title,
            quote: {
                text: props.text,
                entities: props.entities
            },
            middleware
        }).container;
        container.classList.add('margin-0');
        return container;
    };
    return <>{content()}</>;
};
