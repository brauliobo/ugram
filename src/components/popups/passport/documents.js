import calcImageInBox from '@helpers/calcImageInBox';
import scaleMediaElement from '@helpers/canvas/scaleMediaElement';

const identities = ['Passport', 'InternalPassport', 'DriverLicense', 'IdentityCard'];
const addresses = ['UtilityBill', 'BankStatement', 'RentalAgreement', 'PassportRegistration', 'TemporaryRegistration'];
export const kinds = ['PersonalDetails', ...identities, 'Address', ...addresses, 'Phone', 'Email'];
export const optional = new Set(['middleName', 'middleNameNative', 'streetLine2', 'state', 'expiryDate']);
export const limits = {documentNo: 24, streetLine1: 64, streetLine2: 64, city: 64, state: 64, postCode: 10};
const latinNames = ['firstName', 'middleName', 'lastName'];
const nativeFields = ['firstNameNative', 'middleNameNative', 'lastNameNative'];

export function documentFields({kind, nativeNames}, fields, languages) {
  if(kind === 'PersonalDetails') {
    const names = [...latinNames, 'birthDate', 'gender', 'countryCode', 'residenceCountryCode'];
    if(nativeNames && fields.residenceCountryCode && languages[fields.residenceCountryCode] !== 'en') {
      names.push(...nativeFields);
    }
    return names;
  }
  if(kind === 'Address') return ['streetLine1', 'streetLine2', 'city', 'state', 'countryCode', 'postCode'];
  if(identities.includes(kind)) return ['documentNo', 'expiryDate'];
  if(kind === 'Email' || kind === 'Phone') return ['contact'];
  return [];
}

export function requiredScans({kind, selfie, translation}) {
  const slots = [];
  if(identities.includes(kind)) slots.push('frontSide');
  if(kind === 'DriverLicense' || kind === 'IdentityCard') slots.push('reverseSide');
  if(addresses.includes(kind)) slots.push('files');
  if(selfie) slots.push('selfie');
  if(translation) slots.push('translation');
  return slots;
}

export function invalidField(kind, key, value) {
  const text = value?.trim();
  if(!text) return;
  if(latinNames.includes(key) && !/^[a-zA-Z0-9.,/&' -]+$/.test(text)) return 'Latin';
  if(key === 'city' && text.length < 2) return 'CityInvalid';
  if(key === 'postCode' && !/^[a-zA-Z0-9-]{2,10}$/.test(text)) return 'PostCodeInvalid';
  if(key === 'contact' && kind === 'Phone' && !/^\d{2,15}$/.test(text.replace(/[+ ()-]/g, ''))) return 'PhoneInvalid';
}

export function isComplete(item, keys, fields, scans) {
  return keys.every((key) => (optional.has(key) || fields[key]?.trim()) && !invalidField(item.kind, key, fields[key])) &&
    requiredScans(item).every((slot) => scans[slot]?.length);
}

export function ready(item, value, languages) {
  return value && !Object.keys(value.issues).length &&
    isComplete(item, documentFields(item, value.fields, languages), value.fields, value.scans);
}

export function fieldType(kind, key) {
  if(key === 'contact') return kind === 'Phone' ? 'tel' : 'email';
  return key.endsWith('Date') ? 'date' : 'text';
}

export function prepareFields(item, fields, languages) {
  const result = {};
  for(const key of documentFields(item, fields, languages)) {
    let text = fields[key]?.trim();
    if(!text) continue;
    if(key.endsWith('Date')) text = text.split('-').reverse().join('.');
    if(key === 'contact' && item.kind === 'Phone') text = text.replace(/[+ ()-]/g, '');
    result[key] = text;
  }
  if(item.nativeNames && languages[fields.residenceCountryCode] === 'en') {
    for(const key of nativeFields) result[key] = result[key.replace('Native', '')] || '';
  }
  return result;
}

export async function prepareScan(file) {
  const image = await createImageBitmap(file);
  try {
    const size = calcImageInBox(image.width, image.height, 2048, 2048);
    const {blob} = await scaleMediaElement({media: image, size, quality: 0.89});
    if(blob.size >= 10 * 1024 * 1024 - 255) throw new Error('SCAN_TOO_LARGE');
    return blob;
  } finally {
    image.close();
  }
}
