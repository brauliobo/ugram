var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
export default function getFilesFromEvent(e_1) {
    return __awaiter(this, arguments, void 0, function* (e, onlyTypes = false) {
        const files = [];
        const scanFiles = (entry, item) => __awaiter(this, void 0, void 0, function* () {
            if (entry.isDirectory) {
                const directoryReader = entry.createReader();
                yield new Promise((resolve, reject) => {
                    directoryReader.readEntries((entries) => __awaiter(this, void 0, void 0, function* () {
                        for (const entry of entries) {
                            yield scanFiles(entry, item);
                        }
                        resolve();
                    }));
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
                            yield new Promise((resolve, reject) => entry.file(resolve, (err) => resolve(itemFile))));
                    /* if(!onlyTypes) {
                      console.log('getFilesFromEvent: got file', item, file);
                    } */
                    if (!file)
                        return;
                    files.push(file);
                }
            }
        });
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
            yield Promise.all(promises);
        }
        /* if(!onlyTypes) {
          console.log('getFilesFromEvent: got files:', e, files);
        } */
        return files;
    });
}
