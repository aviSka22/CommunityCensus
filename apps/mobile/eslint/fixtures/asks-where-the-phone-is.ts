import { getCurrentPositionAsync } from 'expo-location';

export const here = () => getCurrentPositionAsync();
