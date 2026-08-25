export default async function getFilesFromEvent(e, onlyTypes = false) {
    const files = [];
    const scanFiles = async (entry, item) => {
        if (entry.isDirectory) {
            const directoryReader = entry.createReader();
            await new Promise((resolve, reject) => {
                directoryReader.readEntries(async (entries) => {
                    for (const entry of entries) {
                        await scanFiles(entry, item);
                    }
                    resolve();
                });
            });
        }
        else if (entry) {
            if (onlyTypes) {
                files.push(entry.type);
            }
            else {
                const itemFile = item.getAsFile(); // * Safari can't handle entry.file with pasting
                const file = entry instanceof File ?
                    entry :
                    (entry instanceof DataTransferItem ?
                        entry.getAsFile() :
                        await new Promise((resolve, reject) => entry.file(resolve, (err) => resolve(itemFile))));
                /* if(!onlyTypes) {
                  console.log('getFilesFromEvent: got file', item, file);
                } */
                if (!file)
                    return;
                files.push(file);
            }
        }
    };
    if (e instanceof DragEvent && e.dataTransfer.files && !e.dataTransfer.items) {
        for (let i = 0; i < e.dataTransfer.files.length; i++) {
            const file = e.dataTransfer.files[i];
            files.push(onlyTypes ? file.type : file);
        }
    }
    else {
        // @ts-ignore
        const items = (e.dataTransfer || e.clipboardData || e.originalEvent.clipboardData).items;
        const promises = [];
        for (let i = 0; i < items.length; ++i) {
            const item = items[i];
            if (item.kind === 'file') {
                const entry = (onlyTypes ? item : item.webkitGetAsEntry()) || item.getAsFile();
                promises.push(scanFiles(entry, item));
            }
        }
        await Promise.all(promises);
    }
    /* if(!onlyTypes) {
      console.log('getFilesFromEvent: got files:', e, files);
    } */
    return files;
}
