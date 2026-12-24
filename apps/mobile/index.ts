// What the phone runs first. A phone that wakes the app only to send draws none of its pages, so
// that work has to be known before them, and without them (stage S16).
import './src/services/sending/background';
import 'expo-router/entry';
