/** A picture that the app carries, as Metro gives it. */
declare module '*.png' {
  import type { ImageSourcePropType } from 'react-native';
  const picture: ImageSourcePropType;
  export default picture;
}

/** A database that the app carries: the number under which React Native knows the file. */
declare module '*.db' {
  const assetId: number;
  export default assetId;
}
