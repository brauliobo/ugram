import {defineDomainContract, command, query} from './declare';

export const filesContract = defineDomainContract({
  domain: 'files',
  methods: {
    cancelDownload: query({feature: 'core'}),
    download: command({feature: 'core'}),
    downloadDoc: command({feature: 'core'}),
    downloadMedia: command({feature: 'core'}),
    getMediaUrl: command({feature: 'core'}),
    downloadMediaVoid: command({feature: 'core'}),
    getAltDocuments: query({feature: 'files.altMedia'}),
    getDocument: query({feature: 'files.lookup'}),
    getPhoto: query({feature: 'files.lookup'}),
    getUserPhotos: query({feature: 'profile.photos'}),
    isDownloading: query({feature: 'core'}),
    prepareWallPaperUpload: query({feature: 'themes'}),
    upload: command({feature: 'core'}),
    uploadWallPaper: command({feature: 'themes'})
  }
});
