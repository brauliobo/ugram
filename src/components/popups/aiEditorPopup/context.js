import { createContext, useContext } from 'solid-js';
export const AiEditorPopupContext = createContext();
export const useAiEditorPopupContext = () => {
    return useContext(AiEditorPopupContext);
};
