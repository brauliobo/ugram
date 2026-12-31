import rootScope from '@lib/rootScope';
import confirmationPopup from '@components/confirmationPopup';
import backend from '@backend';
export default function showLogOutPopup() {
    confirmationPopup({
        titleLangKey: 'LogOut',
        descriptionLangKey: 'LogOut.Description',
        button: {
            langKey: 'LogOut',
            isDanger: true
        }
    }).then(() => {
        backend.session.logOut();
    });
}
