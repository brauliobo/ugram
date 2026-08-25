var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { IS_SAFARI } from '@environment/userAgent';
import { attachClickEvent } from '@helpers/dom/clickEvent';
import { getAppWindow } from '@helpers/appWindow';
import { videoToImage } from '@helpers/dom/videoToImage';
import ListLoader from '@helpers/listLoader';
import ListenerSetter from '@helpers/listenerSetter';
import rtmpCallsController from '@lib/calls/rtmpCallsController';
import apiManagerProxy from '@lib/apiManagerProxy';
import { getRtmpShareUrl, getRtmpStreamUrl } from '@lib/rtmp/url';
import AppMediaViewerBase from '@components/mediaViewer/base';
import showRtmpStartStreamPopup from '@components/rtmp/adminPopup';
import showOutputDevicePopup from '@components/rtmp/outputDevicePopup';
import showRtmpRecordPopup from '@components/rtmp/recordPopup';
import PopupElement from '@components/popups';
import SetTransition from '@components/singleTransition';
import { toastNew } from '@components/toast';
import safePlay from '@helpers/dom/safePlay';
import { NULL_PEER_ID } from '@appManagers/constants';
import {mountVueRegion, VueRegionMode} from '@/vue';
import AdminStreamPopup from '@components/rtmp/AdminStreamPopup.vue';
import ProgressivePreloader from '@components/preloader';
import RTMP_STATE from '@lib/calls/rtmpState';
import getPeerActiveUsernames from '@appManagers/utils/peers/getPeerActiveUsernames';
import rootScope from '@lib/rootScope';
import shareUrlToPeers from '@components/popups/shareUrl';
const REJOIN_INTERVAL = 15000;
export class AppMediaViewerRtmp extends AppMediaViewerBase {
    constructor(shareUrl) {
        super(new ListLoader({
            loadMore: () => __awaiter(this, void 0, void 0, function* () {
                return {
                    count: 0,
                    items: []
                };
            })
        }), shareUrl ? ['forward'] : []);
        this.shareUrl = shareUrl;
        this.listenerSetter = new ListenerSetter();
        this.onForward = () => __awaiter(this, void 0, void 0, function* () {
            shareUrlToPeers({
                url: this.shareUrl,
                multiSelect: true,
                toastKey: 'InviteLinkSentSingle',
                toastKeyForMany: 'InviteLinkSentMany'
            });
        });
        this.rejoin = () => {
            if (rtmpCallsController.currentCall) {
                rtmpCallsController.rejoinCall().catch((err) => {
                    this.log.error('rejoinCall', err);
                }).then(() => {
                    this.rejoinInterval = window.setTimeout(this.rejoin, REJOIN_INTERVAL);
                });
            }
        };
        this.showLoader = () => {
            this.videoPlayer.video.parentElement.classList.add('is-buffering');
            if (!this.preloaderTemplate.parentElement) {
                const thumbnail = this.content.mover.querySelector('canvas.canvas-thumbnail, .thumbnail-avatar');
                thumbnail.after(this.preloaderTemplate, this.adminPanel);
            }
            this.preloaderRtmp.attach(this.preloaderTemplate, true);
            const liveEl = this.content.mover.querySelector('.controls-live');
            liveEl.classList.remove('is-not-buffering');
            rtmpCallsController.currentCall.state = RTMP_STATE.BUFFERING;
        };
        this.preloaderRtmp = new ProgressivePreloader({
            cancelable: false,
            rtmp: true
        });
        this.preloaderRtmp.construct();
        this.preloaderTemplate = document.createElement('div');
        this.preloaderTemplate.classList.add('preloader-template');
        this.retryTempId = 0;
        if (this.shareUrl)
            this.setBtnMenuToggle([{
                    icon: 'forward',
                    text: 'Forward',
                    onClick: this.onForward
                }]);
        this.buttons.download.classList.add('hide');
        this.buttons.zoomin.classList.add('hide');
        this.wholeDiv.classList.add('live');
        this.setListeners();
    }
    setListeners() {
        super.setListeners();
        attachClickEvent(this.buttons.forward, this.onForward, { listenerSetter: this.listenerSetter });
        this.listenerSetter.add(apiManagerProxy.serviceMessagePort)('rtmpStreamDestroyed', (callId) => {
            var _a;
            if (((_a = rtmpCallsController.currentCall) === null || _a === void 0 ? void 0 : _a.call.id) === callId) {
                this.retryLoadStream(this.videoPlayer.video, 'was destroyed');
            }
        });
    }
    openMedia(params) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a;
            const chatId = params.peerId.toChatId();
            if (!rtmpCallsController.currentCall || rtmpCallsController.currentCall.peerId !== params.peerId) {
                if (rtmpCallsController.currentCall) {
                    yield rtmpCallsController.leaveCall();
                }
                yield rtmpCallsController.joinCall(chatId);
            }
            AppMediaViewerRtmp.activeInstance = this;
            this.peerId = params.peerId;
            const chat = apiManagerProxy.getChat(chatId);
            if (!getPeerActiveUsernames(chat)[0]) {
                const chatFull = yield this.managers.appProfileManager.getChatFull(chatId);
                this.shareUrl = chatFull._ === 'communityFull' ?
                    undefined :
                    (_a = chatFull.exported_invite) === null || _a === void 0 ? void 0 : _a.link;
            }
            else {
                this.shareUrl = getRtmpShareUrl(this.peerId);
            }
            yield this._openMedia({
                media: rtmpCallsController.currentCall.inputCall,
                mediaThumbnail: params.peerId === AppMediaViewerRtmp.previousPeerId ? AppMediaViewerRtmp.previousCapture : undefined,
                timestamp: 0,
                fromId: params.peerId,
                fromRight: 0,
                setupPlayer: (player, readyPromise) => {
                    const video = player.video;
                    const getCall = () => rtmpCallsController.currentCall;
                    player.updateLiveViewersCount(getCall().call.participants_count);
                    if (!IS_SAFARI || params.isAdmin) {
                        player.setupLiveMenu([{
                                icon: 'volume_up',
                                text: 'Rtmp.MediaViewer.Menu.OutputDevice',
                                onClick: () => showOutputDevicePopup({
                                    kind: 'audiooutput',
                                    currentId: player.video.sinkId || '',
                                    titleLangKey: 'Rtmp.OutputPopup.Title',
                                    onPick: (deviceId) => player.video.setSinkId(deviceId)
                                }),
                                verify: () => { var _a; return typeof ((_a = navigator.mediaDevices) === null || _a === void 0 ? void 0 : _a.enumerateDevices) === 'function' && !IS_SAFARI; }
                            }, {
                                icon: 'radioon',
                                text: 'Rtmp.MediaViewer.Menu.StartRecording',
                                verify: () => { var _a; return ((_a = getCall()) === null || _a === void 0 ? void 0 : _a.admin) && !getCall().call.pFlags.record_video_active; },
                                onClick: () => showRtmpRecordPopup({managers: this.managers})
                            }, {
                                icon: 'radiooff',
                                text: 'Rtmp.MediaViewer.Menu.StopRecording',
                                verify: () => { var _a; return ((_a = getCall()) === null || _a === void 0 ? void 0 : _a.admin) && getCall().call.pFlags.record_video_active; },
                                onClick: () => {
                                    this.managers.appGroupCallsManager.stopRecording(getCall().inputCall).catch(() => {
                                        toastNew({
                                            langPackKey: 'Error.AnError'
                                        });
                                    });
                                }
                            }, {
                                icon: 'settings',
                                text: 'Rtmp.MediaViewer.Menu.StreamSettings',
                                verify: () => { var _a; return (_a = getCall()) === null || _a === void 0 ? void 0 : _a.admin; },
                                onClick: () => {
                                    showRtmpStartStreamPopup({
                                        peerId: this.peerId,
                                        active: true,
                                        managers: this.managers,
                                        onEndStream: () => this.close(undefined, true)
                                    });
                                }
                            }, {
                                icon: 'crossround',
                                text: 'Rtmp.MediaViewer.Menu.EndLiveStream',
                                danger: true,
                                verify: () => { var _a; return (_a = getCall()) === null || _a === void 0 ? void 0 : _a.admin; },
                                onClick: () => this.close(undefined, true)
                            }]);
                    }
                    // const onEnded = () => {
                    //   this.retryLoadStream(video, 'video ended');
                    // };
                    // const onError = () => {
                    //   if(!video.error) return;
                    //   this.retryLoadStream(video, 'video error=' + video.error.message);
                    // };
                    const onPause = () => {
                        if (!video.error && !video.ended) {
                            safePlay(video);
                        }
                    };
                    this.listenerSetter.add(video)('pause', onPause);
                    // this.listenerSetter.add(video)('error', onError);
                    // this.listenerSetter.add(video)('ended', onEnded);
                    const selector = 'canvas.canvas-thumbnail, .thumbnail-avatar';
                    const thumbnail = this.content.mover.querySelector(selector);
                    video.after(thumbnail);
                    const emptyPipVideoSource = thumbnail.tagName === 'CANVAS' ? thumbnail : this.content.mover.querySelector('img');
                    player.emptyPipVideoSource = emptyPipVideoSource;
                    readyPromise.then(() => {
                        player.dimBackground();
                    });
                },
                onMoverSet: () => {
                    if (!params.isAdmin) {
                        return;
                    }
                    const adminPanelContainer = document.createElement('div');
                    adminPanelContainer.classList.add('admin-popup-container');
                    this.adminPanel = adminPanelContainer;
                    this.adminPanel.classList.add('admin-hidden');
                    this.adminPanelMount = mountVueRegion({
                        component: AdminStreamPopup,
                        target: this.adminPanel,
                        mode: VueRegionMode.PURE_VAPOR,
                        props: {
                            peerId: params.peerId,
                            managers: this.managers
                        }
                    });
                },
                onCanPlay: () => {
                    // this.showLoader();
                    // return;
                    const thumbnail = this.content.mover.querySelector('canvas.canvas-thumbnail, .thumbnail-avatar');
                    if (!this.streamEnded) {
                        this.preloaderRtmp.detach();
                    }
                    this.videoPlayer.liveEl.classList.add('is-not-buffering');
                    if (params.isAdmin) {
                        SetTransition({
                            element: this.adminPanel,
                            className: 'is-not-buffering',
                            forwards: true,
                            duration: 300
                        });
                    }
                    SetTransition({
                        element: thumbnail,
                        className: 'hide-thumbnail',
                        forwards: true,
                        duration: 300
                    });
                    rtmpCallsController.currentCall.state = RTMP_STATE.PLAYING;
                },
                onBuffering: this.showLoader
            });
            this.listenerSetter.add(rtmpCallsController)('currentCallChanged', (call) => {
                var _a;
                if (!call) {
                    this.close(undefined, true);
                    return;
                }
                (_a = this.videoPlayer) === null || _a === void 0 ? void 0 : _a.updateLiveViewersCount(call.call.participants_count);
            });
            this.rejoinInterval = window.setTimeout(this.rejoin, REJOIN_INTERVAL);
        });
    }
    toggleAdminPanel(visible) {
        var _a;
        if (visible && this.videoPlayer) {
            this.videoPlayer.cancelFullScreen();
            if (this.videoPlayer.inPip) {
                getAppWindow().document.exitPictureInPicture();
            }
        }
        (_a = this.videoPlayer) === null || _a === void 0 ? void 0 : _a.lockControls(visible ? true : undefined);
        SetTransition({
            element: this.adminPanel,
            className: 'admin-hidden',
            forwards: !visible,
            duration: 300
        });
    }
    retryLoadStream(video, reason) {
        var _a;
        const tempId = ++this.retryTempId;
        const log = this.log.bindPrefix(`retryLoadStream-${tempId}-${reason}`);
        const myCallId = (_a = rtmpCallsController.currentCall) === null || _a === void 0 ? void 0 : _a.call.id;
        if (!myCallId) {
            this.close(undefined, true);
            return;
        }
        let isFirst = true;
        let checkJoined = true;
        let errors = 0;
        const check = () => tempId === this.retryTempId;
        const retry = () => {
            if (!check()) {
                return;
            }
            clearTimeout(this.retryTimeout);
            rtmpCallsController.isCurrentCallDead(checkJoined).then((empty) => {
                var _a, _b, _c;
                if (((_a = rtmpCallsController.currentCall) === null || _a === void 0 ? void 0 : _a.call.id) !== myCallId || !check()) {
                    // destroyed
                    return;
                }
                log('empty', empty, isFirst, checkJoined);
                checkJoined = empty === 'dying';
                if (empty === 'dead' || empty === 'dying') {
                    if (isFirst) {
                        this.showLoader();
                        if ((_b = rtmpCallsController.currentCall) === null || _b === void 0 ? void 0 : _b.admin) {
                            this.toggleAdminPanel(true);
                        }
                        if (IS_SAFARI) {
                            // если не сделать этого то сафари продолжит пытаться достучаться
                            apiManagerProxy.serviceMessagePort.invokeVoid('leaveRtmpCall', [rtmpCallsController.currentCall.call.id, false]);
                        }
                    }
                    isFirst = false;
                    this.retryTimeout = window.setTimeout(retry, 1000);
                    return;
                }
                if ((_c = rtmpCallsController.currentCall) === null || _c === void 0 ? void 0 : _c.admin) {
                    this.toggleAdminPanel(false);
                }
                const url = getRtmpStreamUrl(rtmpCallsController.currentCall.inputCall);
                if (video.getAttribute('src') !== url) {
                    video.src = url;
                    video.load();
                    safePlay(video);
                }
            }).catch((err) => {
                var _a;
                if (((_a = rtmpCallsController.currentCall) === null || _a === void 0 ? void 0 : _a.call.id) !== myCallId || !check()) {
                    // destroyed
                    return;
                }
                if (++errors > 5) {
                    log.error(err);
                    toastNew({
                        langPackKey: 'Error.AnError'
                    });
                    this.close(undefined, true);
                }
                else {
                    this.retryTimeout = window.setTimeout(retry, 1000);
                }
            });
        };
        retry();
    }
    leaveCall() {
        return __awaiter(this, arguments, void 0, function* (discard = false) {
            rtmpCallsController.leaveCall(discard).catch(() => {
                toastNew({
                    langPackKey: 'Error.AnError'
                });
            });
        });
    }
    close(e_1) {
        const _super = Object.create(null, {
            close: { get: () => super.close }
        });
        return __awaiter(this, arguments, void 0, function* (e, end = false) {
            var _a;
            const hadPip = (_a = this.videoPlayer) === null || _a === void 0 ? void 0 : _a.inPip;
            clearTimeout(this.retryTimeout);
            clearTimeout(this.rejoinInterval);
            ++this.retryTempId;
            if (this.videoPlayer) {
                try {
                    const capturedBlob = yield videoToImage(this.videoPlayer.video);
                    if (AppMediaViewerRtmp.previousCapture) {
                        URL.revokeObjectURL(AppMediaViewerRtmp.previousCapture);
                    }
                    AppMediaViewerRtmp.previousCapture = URL.createObjectURL(capturedBlob);
                    AppMediaViewerRtmp.previousPeerId = this.peerId;
                }
                catch (e) { }
            }
            _super.close.call(this, e);
            AppMediaViewerRtmp.activeInstance = undefined;
            if (rtmpCallsController.currentCall) {
                this.leaveCall(end);
            }
            this.listenerSetter.removeAll();
            if (hadPip) {
                getAppWindow().document.exitPictureInPicture();
            }
        });
    }
    static closeActivePip(end = false) {
        var _a;
        if (!AppMediaViewerRtmp.activeInstance)
            return;
        if ((_a = AppMediaViewerRtmp.activeInstance.videoPlayer) === null || _a === void 0 ? void 0 : _a.inPip) {
            getAppWindow().document.exitPictureInPicture();
        }
    }
    static getShareUrl(chatId) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a;
            const chat = apiManagerProxy.getChat(chatId);
            if (!getPeerActiveUsernames(chat)[0]) {
                const chatFull = yield rootScope.managers.appProfileManager.getChatFull(chatId);
                return chatFull._ === 'communityFull' ?
                    undefined :
                    (_a = chatFull.exported_invite) === null || _a === void 0 ? void 0 : _a.link;
            }
            else {
                return getRtmpShareUrl(chatId.toPeerId(true));
            }
        });
    }
}
AppMediaViewerRtmp.previousPeerId = NULL_PEER_ID;
