import I18n from '@lib/langPack';
import capitalizeFirstLetter from '@helpers/string/capitalizeFirstLetter';
import backend from '@backend';
export default function formatFormattedDate(timestampSec, entity) {
    const date = new Date(timestampSec * 1000);
    const options = {};
    const entityModel = backend.model.entity;
    if (entityModel.isShortDate(entity)) {
        options.year = '2-digit';
        options.month = 'numeric';
        options.day = 'numeric';
    }
    if (entityModel.isLongDate(entity)) {
        options.year = 'numeric';
        options.month = 'long';
        options.day = 'numeric';
    }
    if (entityModel.isDayOfWeek(entity)) {
        options.weekday = 'long';
    }
    if (entityModel.isShortTime(entity)) {
        options.hour = '2-digit';
        options.minute = '2-digit';
    }
    if (entityModel.isLongTime(entity)) {
        options.hour = '2-digit';
        options.minute = '2-digit';
        options.second = '2-digit';
    }
    return capitalizeFirstLetter(I18n.getDateTimeFormat(options).format(date));
}
