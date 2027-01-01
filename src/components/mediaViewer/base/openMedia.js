import mediaSizes from '@helpers/mediaSizes';
import {IS_MOBILE, IS_MOBILE_SAFARI} from '@environment/userAgent';
import VideoPlayer, {resolveVideoPipTitle} from '@lib/mediaPlayer';
import {attachVideoCodecFallback} from '@lib/mediaPlayer/parts/codecFallback';
import appMediaPlaybackController from '@components/appMediaPlaybackController';
import appNavigationController from '@components/appNavigationController';
import renderImageFromUrl, {renderImageFromUrlPromise} from '@helpers/dom/renderImageFromUrl';
import {getOverlayRoot} from '@helpers/appWindow';
import cancelEvent from '@helpers/dom/cancelEvent';
import {fastRaf} from '@helpers/schedulers';
import createVideo from '@helpers/dom/createVideo';
import getMediaThumbIfNeeded from '@helpers/getStrippedThumbIfNeeded';
import setAttachmentSize from '@helpers/setAttachmentSize';
import appDownloadManager from '@lib/appDownloadManager';
import noop from '@helpers/noop';
import {toastNew} from '@components/toast';
import {avatarNew} from '@components/avatarNew';
import onMediaLoad, {shouldIgnoreVideoError} from '@helpers/onMediaLoad';
import handleVideoLeak from '@helpers/dom/handleVideoLeak';
import setCurrentTime from '@helpers/dom/setCurrentTime';
import {MediaSize} from '@helpers/mediaSize';
import rtmpCallsController from '@lib/calls/rtmpCallsController';
import {getQualityFilesEntries} from '@lib/hls/createHlsVideoSource';
import {snapQualityHeight} from '@lib/hls/snapQualityHeight';
import {ButtonMenuItemWithAuxiliaryText} from '@lib/mediaPlayer/qualityText';
import formatBytes from '@helpers/formatBytes';
import getMediaViewerDocumentSize from '@components/mediaViewer/documentSize';
import {pinObjectURL} from '@helpers/objectUrl';
import clearMediaElementSource from '@helpers/dom/clearMediaElementSource';
import {
  prepareStoryboard,
  VIDEO_MIN_WIDTH
} from '@components/mediaViewer/base/constants';
import backend from '@backend';
import {THUMB_TYPE_FULL} from '@backend/constants';
import host from '@/host';

export async function loadQualityLevelsDownloadOptions(viewer, doc, tempId = viewer.tempId) {
  viewer.removeQualityOptions();
  const altDocs = await backend.files.getAltDocuments(doc.id);
  if(!altDocs) {
    return;
  }
  const qualityEntries = getQualityFilesEntries(altDocs);
  if(!qualityEntries.length) {
    return;
  }
  const availableHeights = Array.from(new Set(qualityEntries.map((entry) => snapQualityHeight(entry.h))))
    .sort((a, b) => b - a);
  const filteredEntries = availableHeights.map((height) => {
    let chosenEntry;
    for(const entry of qualityEntries) {
      if(snapQualityHeight(entry.h) !== height) {
        continue;
      }
      if(!chosenEntry || entry.bandwidth < chosenEntry.bandwidth) {
        chosenEntry = entry;
      }
    }
    return chosenEntry;
  });
  if(filteredEntries.length <= 1) {
    return;
  }
  const options = await Promise.all(filteredEntries.map(async(entry) => {
    const qualityDoc = await backend.files.getDocument(entry.id);
    const snappedHeight = snapQualityHeight(entry.h);
    return {
      regularText: ButtonMenuItemWithAuxiliaryText(`Hls.SaveIn${snappedHeight}`, formatBytes(qualityDoc.size, 1)),
      onClick: (e) => {
        viewer.onDownloadClick(e, entry.id);
      }
    };
  }));
  if(viewer.tempId === tempId) {
    viewer.downloadQualityMenuOptions.push(...options);
  }
}

export async function openMediaBase(viewer, {
  media,
  mediaThumbnail,
  timestamp,
  fromId,
  fromRight,
  target,
  reverse = false,
  prevTargets = [],
  nextTargets = [],
  message,
  mediaTimestamp,
  setupPlayer,
  onCanPlay,
  onMoverSet,
  onBuffering,
  noAuthor
}) {
  if(viewer.setMoverPromise) {
    return viewer.setMoverPromise;
  }
  const isLiveStream = backend.model.call.isInputGroupCall(media);
  const isDocument = backend.model.media.isDocument(media);
  const mimeType = backend.model.media.mimeType(media);
  const isVideo = isDocument && mimeType && (['video', 'gif'].includes(media.type) || mimeType.indexOf('video/') === 0);
  let isHlsStream;
  viewer.log('openMedia', media, fromId, prevTargets, nextTargets, isLiveStream, isDocument, isVideo);
  viewer.live = isLiveStream;
  const setAuthorPromise = noAuthor ? Promise.resolve() : viewer.setAuthorInfo(fromId, timestamp);
  void setAuthorPromise.catch(() => {});
  if(viewer.isFirstOpen) {
    viewer.isFirstOpen = false;
    viewer.listLoader.setTargets(prevTargets, nextTargets, reverse);
    window.appMediaViewer = viewer;
  }
  const shouldLoadMore = viewer.listLoader.next.length < 10;
  viewer.buttons.prev.classList.toggle('hide', !viewer.listLoader.previous.length);
  viewer.buttons.next.classList.toggle('hide', !viewer.listLoader.next.length);
  viewer.buttons.rotate.classList.toggle('hide', isLiveStream);

  const container = viewer.content.media;
  const useContainerAsTarget = !target || target === container;
  if(useContainerAsTarget) {
    target = container;
  }
  viewer.target = {element: target};
  const tempId = ++viewer.tempId;
  if(container.firstElementChild) {
    container.replaceChildren();
  }

  let changeQualityOptionsPromise = isDocument ?
    viewer.loadQualityLevelsDownloadOptions(media, tempId) :
    Promise.resolve(viewer.removeQualityOptions());
  changeQualityOptionsPromise = changeQualityOptionsPromise.catch((error) => {
    viewer.log.warn('failed to load media quality options', error);
  });

  if(viewer.rotation) {
    viewer.rotation = 0;
    viewer.moversContainer.classList.add('no-transition');
    viewer.applyMoversTransform();
    void viewer.moversContainer.offsetLeft;
    viewer.moversContainer.classList.remove('no-transition');
  }

  const wasActive = fromRight !== 0;
  if(wasActive) {
    viewer.moveTheMover(viewer.content.mover, fromRight === 1);
    viewer.setNewMover();
  } else {
    viewer.navigationItem = {
      type: 'media',
      onPop: (canAnimate) => {
        if(viewer.setMoverAnimationPromise) {
          return false;
        }
        if(!canAnimate && IS_MOBILE_SAFARI) {
          viewer.wholeDiv.remove();
        }
        viewer.close();
      }
    };
    appNavigationController.pushItem(viewer.navigationItem);
    viewer.toggleOverlay(true);
    viewer.setGlobalListeners();
    if(!viewer.wholeDiv.parentElement) {
      getOverlayRoot().append(viewer.wholeDiv);
      void viewer.wholeDiv.offsetLeft;
    }
    viewer.toggleWholeActive(true);
  }

  viewer.applyLayoutPadding();
  const mover = viewer.content.mover;
  const mediaBoxSize = viewer.mediaBoxSize;
  const mediaSize = isLiveStream ? new MediaSize(1080, 608) : undefined;
  const documentSize = isDocument ? getMediaViewerDocumentSize(media) : undefined;
  const documentPhotoSize = documentSize ? backend.model.media.choosePhotoSize(media, mediaBoxSize.width, mediaBoxSize.height, false, true) : undefined;
  let thumbPromise = Promise.resolve();
  const size = setAttachmentSize(isLiveStream ? {
    boxWidth: mediaBoxSize.width,
    boxHeight: mediaBoxSize.height,
    element: container,
    size: mediaSize
  } : {
    photo: media,
    element: container,
    boxWidth: mediaBoxSize.width,
    boxHeight: mediaBoxSize.height,
    noZoom: !mediaSizes.isMobile,
    pushDocumentSize: !!(isDocument && media.w && media.h),
    photoSize: documentPhotoSize,
    size: documentSize
  }).photoSize;

  const isVideoWithPlayer = isLiveStream || (isVideo && media.type !== 'gif');
  if(isVideoWithPlayer) {
    const currentWidth = parseFloat(container.style.width);
    if(currentWidth > 0 && currentWidth < VIDEO_MIN_WIDTH) {
      const currentHeight = parseFloat(container.style.height);
      const aspect = currentWidth / currentHeight;
      let newWidth = Math.min(VIDEO_MIN_WIDTH, mediaBoxSize.width);
      let newHeight = newWidth / aspect;
      if(newHeight > mediaBoxSize.height) {
        newHeight = mediaBoxSize.height;
        newWidth = newHeight * aspect;
      }
      container.style.width = newWidth + 'px';
      container.style.height = newHeight + 'px';
    }
  }

  if(useContainerAsTarget && !isLiveStream) {
    const cacheContext = await host.caches.getThumbContext(media, size?.type);
    const isPicture = !isVideo || cacheContext.type !== THUMB_TYPE_FULL;
    let img;
    if(cacheContext.downloaded && isPicture) {
      img = new Image();
      thumbPromise = renderImageFromUrlPromise(img, cacheContext.url, false).catch(() => {});
    } else {
      const gotThumb = getMediaThumbIfNeeded({
        photo: media,
        cacheContext,
        useBlur: true,
        onlyStripped: isPicture
      });
      if(gotThumb) {
        thumbPromise = gotThumb.loadPromise;
        img = gotThumb.image;
      }
    }
    if(img) {
      img.classList.add('thumbnail');
      container.append(img);
    }
  }

  if(isLiveStream) {
    if(mediaThumbnail) {
      const img = new Image();
      img.classList.add('thumbnail');
      container.append(img);
      renderImageFromUrl(img, mediaThumbnail, undefined, false);
    } else {
      const avatar = avatarNew({
        middleware: viewer.middlewareHelper.get(),
        peerId: fromId.toPeerId(),
        size: 'full'
      });
      avatar.node.classList.add('thumbnail-avatar');
      container.append(avatar.node);
      void Promise.resolve(avatar.readyThumbPromise).catch(() => {});
    }
  }

  const supportsStreaming = !!(isDocument && media.supportsStreaming);
  const preloader = isLiveStream ? undefined : supportsStreaming ? viewer.preloaderStreamable : viewer.preloader;
  const getCacheContext = async(type = size?.type) => {
    if(isLiveStream) {
      return {url: await rtmpCallsController.getStreamUrl()};
    }
    if(isHlsStream && host.workers.peekIsServiceWorkerOnline()) {
      return {url: backend.model.media.documentUrl(media, {supportsHlsStreaming: true})};
    }
    return host.caches.getThumbContext(media, type);
  };

  let setMoverPromise;
  if(isVideo || isLiveStream) {
    const middleware = mover.middlewareHelper.get();
    const useController = message && media.type !== 'gif';
    const video = createVideo({pip: useController || isLiveStream, middleware});
    if(isLiveStream) {
      video.ignoreLeak = true;
    }
    video.addEventListener('contextmenu', (event) => {
      if(isLiveStream || viewer.wholeDiv.classList.contains('no-forwards')) {
        cancelEvent(event);
      }
    });

    const set = () => viewer.setMoverToTarget(target, false, fromRight).then(({onAnimationEnd}) => {
      onMoverSet?.();
      const div = mover.firstElementChild && mover.firstElementChild.classList.contains('media-viewer-aspecter') ?
        mover.firstElementChild :
        mover;
      const moverThumbVideo = mover.querySelector('video');
      if(moverThumbVideo) {
        clearMediaElementSource(moverThumbVideo);
        moverThumbVideo.remove();
      }
      video.setAttribute('playsinline', 'true');
      video.autoplay = true;
      if(isLiveStream) {
        video.autoplay = true;
      } else if(media.type === 'gif') {
        video.muted = true;
        video.autoplay = true;
        video.loop = true;
      } else if(media.duration < 60) {
        video.loop = true;
      }
      if(mediaTimestamp !== undefined) {
        setCurrentTime(video, mediaTimestamp);
      }
      div.append(video);

      const canPlayThrough = new Promise((resolve) => {
        video.addEventListener('canplay', resolve, {once: true});
      });

      const setSingleMedia = () => {
        if(!isLiveStream) {
          viewer.releaseSingleMedia = appMediaPlaybackController.setSingleMedia({
            media: video,
            message
          });
        }
      };

      const createPlayer = async() => {
        if(media.type === 'gif') {
          return;
        }
        const storyboardPromise = prepareStoryboard({message, middleware: viewer.middlewareHelper.get()});
        const readyPromise = Promise.all([canPlayThrough, onAnimationEnd]);
        if(!isLiveStream) {
          await readyPromise;
          if(viewer.tempId !== tempId) {
            return;
          }
        }
        const storyboard = await storyboardPromise;
        if(viewer.tempId !== tempId) {
          return;
        }
        const play = !isLiveStream;
        const pipTitle = resolveVideoPipTitle({message, media});
        const player = viewer.videoPlayer = new VideoPlayer({
          videoTimestamps: viewer.videoTimestamps,
          video,
          play,
          streamable: supportsStreaming,
          live: isLiveStream,
          width: mediaSize?.width,
          height: mediaSize?.height,
          title: pipTitle,
          onMenuToggle: (open) => {
            viewer.wholeDiv.classList.toggle('hide-caption', !!open);
          },
          onTimePreviewToggle: (visible) => {
            viewer.wholeDiv.classList.toggle('hide-caption', visible);
          },
          onPip: (pip) => {
            const otherMediaViewer = window.appMediaViewer;
            if(!pip && otherMediaViewer && otherMediaViewer !== viewer) {
              viewer.releaseSingleMedia = undefined;
              viewer.close();
              return;
            }
            const lastMover = viewer.moversContainer.lastElementChild;
            lastMover.style.opacity = pip ? '0' : '';
            viewer.toggleWholeActive(!pip);
            viewer.toggleOverlay(!pip);
            viewer.toggleGlobalListeners(!pip);
            if(viewer.navigationItem) {
              if(pip) {
                appNavigationController.removeItem(viewer.navigationItem);
              } else {
                appNavigationController.pushItem(viewer.navigationItem);
              }
            }
            if(useController) {
              if(pip) {
                viewer.releaseSingleMedia?.(false);
                viewer.releaseSingleMedia = undefined;
                appMediaPlaybackController.setPictureInPicture(video);
              } else {
                setSingleMedia();
              }
            }
          },
          onPipClose: () => {
            viewer.close();
          },
          listenKeyboardEvents: 'always',
          useGlobalVolume: 'auto',
          storyboard
        });
        viewer.videoPlayer?.loadQualityLevels();
        viewer.wholeDiv.classList.add('has-video', 'has-video-controls');
        player.addEventListener('toggleControls', (show) => {
          viewer.wholeDiv.classList.toggle('has-video-controls', show);
        });
        viewer.addEventListener('setMoverBefore', () => {
          viewer.wholeDiv.classList.remove('has-video', 'has-video-controls');
          viewer.videoPlayer.cleanup();
          viewer.videoPlayer = undefined;
        }, {once: true});
        if(viewer.isZooming || viewer.isRotated() || isLiveStream) {
          viewer.videoPlayer.lockControls(false);
        }
        setupPlayer?.(viewer.videoPlayer, readyPromise);
      };

      const playerPromise = isLiveStream ? createPlayer() : undefined;

      if(supportsStreaming || isLiveStream) {
        let attachedCanPlay = false;
        let buffering = false;
        const _onBuffering = async(noCanPlay) => {
          if(buffering || viewer.tempId !== tempId) {
            return;
          }
          buffering = true;
          if(playerPromise) {
            await playerPromise;
            if(!buffering || viewer.tempId !== tempId) {
              return;
            }
          }
          onBuffering?.();
          !noCanPlay && attachCanPlay();
          preloader?.attach(mover, true);
          video.parentElement.classList.add('is-buffering');
        };
        onAnimationEnd.then(() => {
          if(viewer.tempId !== tempId) {
            return;
          }
          if(video.readyState < video.HAVE_FUTURE_DATA) {
            void _onBuffering(true);
          }
        });
        const attachCanPlay = () => {
          if(attachedCanPlay) {
            return;
          }
          attachedCanPlay = true;
          video.addEventListener('canplay', async() => {
            if(viewer.tempId !== tempId) {
              return;
            }
            attachedCanPlay = false;
            buffering = false;
            if(playerPromise) {
              await playerPromise;
              if(viewer.tempId !== tempId) {
                return;
              }
            }
            onCanPlay?.();
            preloader?.detach();
            video.parentElement.classList.remove('is-buffering');
            if(!viewer.isZooming) {
              onAnimationEnd.then(() => {
                if(viewer.tempId === tempId) {
                  viewer.videoPlayer?.lockControls(undefined);
                }
              });
            }
          }, {once: true});
        };
        video.addEventListener('waiting', () => {
          const loading = video.networkState === video.NETWORK_LOADING;
          const isntEnoughData = video.readyState < video.HAVE_FUTURE_DATA;
          if(loading && isntEnoughData) {
            _onBuffering();
          }
        });
        attachCanPlay();
      }

      const load = async() => {
        await changeQualityOptionsPromise;
        if(viewer.tempId !== tempId) {
          return;
        }
        isHlsStream = viewer.hasQualityOptions;
        const promise = supportsStreaming || isLiveStream ? Promise.resolve() : appDownloadManager.downloadMediaURL({media});
        if(!supportsStreaming) {
          onAnimationEnd.then(async() => {
            if(viewer.tempId !== tempId) {
              return;
            }
            if(!(await getCacheContext()).url) {
              if(viewer.tempId !== tempId) {
                return;
              }
              preloader?.attach(mover, true, promise);
            }
          });
        }
        Promise.all([
          promise,
          isLiveStream ? undefined : onAnimationEnd
        ]).then(async() => {
          if(viewer.tempId !== tempId) {
            viewer.log.warn('media viewer changed video');
            return;
          }
          const url = (await getCacheContext()).url;
          if(viewer.tempId !== tempId) {
            return;
          }
          const moverMiddleware = mover.middlewareHelper.get();
          moverMiddleware.onClean(pinObjectURL(url));
          let showedUnsupportedToast = false;
          const showUnsupportedToast = () => {
            if(showedUnsupportedToast) {
              return;
            }
            showedUnsupportedToast = true;
            toastNew({
              langPackKey: IS_MOBILE ? 'Video.Unsupported.Mobile' : 'Video.Unsupported.Desktop'
            });
            const error = video.error;
            if(error && error.code !== 4) {
              viewer.log.error('Error ' + error.code + '; details: ' + error.message);
            }
            preloader?.detach();
          };
          if(isVideo && !isLiveStream) {
            attachVideoCodecFallback({
              video,
              sourceUrl: url,
              mimeType,
              fileSize: media.size,
              duration: media.duration,
              middleware: moverMiddleware,
              onTranscodeActive: () => {
                viewer.videoPlayer?.syncTranscodeDuration?.();
              },
              onFallbackFailed: showUnsupportedToast
            });
          }
          const onError = (e) => {
            if(shouldIgnoreVideoError(e) || isLiveStream || video._ugramTranscoding) {
              return;
            }
            showUnsupportedToast();
          };
          const onMediaLoadPromise = onMediaLoad(video);
          const mediaLoadedPromise = onMediaLoadPromise.then(() => true, (err) => {
            onError(err);
            return false;
          });
          if(!isLiveStream) {
            handleVideoLeak(video, onMediaLoadPromise).catch(onError);
          }
          video.addEventListener('error', onError, {once: true});
          middleware.onClean(() => {
            video.removeEventListener('error', onError);
          });
          if(target instanceof SVGSVGElement) {
            div.firstElementChild.lastElementChild.append(video);
          } else {
            renderImageFromUrl(video, url);
            viewer.videoPlayer?.loadQualityLevels();
          }
          const attachController = () => {
            if(!useController) {
              return;
            }
            setSingleMedia();
            viewer.addEventListener('setMoverBefore', () => {
              viewer.releaseSingleMedia?.();
              viewer.releaseSingleMedia = undefined;
            }, {once: true});
          };
          viewer.updateMediaSource(target, url, 'video');
          if(isLiveStream) {
            attachController();
          } else {
            mediaLoadedPromise.then((loaded) => {
              if(!loaded || viewer.tempId !== tempId) {
                return;
              }
              attachController();
              createPlayer();
            });
          }
        });
        return promise;
      };
      viewer.lazyLoadQueue.unshift({load});
    });
    setMoverPromise = thumbPromise.then(set);
  } else {
    const set = () => viewer.setMoverToTarget(target, false, fromRight).then(({onAnimationEnd}) => {
      const load = async() => {
        const cancellablePromise = isDocument ?
          appDownloadManager.downloadMediaURL({media}) :
          appDownloadManager.downloadMediaURL({media, thumb: size});
        const photoSizes = !isDocument && media.sizes.slice().filter((s) => s.w);
        photoSizes && photoSizes.sort((a, b) => b.size - a.size);
        const fullPhotoSize = photoSizes?.[0];
        const cancellableFullPromise = !isDocument && fullPhotoSize !== size && appDownloadManager.downloadMediaURL({media, thumb: fullPhotoSize});
        onAnimationEnd.then(async() => {
          if(viewer.tempId !== tempId) {
            return;
          }
          if(!(await getCacheContext()).url) {
            if(viewer.tempId !== tempId) {
              return;
            }
            viewer.preloader.attachPromise(cancellablePromise);
          }
        });
        Promise.all([onAnimationEnd, cancellablePromise]).then(async() => {
          if(viewer.tempId !== tempId) {
            viewer.log.warn('media viewer changed photo');
            return;
          }
          const url = (await getCacheContext()).url;
          if(viewer.tempId !== tempId) {
            return;
          }
          if(target instanceof SVGSVGElement) {
            viewer.updateMediaSource(target, url, 'img');
            viewer.updateMediaSource(mover, url, 'img');
            if(mediaSizes.isMobile) {
              mover.querySelectorAll('img').forEach((img) => {
                img.classList.remove('thumbnail');
              });
            }
          } else {
            const div = mover.firstElementChild && mover.firstElementChild.classList.contains('media-viewer-aspecter') ?
              mover.firstElementChild :
              mover;
            const haveImage = ['CANVAS', 'IMG'].includes(div.firstElementChild?.tagName) ? div.firstElementChild : null;
            const renderPicture = (image, picUrl, thumb, onLoad, retried) => {
              renderImageFromUrl(image, picUrl, () => {
                if(viewer.tempId !== tempId) {
                  return;
                }
                if(image.naturalWidth) {
                  onLoad(picUrl);
                  return;
                }
                viewer.log.warn('the picture loaded nothing', picUrl, thumb?.type, retried ? 'again' : '');
                if(retried || viewer.tempId !== tempId) {
                  return;
                }
                host.caches.deleteThumbContext(media, thumb?.type)
                  .then(() => appDownloadManager.downloadMediaURL({media, thumb}))
                  .then((nextUrl) => {
                    if(viewer.tempId === tempId) {
                      renderPicture(image, nextUrl, thumb, onLoad, true);
                    }
                  }, noop);
              }, false);
            };
            if(haveImage?.src !== url) {
              const image = new Image();
              image.classList.add('thumbnail');
              const fullImage = cancellableFullPromise && new Image();
              renderPicture(image, url, isDocument ? undefined : size, (loadedUrl) => {
                fastRaf(() => {
                  if(viewer.tempId !== tempId || fullImage?.isConnected) {
                    return;
                  }
                  viewer.updateMediaSource(target, loadedUrl, 'img');
                  if(haveImage) {
                    fastRaf(() => {
                      if(viewer.tempId !== tempId) {
                        return;
                      }
                      haveImage.remove();
                    });
                  }
                  div.append(image);
                });
              });
              cancellableFullPromise && cancellableFullPromise.then((fullUrl) => {
                if(viewer.tempId !== tempId) {
                  return;
                }
                fullImage.classList.add('thumbnail');
                renderPicture(fullImage, fullUrl, fullPhotoSize, () => {
                  fastRaf(() => {
                    if(viewer.tempId !== tempId) {
                      return;
                    }
                    const shown = image.isConnected ? image : haveImage;
                    if(shown?.isConnected) {
                      shown.replaceWith(fullImage);
                    } else {
                      div.append(fullImage);
                    }
                  });
                });
              });
            }
          }
        }).catch((err) => {
          if(viewer.tempId !== tempId) {
            return;
          }
          viewer.log.error(err);
          viewer.preloader.attach(mover);
          viewer.preloader.setManual();
        });
        return cancellablePromise;
      };
      viewer.lazyLoadQueue.unshift({load});
    });
    setMoverPromise = thumbPromise.then(set);
  }

  const result = viewer.setMoverPromise = setMoverPromise.catch(() => {
    viewer.setMoverAnimationPromise = null;
  }).finally(() => {
    viewer.setMoverPromise = null;
  });

  if(shouldLoadMore) {
    void result.then(() => viewer.setMoverAnimationPromise).then(() => {
      if(viewer.tempId === tempId && viewer.listLoader.next.length < 10) {
        viewer.listLoader.load(true);
      }
    });
  }
  return result;
}
