export default class AppWebDocsManager {
    saveWebDocument(webDocument) {
        if (!webDocument) {
            return;
        }
        const attribute = webDocument.attributes.find((attribute) => attribute._ === 'documentAttributeImageSize');
        if (attribute) {
            webDocument.w = attribute.w;
            webDocument.h = attribute.h;
        }
        return webDocument;
    }
}
