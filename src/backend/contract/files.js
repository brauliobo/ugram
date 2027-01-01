import {defineDomainContract, command, query} from './declare';

export const filesContract = defineDomainContract({
  domain: 'files',
  methods: {
    getDownloadPresets: query({feature: 'files.autoDownload'}),
    saveDownloadPreset: command({feature: 'files.autoDownload'}),
    cancelDownload: query({feature: 'files.downloadControl'}),
    download: command({feature: 'core'}),
    getMediaUrl: command({feature: 'core'}),
    getAltDocuments: query({feature: 'files.altMedia'}),
    getDocument: query({feature: 'files.lookup'}),
    getPhoto: query({feature: 'files.lookup'}),
    isDownloading: query({feature: 'files.downloadControl'}),
    upload: command({feature: 'files.upload'})
  }
});
