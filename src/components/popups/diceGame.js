import {createVuePopup} from '@components/popups/vuePopupLifecycle';
import DiceGame from '@components/popups/DiceGame.vue';

export default function showDiceGame(game, options) {
  const popup = createVuePopup({
    titleLangKey: 'Dice.Game.Title',
    testId: 'dice-game',
    closable: true,
    showAvatar: false,
    bodyComponent: DiceGame,
    bodyProps: {game, options, close: () => popup.hide()}
  });
  popup.show();
}
