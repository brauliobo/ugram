import { createContext, useContext } from 'solid-js';
export const PollMessageContentPropsContext = createContext();
export const usePollMessageContentProps = () => {
    return useContext(PollMessageContentPropsContext);
};
