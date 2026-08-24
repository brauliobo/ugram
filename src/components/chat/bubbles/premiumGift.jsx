import liteMode from '@helpers/liteMode';
import lottieLoader from '@lib/lottie/lottieLoader';
import Button from '@components/buttonTsx';
import LottieAnimation from '@components/lottieAnimation';
import styles from '@components/chat/bubbles/premiumGift.module.scss';
import stylesCommon from '@components/chat/bubbles/service.module.scss';
import classNames from '@helpers/string/classNames';
import { StickerTsx } from '@components/wrappers/sticker';
export function PremiumGiftBubble(props) {
    var _a;
    return (<div class={/* @once */classNames(styles.bubble, stylesCommon.addon)}>
      {props.sticker && (<StickerTsx sticker={props.sticker} width={160} height={160} autoStyle={true} class={styles.sticker} extraOptions={{
                play: liteMode.isAvailable('stickers_chat'),
                middleware: (_a = props.lottieOptions) === null || _a === void 0 ? void 0 : _a.middleware
            }}/>)}
      {props.assetName && (<LottieAnimation class={/* @once */styles.sticker} size={160} name={props.assetName} lottieLoader={lottieLoader} lottieOptions={Object.assign({ autoplay: liteMode.isAvailable('stickers_chat') }, props.lottieOptions)}/>)}

      <span class="text-bold">{props.title}</span>
      <span class={/* @once */styles.subtitle}>
        {props.subtitle}
      </span>
      {props.buttonText && (<Button class="bubble-service-button" onClick={props.buttonCallback}>
          {props.buttonText}
        </Button>)}
    </div>);
}
