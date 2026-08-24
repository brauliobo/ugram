import classNames from '@helpers/string/classNames';
import { AvatarNewTsx } from '@components/avatarNew';
import { IconTsx } from '@components/iconTsx';
import { StickerTsx } from '@components/wrappers/sticker';
import { StarGiftBackdrop } from '@components/stargifts/stargiftBackdrop';
import styles from '@components/stargifts/transferPreview.module.scss';
export function StarGiftTransferPreview(props) {
    var _a, _b, _c;
    return (<div class={classNames(styles.graph, props.class)}>
      <div class={/* @once */styles.giftWrap}>
        <StarGiftBackdrop backdrop={(_a = props.gift.collectibleAttributes) === null || _a === void 0 ? void 0 : _a.backdrop} patternEmoji={(_b = props.gift.collectibleAttributes) === null || _b === void 0 ? void 0 : _b.pattern.document} small canvasClass={/* @once */styles.giftBackdropCanvas}/>
        <StickerTsx sticker={(_c = props.gift.collectibleAttributes) === null || _c === void 0 ? void 0 : _c.model.document} width={48} height={48} autoStyle extraOptions={{ play: true, loop: true }}/>
      </div>
      <IconTsx icon="next"/>
      <AvatarNewTsx peerId={props.recipient} size={60}/>
    </div>);
}
