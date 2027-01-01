/**
 * Notifications, Push API and Media fakes for settings scenarios that check
 * permission requests, push device registration and sound previews.
 */
import {installMedia} from '../../fakes/media';
import {installNotifications} from '../../fakes/notifications';

installMedia();
export const notificationEnv = installNotifications();
