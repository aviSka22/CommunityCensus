import { Redirect } from 'expo-router';

/** A link that names no screen opens the app, and the gates go on from there. */
export default function NotFoundRoute() {
  return <Redirect href="/" />;
}
