import LottieIcon from '@lib/lottie/lottieIcon';
import { GROUP_CALL_PARTICIPANT_MUTED_STATE, getColorByMutedState, clearMutedStateModifier } from '.';
import { SuperLottieIcon } from '@components/superIcon';
export default class GroupCallParticipantMutedIcon extends SuperLottieIcon {
    constructor(colored) {
        super({
            width: 32,
            height: 32,
            getPart: (state, prevState) => {
                const states = GROUP_CALL_PARTICIPANT_MUTED_STATE;
                let index;
                switch (state) {
                    case states.HAND:
                        index = 3;
                        break;
                    case states.MUTED:
                        index = prevState === states.HAND ? 0 : 2;
                        break;
                    case states.UNMUTED:
                        index = 1;
                        break;
                }
                return this.getItem().getPart(index);
            },
            getColor: colored ? (state, prevState) => {
                return getColorByMutedState(state);
            } : undefined
        });
        this.colored = colored;
        const className = 'group-call-participant-muted-icon';
        this.container.classList.add(className + '-container');
        const parts = LottieIcon.generateEqualParts(4, 21);
        this.add({
            name: 'voice_outlined2',
            parts
        });
    }
    setState(state) {
        return super.setState(clearMutedStateModifier(state), state);
    }
}
