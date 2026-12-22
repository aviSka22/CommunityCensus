import { devicePreferences } from '@/storage/device-prefs';

export const remember = () => devicePreferences.all();
