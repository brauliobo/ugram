var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { onCleanup, onMount } from 'solid-js';
import { Transition } from 'solid-transition-group';
import { Portal } from 'solid-js/web';
import pause from '@helpers/schedulers/pause';
import { getAppWindow } from '@helpers/appWindow';
import { i18n } from '@lib/langPack';
import ripple from '@components/ripple';
ripple; // keep
import styles from '@components/passcodeLock/simplePopup.module.scss';
const SimplePopup = (props) => {
    onMount(() => {
        const listener = (e) => {
            var _a;
            if (e.key === 'Escape')
                (_a = props.onClose) === null || _a === void 0 ? void 0 : _a.call(props);
        };
        getAppWindow().document.addEventListener('keydown', listener);
        onCleanup(() => {
            getAppWindow().document.removeEventListener('keydown', listener);
        });
    });
    return (<Portal>
      <Transition onEnter={(el, done) => __awaiter(void 0, void 0, void 0, function* () {
            yield pause(0);
            el.classList.add('active');
            yield pause(0);
            done();
        })} onExit={(el, done) => __awaiter(void 0, void 0, void 0, function* () {
            el.classList.remove('active');
            yield pause(200);
            done();
        })}>
        {props.visible && <div class={'popup popup-peer popup-confirmation ' + styles.Popup} onClick={(e) => {
                var _a;
                if (e.target === e.currentTarget) {
                    (_a = props.onClose) === null || _a === void 0 ? void 0 : _a.call(props);
                }
            }}>
          <div class='popup-container'>
            <div class='popup-header'>
              <div class='popup-title'>
                {props.title}
              </div>
            </div>

            <div class='popup-description'>
              {props.description}
            </div>

            <div class='popup-buttons'>
              <button class='popup-button btn danger' use:ripple onClick={props.onConfirm}>
                {props.confirmButtonContent}
              </button>
              <button class='popup-button btn primary' use:ripple onClick={props.onClose} autofocus>
                {i18n('Cancel')}
              </button>
            </div>
          </div>
        </div>}
      </Transition>
    </Portal>);
};
export default SimplePopup;
