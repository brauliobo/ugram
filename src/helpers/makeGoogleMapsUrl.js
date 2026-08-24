export default function makeGoogleMapsUrl(geo) {
    return 'https://maps.google.com/maps?q=' + geo.lat + ',' + geo.long;
}
